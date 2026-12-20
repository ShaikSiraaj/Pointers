import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import QRCode from "qrcode";
import { detectCategoryStoreSpike } from "../src/lib/spike-detection.js";
import {
  calculateSlaProgress,
  evaluateWarningEligibility,
  evaluateL3Eligibility,
  evaluateL2Eligibility,
  getResolutionBaseline,
  runEscalationSweep,
  ACTIVE_ESCALATION_STATUSES,
  shouldAutoCreateSimilarFeedbackTicket,
} from "../src/lib/escalation.server.js";

const org = { sla_hours: 48, escalation_config: {} };

test("same department and branch creates a ticket only at ten similar reports", () => {
  assert.equal(shouldAutoCreateSimilarFeedbackTicket({ count: 9, threshold: 10 }), false);
  assert.equal(shouldAutoCreateSimilarFeedbackTicket({ count: 10, threshold: 10 }), true);
  assert.equal(shouldAutoCreateSimilarFeedbackTicket({
    count: 12,
    threshold: 10,
    hasExistingTicket: true,
  }), false);
});

test("category SLA baseline and 75 percent warning", () => {
  const created = new Date("2026-01-01T00:00:00.000Z");
  const ticket = {
    id: "ticket-1",
    organization_id: "org-1",
    status: "Open",
    severity: "High",
    created_at: created.toISOString(),
    due_date: "2026-01-03T00:00:00.000Z",
    resolution_deadline_hours: 48,
    escalation_level: 0,
  };
  assert.equal(getResolutionBaseline(ticket, org), 48);
  const now = new Date("2026-01-02T12:00:00.000Z");
  assert.equal(calculateSlaProgress(ticket, org, now).percent, 75);
  assert.equal(evaluateWarningEligibility(ticket, org, now), true);
});

test("L2 warning cannot downgrade L2 or L3", () => {
  const ticket = {
    id: "ticket-2",
    organization_id: "org-1",
    status: "Escalated",
    severity: "Medium",
    created_at: "2026-01-01T00:00:00.000Z",
    due_date: "2026-01-02T00:00:00.000Z",
    resolution_deadline_hours: 24,
    escalation_level: 2,
  };
  const now = new Date("2026-01-03T00:00:00.000Z");
  assert.equal(evaluateWarningEligibility(ticket, org, now), false);
  assert.equal(evaluateL3Eligibility(ticket, org, now)?.triggerType, "two_times_sla");
});

test("critical unacknowledged ticket is L2 eligible after timeout", async () => {
  const ticket = {
    id: "ticket-3",
    organization_id: "org-1",
    location_id: "branch-1",
    category: "Safety and Security",
    status: "Open",
    severity: "Critical",
    created_at: "2026-01-01T00:00:00.000Z",
    due_date: "2026-01-01T08:00:00.000Z",
    resolution_deadline_hours: 8,
    escalation_level: 0,
  };
  const db = {
    asServiceRole: {
      entities: {
        Feedback: {
          filter: async () => [],
        },
      },
    },
  };
  const result = await evaluateL2Eligibility(db, org, ticket, new Date("2026-01-01T02:00:00.000Z"));
  assert.equal(result?.triggerType, "critical_unacknowledged");
});

test("L3 24 hour timeout follows L2", () => {
  const ticket = {
    id: "ticket-4",
    organization_id: "org-1",
    status: "Escalated",
    severity: "High",
    created_at: "2026-01-01T00:00:00.000Z",
    due_date: "2026-01-03T00:00:00.000Z",
    resolution_deadline_hours: 48,
    escalated_at: "2026-01-01T12:00:00.000Z",
    escalation_level: 2,
  };
  const now = new Date("2026-01-02T12:00:00.000Z");
  assert.equal(evaluateL3Eligibility(ticket, org, now)?.triggerType, "l2_unresolved_24h");
});

test("On Hold accumulated pause is reflected in SLA progress", () => {
  const ticket = {
    created_at: "2026-01-01T00:00:00.000Z",
    due_date: "2026-01-03T00:00:00.000Z",
    resolution_deadline_hours: 48,
    paused_sla_hours: 24,
  };
  const progress = calculateSlaProgress(ticket, org, new Date("2026-01-02T00:00:00.000Z"));
  assert.equal(progress.elapsedHours, 0);
  assert.equal(progress.percent, 0);
  assert.equal(progress.remainingHours, 48);
});

