import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import {
  sendLoggedEmail,
  sendCustomerResolutionEmail,
  sendTicketCreatedEmails,
  sendTicketEscalationEmails,
} from "../src/lib/email-notifications.server.js";

function createDb({ memberships = [], location = { id: "store-1", name: "Central Store" } } = {}) {
  const notifications = [];
  const updates = [];
  return {
    notifications,
    updates,
    asServiceRole: {
      entities: {
        Notification: {
          async create(fields) {
            if (notifications.some((row) => row.idempotency_key === fields.idempotency_key)) {
              throw Object.assign(new Error("duplicate notification"), { code: "23505" });
            }
            const row = { ...fields, id: `notification-${notifications.length + 1}` };
            notifications.push(row);
            return row;
          },
          async update(id, patch) {
            updates.push({ id, patch });
            const row = notifications.find((item) => item.id === id);
            Object.assign(row, patch);
            return row;
          },
        },
        Membership: {
          async filter(query) {
            return memberships.filter((member) =>
              member.organization_id === query.organization_id &&
              member.user_email === query.user_email &&
              member.status === query.status
            );
          },
        },
        Location: {
          async get(id) {
            if (location?.id === id) return location;
            throw Object.assign(new Error("Location not found"), { status: 404 });
          },
        },
      },
    },
  };
}

const org = { id: "org-1" };
const ticket = {
  id: "ticket-1",
  ticket_number: "TKT-202612-0001",
  location_id: "store-1",
  category: "Product quality",
  title: "Damaged packaging",
  description: "The package arrived <damaged>.",
  severity: "High",
  status: "Assigned",
  owner_email: "employee@example.com",
  owner_name: "Employee",
  created_at: "2026-12-01T10:00:00.000Z",
  assigned_at: "2026-12-01T10:05:00.000Z",
  due_date: "2026-12-03T10:00:00.000Z",
};

test("ticket creation emails the assigned employee and an opted-in customer", async () => {
  const db = createDb({
    memberships: [{
      organization_id: org.id,
      user_email: ticket.owner_email,
      full_name: "Assigned Employee",
      status: "active",
    }],
  });
  const sent = [];
  await sendTicketCreatedEmails(db, {
    org,
    ticket,
    fromEmail: "manager@example.com",
    fromName: "Organization Manager",
    feedback: {
      submitter_name: "Customer One",
      submitter_email: "customer@example.com",
      summary: "Packaging arrived damaged",
      submitted_at: "2026-12-01T09:00:00.000Z",
    },
  }, {
    deliver: async (message) => sent.push(message),
  });

  assert.deepEqual(sent.map((message) => message.to).sort(), [
    "customer@example.com",
    "employee@example.com",
  ]);
  assert.deepEqual(sent.map((message) => message.fromEmail), ["manager@example.com", "manager@example.com"]);
  assert.deepEqual(sent.map((message) => message.fromName), ["Organization Manager", "Organization Manager"]);
  assert.match(sent.find((message) => message.to === ticket.owner_email).subject, /TKT-202612-0001/);
  assert.match(sent.find((message) => message.to === "customer@example.com").html, /Central Store/);
  assert.match(sent.find((message) => message.to === ticket.owner_email).html, /&lt;damaged&gt;/);
  assert.deepEqual(db.notifications.map((row) => row.delivery_status), ["sent", "sent"]);
});

test("ticket creation skips customer mail for missing or anonymous customer email", async () => {
  const db = createDb();
  const sent = [];
  await sendTicketCreatedEmails(db, {
    org,
    ticket,
    feedback: { submitter_name: "Anonymous", submitter_email: "customer@example.com", is_anonymous: true },
  }, {
    deliver: async (message) => sent.push(message),
  });

  assert.deepEqual(sent.map((message) => message.to), [ticket.owner_email]);
  assert.equal(db.notifications.length, 1);
});

