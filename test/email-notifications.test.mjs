import assert from "node:assert/strict";
import test from "node:test";
import {
  sendEscalationEmails,
  sendNotificationEmail,
  sendTicketCreatedEmails,
} from "../src/lib/email.server.js";
import {
  customerFeedbackConfirmationEmail,
  ticketAssignedEmail,
  ticketEscalatedEmail,
} from "../src/lib/email-templates.server.js";

function makeDb() {
  const notifications = [];
  let nextId = 1;
  return {
    notifications,
    asServiceRole: {
      entities: {
        Notification: {
          create: async (row) => {
            if (notifications.some((item) => item.idempotency_key === row.idempotency_key)) {
              throw Object.assign(new Error("duplicate key"), { code: "23505" });
            }
            const record = { ...row, id: `notification-${nextId++}` };
            notifications.push(record);
            return record;
          },
          update: async (id, fields) => {
            const record = notifications.find((item) => item.id === id);
            Object.assign(record, fields);
            return record;
          },
        },
        Membership: {
          filter: async ({ role }) => role === "active"
            ? [{ user_email: "owner@example.com", full_name: "Store Owner" }]
            : [],
        },
        Location: {
          get: async () => ({ name: "Central Store" }),
        },
      },
    },
  };
}

async function withResendConfig(callback, { responseStatus = 200 } = {}) {
  const previous = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    ALERT_FROM_EMAIL: process.env.ALERT_FROM_EMAIL,
    EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME,
  };
  const originalFetch = globalThis.fetch;
  const requests = [];
  process.env.RESEND_API_KEY = "test-resend-key";
  process.env.ALERT_FROM_EMAIL = "alerts@example.com";
  process.env.EMAIL_FROM_NAME = "POINTERS Test";
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options, body: JSON.parse(options.body) });
    return new Response(responseStatus >= 400 ? '{"message":"provider error"}' : '{"id":"email-1"}', {
      status: responseStatus,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await callback(requests);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const sampleTicket = {
  id: "ticket-1",
  ticket_number: "TKT-202612-0001",
  title: "Product quality",
  description: "Damaged product",
  category: "Product Quality",
  severity: "High",
  priority_score: 78,
  due_date: "2026-12-22T12:00:00.000Z",
  created_at: "2026-12-19T12:00:00.000Z",
  assigned_at: "2026-12-19T12:00:00.000Z",
  owner_email: "owner@example.com",
  owner_name: "Store Owner",
  status: "Assigned",
  location_id: "location-1",
  history: [{ at: "2026-12-19T12:00:00.000Z", action: "Ticket created", note: "Assigned to owner" }],
};

test("ticket creation sends employee assignment and non-anonymous customer confirmation emails", async () => {
  await withResendConfig(async (requests) => {
    const db = makeDb();
    const result = await sendTicketCreatedEmails(db, {
      org: { id: "org-1", name: "Example Retail" },
      ticket: sampleTicket,
      feedback: {
        is_anonymous: false,
        submitter_email: "customer@example.com",
        submitter_name: "Customer One",
        submitted_at: "2026-12-19T11:00:00.000Z",
      },
      location: { name: "Central Store" },
    });

    assert.equal(requests.length, 2);
    assert.deepEqual(result.map((item) => item.sent), [true, true]);
    assert.deepEqual(
      db.notifications.map((item) => item.delivery_status).sort(),
      ["sent", "sent"]
    );
    const assignment = requests.find((request) => request.body.to[0] === "owner@example.com");
    const confirmation = requests.find((request) => request.body.to[0] === "customer@example.com");
    assert.ok(assignment);
    assert.match(assignment.body.subject, /New Support Ticket Assigned/);
    assert.match(assignment.body.html, /Resolution Due Date/);
    assert.ok(confirmation);
    assert.match(confirmation.body.subject, /Your Feedback Has Been Registered/);
  });
});

test("anonymous feedback gets no customer email and ticket email retries do not duplicate", async () => {
  await withResendConfig(async (requests) => {
    const db = makeDb();
    const input = {
      org: { id: "org-1", name: "Example Retail" },
      ticket: sampleTicket,
      feedback: { is_anonymous: true, submitter_email: "customer@example.com" },
      location: { name: "Central Store" },
    };

    await sendTicketCreatedEmails(db, input);
    await sendTicketCreatedEmails(db, input);

    assert.equal(requests.length, 1);
    assert.equal(db.notifications.length, 1);
  });
});

test("failed email delivery is logged and does not throw", async () => {
  await withResendConfig(async (requests) => {
    const db = makeDb();
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const result = await sendNotificationEmail(db, {
        organizationId: "org-1",
        recipient: "owner@example.com",
        type: "ticket_assigned_email",
        subject: "Ticket assigned",
        html: "<p>Details</p>",
        text: "Details",
        idempotencyKey: "assignment-ticket-1",
      });

      assert.equal(requests.length, 1);
      assert.deepEqual(result, { sent: false, logged: true });
      assert.equal(db.notifications[0].delivery_status, "failed");
      assert.equal(db.notifications[0].failure_reason, "provider error");
    } finally {
      console.error = originalConsoleError;
    }
  }, { responseStatus: 401 });
});

test("escalation email goes to configured officials and resolved tickets are skipped", async () => {
  await withResendConfig(async (requests) => {
    const db = makeDb();
    const org = { id: "org-1", name: "Example Retail" };
    const targets = {
      l2: { areaManager: "area.manager@example.com", centralDepartmentLead: [] },
    };
    const result = await sendEscalationEmails(db, {
      org,
      ticket: sampleTicket,
      level: 2,
      targets,
      reason: "Resolution SLA expired.",
      escalationDate: "2026-12-20T12:00:00.000Z",
    });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].body.to[0], "area.manager@example.com");
    assert.match(requests[0].body.subject, /^URGENT:/);
    assert.match(requests[0].body.html, /Original Due Date/);
    assert.equal(result[0].sent, true);

    await sendEscalationEmails(db, {
      org,
      ticket: { ...sampleTicket, status: "Resolved" },
      level: 2,
      targets,
      reason: "Resolution SLA expired.",
      escalationDate: "2026-12-20T12:00:00.000Z",
    });
    assert.equal(requests.length, 1);
  });
});

test("all three HTML templates escape dynamic feedback and ticket content", () => {
  const malicious = "<script>alert(1)</script>";
  const assigned = ticketAssignedEmail({
    employeeName: "Owner",
    ticket: { ...sampleTicket, description: malicious },
    locationName: "Store",
    organization: "Org",
  });
  const customer = customerFeedbackConfirmationEmail({
    customerName: "Customer",
    ticket: sampleTicket,
    locationName: malicious,
    issueSummary: malicious,
    submittedAt: sampleTicket.created_at,
    organization: "Org",
  });
  const escalation = ticketEscalatedEmail({
    officialName: "Manager",
    ticket: sampleTicket,
    locationName: "Store",
    escalationDate: sampleTicket.created_at,
    previousActions: malicious,
    organization: "Org",
  });

  for (const email of [assigned, customer, escalation]) {
    assert.doesNotMatch(email.html, /<script>/);
    assert.match(email.html, /&lt;script&gt;/);
    assert.match(email.html, /POINTERS/);
  }
});