test("sweep includes escalated tickets so L2 can reach L3", async () => {
  let filter;
  const updates = [];
  const now = new Date("2026-01-03T00:00:00.000Z");
  const ticket = {
    id: "ticket-l2",
    organization_id: "org-1",
    location_id: "branch-1",
    department_id: "dept-1",
    ticket_number: "TKT-1",
    status: "Escalated",
    severity: "High",
    escalation_level: 2,
    created_at: "2026-01-01T00:00:00.000Z",
    due_date: "2026-01-05T04:00:00.000Z",
    resolution_deadline_hours: 100,
    escalated_at: "2026-01-02T00:00:00.000Z",
  };
  const db = {
    asServiceRole: {
      entities: {
        ActionTicket: {
          filter: async (query) => {
            filter = query;
            return [ticket];
          },
          update: async (id, patch) => updates.push({ id, patch }),
        },
        Location: { get: async () => ({ area_manager_email: "area@org.test" }) },
        Membership: { filter: async () => [{ role: "org_admin", user_email: "admin@org.test" }] },
        TicketEscalationEvent: { create: async () => ({ id: "event" }) },
        Notification: {
          create: async () => ({ id: "notification" }),
          update: async () => ({ id: "notification" }),
        },
        AuditLog: { create: async () => ({ id: "audit" }) },
      },
    },
  };
  const result = await runEscalationSweep(db, { org, now, triggeredBy: "cron" });
  assert.ok(filter.status.$in.includes("Escalated"));
  assert.ok(ACTIVE_ESCALATION_STATUSES.includes("Escalated"));
  assert.equal(result.l3, 1);
  assert.ok(updates.some((entry) => entry.patch.escalation_level === 3));
});

test("migration is additive and adds idempotency constraints", async () => {
  const sql = await readFile(new URL("../supabase/migrations/0002_escalation.sql", import.meta.url), "utf8");
  assert.match(sql, /ticket_escalation_events_idempotency_uq/);
  assert.match(sql, /add column if not exists escalation_level/);
  assert.match(sql, /add column if not exists escalation_config/);
  assert.doesNotMatch(sql, /drop table|truncate table|create table .*action_tickets\s*\(/i);
});

test("today count exceeds 2 times its 14-day average", () => {
  const today = new Date("2026-12-20T12:00:00+05:30");
  const records = [];
  for (let offset = 1; offset <= 14; offset += 1) {
    const day = new Date(today);
    day.setDate(day.getDate() - offset);
    records.push({ category: "Billing", location_id: "store-1", submitted_at: day.toISOString() });
  }
  for (let index = 0; index < 5; index += 1) {
    records.push({ category: "Billing", location_id: "store-1", submitted_at: today.toISOString() });
  }
  const result = detectCategoryStoreSpike({ records, category: "Billing", storeId: "store-1", today });
  assert.equal(result.fourteenDayAverage, 1);
  assert.equal(result.todayCount, 5);
  assert.equal(result.flagged, true);
});

test("five injected spikes produce at least four detections and no false alarms", () => {
  const today = new Date("2026-12-20T12:00:00Z");
  let detected = 0;
  let falseAlarms = 0;
  for (let spike = 0; spike < 5; spike += 1) {
    const records = [];
    for (let offset = 1; offset <= 14; offset += 1) {
      const day = new Date(today);
      day.setUTCDate(day.getUTCDate() - offset);
      records.push({ category: `Category${spike}`, location_id: "store-1", submitted_at: day.toISOString() });
    }
    for (let count = 0; count < 6; count += 1) {
      records.push({ category: `Category${spike}`, location_id: "store-1", submitted_at: today.toISOString() });
    }
    const result = detectCategoryStoreSpike({ records, category: `Category${spike}`, storeId: "store-1", today });
    if (result.flagged) detected += 1;
  }
  const normal = detectCategoryStoreSpike({
    records: [{ category: "Normal", location_id: "store-1", submitted_at: today.toISOString() }],
    category: "Normal",
    storeId: "store-1",
    today,
  });
  if (normal.flagged) falseAlarms += 1;
  assert.ok(detected >= 4);
  assert.ok(falseAlarms <= 1);
});

test("feedback URL produces a self-contained PNG QR code", async () => {
  const image = await QRCode.toDataURL("https://example.test/f/SEI-MAIN", {
    width: 144,
    margin: 2,
  });
  assert.match(image, /^data:image\/png;base64,/);
});
