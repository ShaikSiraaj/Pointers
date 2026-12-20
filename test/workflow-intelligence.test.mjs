import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import {
  isEvidenceInFeedback,
  issueAnalysisIdentity,
  safeRecommendation,
} from "../src/lib/analysis-validation.server.js";
import { canAccessTicket, filterTicketsByAccess } from "../src/lib/ticket-access.server.js";
import {
  calculateSlaProgress,
  detectRepeatComplaints,
  evaluateL2Eligibility,
} from "../src/lib/escalation.server.js";

test("AI evidence must be present in the original feedback", () => {
  assert.equal(isEvidenceInFeedback("queue is too long", "The queue is too long today."), true);
  assert.equal(isEvidenceInFeedback("waited for 3 hours", "The queue is too long today."), false);
});

test("unsupported recommendations are replaced instead of accepted", () => {
  const fallback = "Review the report and confirm the facts.";
  assert.deepEqual(
    safeRecommendation("Promise to refund 500 dollars immediately.", "The queue was too long.", fallback),
    { value: fallback, accepted: false }
  );
  assert.equal(
    safeRecommendation("Review the long queue with the branch team.", "The queue was too long.", fallback).accepted,
    true
  );
});

test("analysis retry identity is stable across whitespace and case changes", () => {
  const first = issueAnalysisIdentity("feedback-1", {
    category: "Billing",
    subcategory: "Queue delay",
    evidence: "Too much waiting",
  });
  const retry = issueAnalysisIdentity("feedback-1", {
    category: " billing ",
    subcategory: "QUEUE DELAY",
    evidence: "Too much   waiting",
  });
  assert.equal(first, retry);
});

test("explicit branch-department assignments constrain ticket access", () => {
  const member = { id: "member-1", role: "department_owner", department_ids: ["dept-1"] };
  const ticket = { location_id: "branch-1", department_id: "dept-1" };
  const assignment = {
    active: true,
    location_id: "branch-1",
    department_id: "dept-1",
    primary_membership_id: "member-2",
    backup_membership_id: null,
  };
  assert.equal(canAccessTicket(member, ticket, [assignment]), false);
  assert.deepEqual(filterTicketsByAccess([ticket], member, [assignment]), []);
  assert.equal(
    canAccessTicket(member, ticket, [{ ...assignment, primary_membership_id: member.id }]),
    true
  );
  assert.equal(
    canAccessTicket(member, ticket, [{
      ...assignment,
      location_id: "another-branch",
      primary_membership_id: member.id,
    }]),
    false
  );
});

test("reopened SLA cycle measures elapsed time from the cycle start", () => {
  const progress = calculateSlaProgress(
    {
      created_at: "2026-01-01T00:00:00.000Z",
      sla_cycle_started_at: "2026-01-03T00:00:00.000Z",
      due_date: "2026-01-05T00:00:00.000Z",
      resolution_deadline_hours: 48,
    },
    { sla_hours: 48 },
    new Date("2026-01-04T00:00:00.000Z")
  );
  assert.equal(progress.elapsedHours, 24);
  assert.equal(progress.percent, 50);
});

test("category escalation deadline triggers before the general SLA", async () => {
  const result = await evaluateL2Eligibility(
    { asServiceRole: { entities: {} } },
    { sla_hours: 48, escalation_config: {} },
    {
      status: "In Progress",
      severity: "Medium",
      created_at: "2026-01-01T00:00:00.000Z",
      sla_cycle_started_at: "2026-01-01T00:00:00.000Z",
      due_date: "2026-01-03T00:00:00.000Z",
      resolution_deadline_hours: 48,
      escalation_after_hours: 2,
      escalation_level: 0,
    },
    new Date("2026-01-01T03:00:00.000Z")
  );
  assert.equal(result?.triggerType, "category_escalation_deadline");
});

test("semantic repeat complaints aggregate across branches", async () => {
  const recent = new Date(Date.now() - 2 * 86400000).toISOString();
  const feedback = [
    { id: "fb-1", reference: "FB-1", location_id: "branch-1", category: "Billing", actionable: true, submitted_at: recent },
    { id: "fb-2", reference: "FB-2", location_id: "branch-2", category: "Checkout", actionable: true, submitted_at: recent },
    { id: "fb-3", reference: "FB-3", location_id: "branch-1", category: "Billing", actionable: true, submitted_at: recent },
  ];
  const issues = feedback.map((row) => ({
    feedback_id: row.id,
    theme_label: "checkout queue delay",
    theme_confidence: 0.9,
    theme_review_status: "approved",
  }));
  const db = {
    asServiceRole: {
      entities: {
        Feedback: { filter: async () => feedback },
        ExtractedIssue: {
          filter: async () => issues,
          get: async () => ({ theme_label: "checkout queue delay" }),
        },
      },
    },
  };
  const result = await detectRepeatComplaints(
    db,
    { escalation_config: { repeat_complaint_threshold: 3, repeat_complaint_lookback_days: 7 } },
    { issue_id: "issue-1", category: "Billing" }
  );
  assert.equal(result.matched, true);
  assert.equal(result.count, 3);
  assert.equal(result.branchCount, 2);
});

test("new migration adds public feedback and sweep concurrency safeguards", async () => {
  const sql = await readFile(new URL("../supabase/migrations/0003_assignment_intelligence.sql", import.meta.url), "utf8");
  assert.match(sql, /create table if not exists public\.feedback_points/);
  assert.match(sql, /create table if not exists public\.location_department_assignments/);
  assert.match(sql, /create unique index if not exists extracted_issues_analysis_identity_uq/);
  assert.match(sql, /create or replace function public\.consume_public_feedback_rate_limit/);
  assert.match(sql, /create or replace function public\.claim_escalation_sweep/);
  assert.match(sql, /create or replace function public\.release_escalation_sweep/);
  assert.doesNotMatch(sql, /drop table|truncate table/i);
});

test("member password migration adds encrypted organization settings without destructive operations", async () => {
  const sql = await readFile(new URL("../supabase/migrations/0004_member_password.sql", import.meta.url), "utf8");
  assert.match(sql, /alter table public\.organizations/i);
  assert.match(sql, /add column if not exists default_member_password_encrypted text/i);
  assert.doesNotMatch(sql, /drop table|truncate table|drop column/i);
});