test("resolving a ticket emails the submitter and reports SMTP acceptance", async () => {
  const db = createDb();
  const sent = [];
  const result = await sendCustomerResolutionEmail(db, {
    org,
    ticket: {
      ...ticket,
      status: "Resolved",
      resolution_notes: "Replaced the damaged package.",
      resolution_date: "2026-12-03T10:00:00.000Z",
    },
    feedback: {
      submitter_name: "Customer One",
      submitter_email: "customer@example.com",
      summary: "Packaging arrived damaged",
    },
    fromEmail: "manager@example.com",
    fromName: "Organization Manager",
  }, {
    deliver: async (message) => sent.push(message),
  });

  assert.deepEqual(result, { status: "sent" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "customer@example.com");
  assert.equal(sent[0].fromEmail, "manager@example.com");
  assert.equal(sent[0].fromName, "Organization Manager");
  assert.match(sent[0].subject, /has been resolved/i);
  assert.match(sent[0].html, /Replaced the damaged package/);
  assert.equal(db.notifications[0].delivery_status, "sent");
  assert.equal(db.notifications[0].type, "email_feedback_resolved");
});

test("resolution email reports anonymous or missing-email feedback as skipped", async () => {
  const db = createDb();
  const sent = [];
  const anonymous = await sendCustomerResolutionEmail(db, {
    org,
    ticket,
    feedback: { is_anonymous: true, submitter_email: "customer@example.com" },
  }, {
    deliver: async (message) => sent.push(message),
  });
  const missingEmail = await sendCustomerResolutionEmail(db, {
    org,
    ticket,
    feedback: { is_anonymous: false, submitter_email: "" },
  }, {
    deliver: async (message) => sent.push(message),
  });

  assert.equal(anonymous.status, "skipped");
  assert.equal(missingEmail.status, "skipped");
  assert.equal(sent.length, 0);
});

test("resolution email reports delivery failures", async () => {
  const db = createDb();
  const result = await sendCustomerResolutionEmail(db, {
    org,
    ticket,
    feedback: { submitter_email: "customer@example.com" },
  }, {
    deliver: async () => {
      throw Object.assign(new Error("SMTP unavailable"), { code: "ECONNECTION" });
    },
  });

  assert.equal(result.status, "failed");
  assert.equal(db.notifications[0].delivery_status, "failed");
});

test("unresolved escalation emails its configured official and resolved tickets are skipped", async () => {
  const db = createDb({
    memberships: [{
      organization_id: org.id,
      user_email: "area.manager@example.com",
      full_name: "Area Manager",
      status: "active",
    }],
  });
  const sent = [];
  const targets = {
    names: { "area.manager@example.com": "Area Manager" },
    l2: { areaManager: "area.manager@example.com", centralDepartmentLead: [] },
    l3: { regionalHead: "", organizationAdmin: [] },
  };
  await sendTicketEscalationEmails(db, {
    org,
    ticket: {
      ...ticket,
      original_due_date: "2030-01-02T03:04:00.000Z",
      history: [{ action: "Owner contacted", note: "Requested an update" }],
    },
    level: 2,
    targets,
    reason: "Resolution SLA has expired.",
    idempotencyKey: "org-1:ticket-1:L2:resolution_sla_expired",
    escalationDate: "2026-12-03T10:00:00.000Z",
  }, {
    deliver: async (message) => sent.push(message),
  });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "area.manager@example.com");
  assert.match(sent[0].subject, /URGENT/);
  assert.match(sent[0].html, /Requested an update/);
  assert.ok(sent[0].html.includes(new Date("2030-01-02T03:04:00.000Z").toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  })));

  const resolved = await sendTicketEscalationEmails(db, {
    org,
    ticket: { ...ticket, status: "Resolved" },
    level: 2,
    targets,
    reason: "Late retry",
    idempotencyKey: "org-1:ticket-1:L2:late-retry",
  }, {
    deliver: async (message) => sent.push(message),
  });
  assert.deepEqual(resolved, []);
  assert.equal(sent.length, 1);
});

test("failed delivery is logged without throwing and retries do not send duplicates", async () => {
  const db = createDb();
  const message = {
    organizationId: org.id,
    recipient: "employee@example.com",
    type: "ticket_assigned",
    subject: "Ticket assigned",
    html: "<p>Ticket</p>",
    text: "Ticket assigned",
    idempotencyKey: "org-1:ticket-1:email:ticket_assigned",
  };
  const failed = await sendLoggedEmail(db, {
    ...message,
    deliver: async () => {
      throw Object.assign(new Error("SMTP unavailable"), { code: "ECONNECTION" });
    },
  });
  assert.equal(failed, false);
  assert.equal(db.notifications[0].delivery_status, "failed");
  assert.equal(db.notifications[0].failure_reason, "Email delivery failed (ECONNECTION).");

  const retried = await sendLoggedEmail(db, {
    ...message,
    deliver: async () => assert.fail("duplicate email must not be sent"),
  });
  assert.equal(retried, false);
  assert.equal(db.notifications.length, 1);
});

test("original due date migration is additive and backfills the existing due date", async () => {
  const migration = await readFile(new URL("../supabase/migrations/0005_ticket_original_due_date.sql", import.meta.url), "utf8");
  assert.match(migration, /add column if not exists original_due_date/);
  assert.match(migration, /set original_due_date = due_date/);
  assert.doesNotMatch(migration, /drop table|truncate table/i);
});
