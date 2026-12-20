import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  logAudit,
  makeReference,
  notifyStaff,
  priorityBreakdown,
  requireOrg,
  staffEmails,
} from "@/lib/workspace-core";
import { canAccessTicket } from "@/lib/ticket-access.server";
import { canAccessLocation, requireOrganizationWideManager } from "@/lib/access-scope";
import { SEVERITY_FACTOR } from "@/lib/taxonomy";

const MANAGERS = ["org_admin", "manager"];
const STAFF = ["org_admin", "manager", "department_owner"];

async function markAnalysisFailed(sr, feedbackId, error) {
  if ([409, 429].includes(error?.status)) return;
  try {
    await sr.entities.Feedback.update(feedbackId, {
      status: "failed",
      analysis_error: error?.message || "AI analysis failed",
    });
  } catch (statusError) {
    console.error(`Could not mark feedback ${feedbackId} as failed after analysis.`, statusError);
  }
}

export const submitFeedback = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      text: z.string().min(5).max(4000),
      rating: z.number().min(1).max(5).optional(),
      category: z.string().max(80).optional(),
      department_id: z.string().max(80).optional(),
      location_id: z.string().max(80).optional(),
      source: z.string().max(60).optional(),
      language: z.string().max(30).optional(),
      is_anonymous: z.boolean().optional(),
      name: z.string().max(120).optional(),
      email: z.string().max(160).optional(),
      phone: z.string().max(40).optional(),
      attachments: z.array(z.object({ name: z.string().max(160), file_uri: z.string().max(500) })).max(3).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user);

    const category = (org.categories || []).find((c) => c.name === data.category);
    const departmentId = category?.department_id || data.department_id || "";
    const defaultLocationId = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids[0]
      : org.locations?.[0]?.id || "";
    const locationId = data.location_id || defaultLocationId;
    if (membership.role === "manager" && !canAccessLocation(membership, locationId)) {
      throw Object.assign(new Error("This location is outside your assigned scope."), { status: 403 });
    }
    const reference = makeReference();

    const feedback = await sr.entities.Feedback.create({
      organization_id: org.id,
      reference,
      location_id: locationId,
      department_id: departmentId,
      category: data.category || "",
      rating: data.rating || 0,
      text: data.text.trim(),
      source: data.source || (org.domain === "retail" ? "Store Feedback" : "Student Feedback"),
      language: data.language || "English",
      is_anonymous: Boolean(data.is_anonymous),
      submitter_name: data.is_anonymous ? "" : data.name || profile.full_name,
      submitter_email: data.is_anonymous ? "" : data.email || context.user.email,
      submitter_phone: data.is_anonymous ? "" : data.phone || "",
      submitter_user_id: context.user.id,
      attachments: data.attachments || [],
      status: "pending",
      visibility: category?.sensitive ? "restricted" : "standard",
      submitted_at: new Date().toISOString(),
      created_by_name: data.is_anonymous ? "Anonymous" : profile.full_name,
    });

    if (org.ai_provider === "external" && !org.external_api_url) {
      await sr.entities.Feedback.update(feedback.id, {
        status: "failed",
        analysis_error: "The external ML endpoint is not configured. Add it in Settings or switch to the built-in engine.",
      });
      return { id: feedback.id, reference, analysis: "failed", message: "External ML endpoint is not configured." };
    }

    try {
      const { analyzeFeedbackRecord } = await import("@/lib/analysis.server");
      await analyzeFeedbackRecord(db, {
        feedback,
        org,
        actor: { email: context.user.email, full_name: profile.full_name },
        automatic: true,
      });
      return { id: feedback.id, reference, analysis: "analyzed" };
    } catch (error) {
      if (error?.status === 409) {
        return { id: feedback.id, reference, analysis: "processing" };
      }
      if (error?.status === 429) {
        return { id: feedback.id, reference, analysis: "pending" };
      }
      await markAnalysisFailed(sr, feedback.id, error);
      return {
        id: feedback.id,
        reference,
        analysis: "failed",
        message: error?.message || "Analysis failed. You can retry from the AI Analyzer.",
      };
    }
  });

export const analyzeFeedback = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, MANAGERS);
    const feedback = await sr.entities.Feedback.get(data.id).catch(() => null);
    if (!feedback || feedback.organization_id !== org.id) {
      throw Object.assign(new Error("Feedback not found"), { status: 404 });
    }
    if (!canAccessTicket(membership, feedback)) {
      throw Object.assign(new Error("This feedback is outside your assigned locations."), { status: 403 });
    }
    if (org.ai_provider === "external" && !org.external_api_url) {
      throw Object.assign(
        new Error("The external ML endpoint is not configured. Add it in Settings or switch to the built-in engine."),
        { status: 400 }
      );
    }
    const { analyzeFeedbackRecord } = await import("@/lib/analysis.server");
    try {
      return await analyzeFeedbackRecord(db, {
        feedback,
        org,
        actor: { email: context.user.email, full_name: profile.full_name },
      });
    } catch (error) {
      await markAnalysisFailed(sr, feedback.id, error);
      throw error;
    }
  });

export const analyzePending = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ limit: z.number().int().min(1).max(5).optional() }).optional())
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, MANAGERS);
    if (org.ai_provider === "external" && !org.external_api_url) {
      throw Object.assign(
        new Error("The external ML endpoint is not configured. Add it in Settings or switch to the built-in engine."),
        { status: 400 }
      );
    }
    const limit = data?.limit || 5;
    const locationFilter = membership.role === "manager" && membership.location_ids?.length
      ? { location_id: { $in: membership.location_ids } }
      : {};
    const pending = (await sr.entities.Feedback.filter(
      { organization_id: org.id, status: "pending", ...locationFilter },
      { sort: "created_date", limit }
    )).filter((feedback) => canAccessTicket(membership, feedback)).slice(0, limit);

    const { analyzeFeedbackRecord } = await import("@/lib/analysis.server");
    const results = [];
    for (const feedback of pending) {
      try {
        await analyzeFeedbackRecord(db, {
          feedback,
          org,
          actor: { email: context.user.email, full_name: profile.full_name },
          automatic: true,
        });
        results.push({ id: feedback.id, ok: true });
      } catch (error) {
        if (error?.status === 429) {
          results.push({
            id: feedback.id,
            ok: false,
            retryable: true,
            retryAfterMs: error.retryAfterMs || 60000,
            message: error.message,
          });
          break;
        }
        await markAnalysisFailed(sr, feedback.id, error);
        results.push({ id: feedback.id, ok: false, message: error?.message });
      }
    }
    return {
      processed: results.length,
      succeeded: results.filter((r) => r.ok).length,
      retryAfterMs: results.find((result) => result.retryable)?.retryAfterMs || 0,
      results,
    };
  });

export const routeIssue = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      issueId: z.string().min(1),
      department_id: z.string().min(1),
      severity: z.enum(["Low", "Medium", "High", "Critical"]).optional(),
      priority_score: z.number().min(0).max(100).optional(),
      comment: z.string().max(600).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, MANAGERS);
    const issue = await sr.entities.ExtractedIssue.get(data.issueId).catch(() => null);
    if (!issue || issue.organization_id !== org.id) {
      throw Object.assign(new Error("Issue not found"), { status: 404 });
    }
    const feedback = await sr.entities.Feedback.get(issue.feedback_id).catch(() => null);
    if (!feedback || feedback.organization_id !== org.id || !canAccessTicket(membership, feedback)) {
      throw Object.assign(new Error("This issue is outside your assigned locations."), { status: 403 });
    }
    const department = (org.departments || []).find((d) => d.id === data.department_id);

    await sr.entities.ExtractedIssue.update(issue.id, {
      department_id: data.department_id,
      department_name: department?.name || issue.department_name,
      severity: data.severity || issue.severity,
      priority_score: data.priority_score ?? issue.priority_score,
    });

    if (issue.ticket_id) {
      const ticket = await sr.entities.ActionTicket.get(issue.ticket_id).catch(() => null);
      if (ticket) {
        await sr.entities.ActionTicket.update(ticket.id, {
          department_id: data.department_id,
          department_name: department?.name || ticket.department_name,
          severity: data.severity || ticket.severity,
          priority_score: data.priority_score ?? ticket.priority_score,
          history: [
            ...(ticket.history || []),
            {
              at: new Date().toISOString(),
              by: profile.full_name,
              action: "Routed to " + (department?.name || "department"),
              note: data.comment || "",
            },
          ],
        });
      }
    }

    await logAudit(db, {
      orgId: org.id,
      actor: { email: context.user.email, full_name: profile.full_name },
      action: "issue.routed",
      entityType: "ExtractedIssue",
      entityId: issue.id,
      details: `Routed to ${department?.name || data.department_id}`,
    });

    return { ok: true };
  });

export const reviewIssue = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      issueId: z.string().min(1),
      category: z.string().max(160).optional(),
      subcategory: z.string().max(120).optional(),
      severity: z.enum(["Low", "Medium", "High", "Critical"]).optional(),
      evidence: z.string().max(1000).optional(),
      recommended_action: z.string().max(500).optional(),
      theme_label: z.string().trim().min(2).max(120).optional(),
      theme_review_status: z.enum(["approved", "rejected"]).optional(),
      reason: z.string().trim().max(500).optional(),
    }).refine((value) => Object.keys(value).some((key) => key !== "issueId" && key !== "reason"), {
      message: "Change at least one review field.",
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, MANAGERS);
    const issue = await sr.entities.ExtractedIssue.get(data.issueId).catch(() => null);
    if (!issue || issue.organization_id !== org.id) {
      throw Object.assign(new Error("Issue not found."), { status: 404 });
    }

    const feedback = await sr.entities.Feedback.get(issue.feedback_id).catch(() => null);
    if (!feedback || feedback.organization_id !== org.id) {
      throw Object.assign(new Error("Original feedback not found."), { status: 404 });
    }
    if (!canAccessTicket(membership, feedback)) {
      throw Object.assign(new Error("This issue is outside your assigned locations."), { status: 403 });
    }
    const patch = {};
    const corrections = [];
    for (const field of [
      "category",
      "subcategory",
      "severity",
      "evidence",
      "recommended_action",
      "theme_label",
      "theme_review_status",
    ]) {
      if (data[field] === undefined || data[field] === issue[field]) continue;
      if (field === "evidence") {
        const quote = data.evidence.trim().replace(/\s+/g, " ").toLocaleLowerCase();
        const original = String(feedback.text || "").replace(/\s+/g, " ").toLocaleLowerCase();
        if (quote.length < 5 || !original.includes(quote)) {
          throw Object.assign(new Error("Evidence must be a verbatim excerpt from the original feedback."), { status: 400 });
        }
      }
      if (field === "category") {
        const category = (org.categories || []).find((item) => item.name === data.category && item.active !== false);
        if (!category) throw Object.assign(new Error("Choose an active category in this organization."), { status: 400 });
        patch.department_id = category.department_id || issue.department_id;
        patch.department_name = category.department_name || issue.department_name;
      }
      if (field === "severity") {
        const categoryName = data.category || issue.category;
        const category = (org.categories || []).find((item) => item.name === categoryName);
        const order = ["Low", "Medium", "High", "Critical"];
        if (category?.min_severity && order.indexOf(data.severity) < order.indexOf(category.min_severity)) {
          throw Object.assign(new Error(`Severity cannot be lower than this category's ${category.min_severity} minimum.`), { status: 400 });
        }
      }
      patch[field] = field === "evidence" ? data.evidence.trim() : data[field];
      corrections.push({
        field_name: field,
        previous_value: issue[field] ?? null,
        corrected_value: patch[field],
      });
    }
    if (patch.theme_label && data.theme_review_status === undefined) patch.theme_review_status = "approved";
    patch.human_corrected_fields = [...new Set([...(issue.human_corrected_fields || []), ...corrections.map((item) => item.field_name)])];
    if (patch.severity || patch.category) {
      const selectedCategory = (org.categories || []).find((item) => item.name === (patch.category || issue.category));
      const factors = issue.priority_breakdown?.factors || {};
      const breakdown = priorityBreakdown({
        severity: SEVERITY_FACTOR[patch.severity || issue.severity],
        frequency: factors.frequency || 0,
        trend: factors.trend || 0,
        impact: selectedCategory?.sensitive ? 1 : factors.impact ?? 0,
        actionability: factors.actionability ?? (issue.actionable ? 1 : 0),
        weights: org.priority_weights,
        thresholds: org.priority_thresholds,
      });
      patch.priority_score = breakdown.score;
      patch.priority_breakdown = breakdown;
    }
    await sr.entities.ExtractedIssue.update(issue.id, patch);
    for (const correction of corrections) {
      await sr.entities.AiReviewEvent.create({
        organization_id: org.id,
        feedback_id: feedback.id,
        issue_id: issue.id,
        reviewer_email: context.user.email,
        ...correction,
        reason: data.reason || "",
      });
    }
    if (issue.ticket_id) {
      const ticket = await sr.entities.ActionTicket.get(issue.ticket_id).catch(() => null);
      if (ticket?.organization_id === org.id) {
        const ticketPatch = {};
        if (patch.category) ticketPatch.category = patch.category;
        if (patch.severity) ticketPatch.severity = patch.severity;
        if (patch.priority_score !== undefined) ticketPatch.priority_score = patch.priority_score;
        if (patch.recommended_action) ticketPatch.recommended_action = patch.recommended_action;
        if (patch.evidence) ticketPatch.description = patch.evidence;
        if (patch.department_id) ticketPatch.department_id = patch.department_id;
        if (patch.department_name) ticketPatch.department_name = patch.department_name;
        if (Object.keys(ticketPatch).length) await sr.entities.ActionTicket.update(ticket.id, ticketPatch);
      }
    }
    await logAudit(db, {
      orgId: org.id,
      actor: profile,
      action: "issue.reviewed",
      entityType: "ExtractedIssue",
      entityId: issue.id,
      details: corrections.map((item) => item.field_name).join(", "),
    });
    return { ok: true, corrected: corrections.length };
  });

export const createTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      issueId: z.string().min(1),
      owner_email: z.string().max(160).optional(),
      owner_name: z.string().max(120).optional(),
      department_id: z.string().max(80).optional(),
      due_date: z.string().max(40).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, STAFF);
    const issue = await sr.entities.ExtractedIssue.get(data.issueId).catch(() => null);
    if (!issue || issue.organization_id !== org.id) {
      throw Object.assign(new Error("Issue not found"), { status: 404 });
    }
    if (issue.ticket_id) {
      throw Object.assign(new Error("An action ticket already exists for this issue."), { status: 409 });
    }
    const feedback = await sr.entities.Feedback.get(issue.feedback_id).catch(() => null);
    if (!feedback || feedback.organization_id !== org.id || !canAccessTicket(membership, feedback)) {
      throw Object.assign(new Error("This issue is outside your assigned locations."), { status: 403 });
    }
    const departmentId = data.department_id || issue.department_id;
    const department = (org.departments || []).find((d) => d.id === departmentId);

    const prepared = {
      ...issue,
      department_id: departmentId,
      department_name: department?.name || issue.department_name,
      actionable: true,
    };
    const { createTicketForIssue } = await import("@/lib/analysis.server");
    const ticket = await createTicketForIssue(db, {
      org,
      issue: prepared,
      feedback,
      actor: { email: context.user.email, full_name: profile.full_name },
      sendEmails: false,
    });
    if (!ticket) throw Object.assign(new Error("The ticket could not be created."), { status: 500 });

    const patch = {};
    if (data.owner_email) {
      patch.owner_email = data.owner_email;
      patch.owner_name = data.owner_name || data.owner_email;
    }
    if (data.owner_name) patch.owner_name = data.owner_name;
    if (data.due_date) {
      patch.due_date = data.due_date;
      patch.original_due_date = data.due_date;
    }
    if (data.owner_email) {
      patch.assigned_at = new Date().toISOString();
      patch.assigned_by_email = context.user.email;
    }
    let finalTicket = ticket;
    if (Object.keys(patch).length) {
      finalTicket = await sr.entities.ActionTicket.update(ticket.id, {
        ...patch,
        status: data.owner_email ? "Assigned" : ticket.status,
      });
    }
    try {
      const { sendTicketCreatedEmails } = await import("@/lib/email-notifications.server");
      await sendTicketCreatedEmails(db, {
        org,
        ticket: finalTicket,
        feedback,
        fromEmail: context.user.email,
        fromName: profile.full_name,
      });
    } catch (error) {
      console.error("Could not prepare ticket creation email notifications.", { ticketId: finalTicket.id, error });
    }
    return { id: ticket.id, ticket_number: ticket.ticket_number };
  });

export const updateTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      status: z
        .enum(["Open", "Assigned", "In Progress", "Resolved", "Verified", "Closed", "Reopened", "Escalated", "On Hold"])
        .optional(),
      owner_email: z.string().max(160).optional(),
      owner_name: z.string().max(120).optional(),
      department_id: z.string().max(80).optional(),
      due_date: z.string().max(40).optional(),
      priority_score: z.number().min(0).max(100).optional(),
      resolution_notes: z.string().max(2000).optional(),
      root_cause_note: z.string().max(2000).nullish(),
      hold_reason: z.string().max(1000).optional(),
      acknowledged: z.boolean().optional(),
      comment: z.string().max(1000).optional(),
      verification_status: z.enum(["Pending", "Verified", "Rejected"]).optional(),
      estimated_customers_affected: z.number().int().min(0).optional(),
      affected_branch_count: z.number().int().min(0).optional(),
      business_hours_disrupted: z.number().min(0).optional(),
      impact_source: z.string().trim().max(500).optional(),
      financial_exposure: z.number().min(0).optional(),
      financial_exposure_source: z.string().trim().max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, STAFF);
    const ticket = await sr.entities.ActionTicket.get(data.id).catch(() => null);
    if (!ticket || ticket.organization_id !== org.id) {
      throw Object.assign(new Error("Ticket not found"), { status: 404 });
    }
    const assignments = await sr.entities.LocationDepartmentAssignment.filter(
      { organization_id: org.id, department_id: ticket.department_id, active: true },
      { limit: 1000 }
    );
    if (!canAccessTicket(membership, ticket, assignments)) {
      throw Object.assign(new Error("This ticket is outside your assigned branch or department."), { status: 403 });
    }
    if (
      [data.estimated_customers_affected, data.affected_branch_count, data.business_hours_disrupted]
        .some((value) => Number(value) > 0) &&
      String(data.impact_source || ticket.impact_source || "").trim().length < 8
    ) {
      throw Object.assign(new Error("Provide a source for the operational impact figures."), { status: 400 });
    }
    if (
      Number(data.financial_exposure ?? ticket.financial_exposure) > 0 &&
      String(data.financial_exposure_source || ticket.financial_exposure_source || "").trim().length < 8
    ) {
      throw Object.assign(new Error("Provide a source for the financial exposure figure."), { status: 400 });
    }
    if (data.department_id && data.department_id !== ticket.department_id) {
      const targetAssignments = await sr.entities.LocationDepartmentAssignment.filter(
        { organization_id: org.id, department_id: data.department_id, active: true },
        { limit: 1000 }
      );
      if (!canAccessTicket(membership, { ...ticket, department_id: data.department_id }, targetAssignments)) {
        throw Object.assign(new Error("You cannot move this ticket to that department."), { status: 403 });
      }
    }

    const patch = {};
    const history = [...(ticket.history || [])];
    const now = new Date().toISOString();
    const verifierRoles = ["org_admin", "manager", "area_manager", "regional_manager", "qa"];
    const isManager = verifierRoles.includes(membership.role);
    const notes =
      data.resolution_notes !== undefined
        ? data.resolution_notes.trim()
        : String(ticket.resolution_notes || "").trim();
    const movingToResolved = data.status === "Resolved" && data.status !== ticket.status;
    const movingToEscalated = data.status === "Escalated" && data.status !== ticket.status;
    const wantsVerification =
      data.verification_status === "Verified" ||
      data.verification_status === "Rejected" ||
      (data.status === "Verified" && data.status !== ticket.status);

    if (movingToResolved && notes.length < 10) {
      throw Object.assign(
        new Error("Add resolution notes of at least 10 characters before marking this ticket resolved."),
        { status: 400 }
      );
    }
    if (movingToEscalated && String(data.comment || "").trim().length < 10) {
      throw Object.assign(new Error("Add a measurable reason of at least 10 characters before escalating this ticket."), { status: 400 });
    }
    if (movingToResolved && Number(ticket.escalation_level) >= 3) {
      const rootCause = String(data.root_cause_note ?? ticket.root_cause_note ?? "").trim();
      if (rootCause.length < 10) {
        throw Object.assign(
          new Error("A root-cause note of at least 10 characters is required before resolving an L3 ticket."),
          { status: 400 }
        );
      }
    }
    if (wantsVerification) {
      if (!isManager) {
        throw Object.assign(new Error("Only an organization admin or manager can verify a resolution."), { status: 403 });
      }
      if (ticket.resolved_by_email && ticket.resolved_by_email === context.user.email) {
        throw Object.assign(
          new Error("You resolved this ticket — a different manager has to verify it."),
          { status: 403 }
        );
      }
      if (!notes) {
        throw Object.assign(new Error("There is no resolution to verify yet."), { status: 400 });
      }
    }

    if (data.status && data.status !== ticket.status) {
      if (data.status === "Closed" && ticket.verification_status !== "Verified" && data.verification_status !== "Verified") {
        throw Object.assign(new Error("Only an independently verified ticket can be closed."), { status: 400 });
      }
      patch.status = data.status;
      history.push({ at: now, by: profile.full_name, action: `Status changed to ${data.status}`, note: data.comment || "" });
      if (data.status === "Escalated") {
        patch.escalation_level = Math.max(1, Number(ticket.escalation_level) || 0);
        patch.escalated_at = now;
        patch.escalation_reason = String(data.comment || "").trim();
      }
      if (["Resolved", "Verified", "Closed"].includes(data.status) && !ticket.resolution_date) {
        patch.resolution_date = now;
      }
      if (data.status === "Verified") patch.verification_status = "Verified";
      if (data.status === "Resolved") {
        patch.verification_status = "Pending";
        patch.resolution_date = now;
        patch.resolved_by_email = context.user.email;
        patch.resolved_by_name = profile.full_name;
        patch.resolution_submitted_at = now;
      }
      if (data.status === "Verified") {
        patch.verified_at = now;
        patch.verified_by_email = context.user.email;
      }
      if (data.status === "Closed") {
        patch.closed_at = now;
      }
      if (data.status === "On Hold") {
        patch.on_hold_at = now;
        patch.on_hold_by_email = context.user.email;
        patch.on_hold_reason = data.hold_reason?.trim() || "";
      }
      if (ticket.status === "On Hold" && data.status !== "On Hold") {
        const heldAt = new Date(ticket.on_hold_at || now).getTime();
        const pauseEnabled = org.escalation_config?.pause_sla_on_hold !== false;
        if (pauseEnabled && Number.isFinite(heldAt)) {
          patch.paused_sla_hours =
            (Number(ticket.paused_sla_hours) || 0) +
            Math.max(0, (Date.now() - heldAt) / 3600000);
        }
      }
      if (data.status === "Reopened") {
        patch.resolution_date = "";
        patch.verification_status = "Pending";
        patch.resolved_by_email = "";
        patch.resolved_by_name = "";
        patch.verified_at = "";
        patch.verified_by_email = "";
        patch.closed_at = "";
        patch.reopened_at = now;
        patch.reopened_by_email = context.user.email;
        patch.sla_cycle_started_at = now;
        patch.paused_sla_hours = 0;
        patch.last_warning_at = null;
        const baseline = Number(ticket.resolution_deadline_hours) > 0
          ? Number(ticket.resolution_deadline_hours)
          : Number(ticket.sla_hours) > 0
            ? Number(ticket.sla_hours)
            : Number(org.sla_hours) > 0
              ? Number(org.sla_hours)
              : 48;
        patch.due_date = new Date(Date.now() + baseline * 3600000).toISOString();
      }
    }
    if (data.owner_email !== undefined) {
      patch.owner_email = data.owner_email;
      patch.owner_name = data.owner_name || data.owner_email;
      if (data.owner_email) {
        patch.assigned_at = now;
        patch.assigned_by_email = context.user.email;
      }
      if (data.owner_email && ticket.status === "Open") patch.status = "Assigned";
      history.push({ at: now, by: profile.full_name, action: `Owner set to ${data.owner_email || "unassigned"}`, note: "" });
    }
    if (data.department_id && data.department_id !== ticket.department_id) {
      const department = (org.departments || []).find((d) => d.id === data.department_id);
      patch.department_id = data.department_id;
      patch.department_name = department?.name || "";
      history.push({ at: now, by: profile.full_name, action: `Moved to ${department?.name || "department"}`, note: "" });
    }
    if (data.due_date) {
      patch.due_date = data.due_date;
      history.push({ at: now, by: profile.full_name, action: "Due date updated", note: "" });
    }
    if (data.priority_score !== undefined) {
      patch.priority_score = data.priority_score;
      history.push({ at: now, by: profile.full_name, action: `Priority set to ${data.priority_score}`, note: "" });
    }
    if (data.resolution_notes !== undefined) patch.resolution_notes = data.resolution_notes;
    if (data.root_cause_note !== undefined) patch.root_cause_note = data.root_cause_note ?? "";
    for (const field of [
      "estimated_customers_affected",
      "affected_branch_count",
      "business_hours_disrupted",
      "impact_source",
      "financial_exposure",
      "financial_exposure_source",
    ]) {
      if (data[field] !== undefined) patch[field] = data[field];
    }
    if (data.acknowledged) {
      patch.acknowledged_at = now;
      patch.acknowledged_by_email = context.user.email;
      history.push({ at: now, by: profile.full_name, action: "Ticket acknowledged", note: data.comment || "" });
    }
    if (data.verification_status) {
      patch.verification_status = data.verification_status;
      history.push({
        at: now,
        by: profile.full_name,
        action: data.verification_status === "Verified" ? "Resolution verified" : "Resolution rejected",
        note: data.comment || "",
      });
      if (data.verification_status === "Verified") {
        patch.status = "Verified";
        if (!ticket.resolution_date) patch.resolution_date = now;
        patch.verified_at = now;
        patch.verified_by_email = context.user.email;
      }
      if (data.verification_status === "Rejected") {
        patch.status = "Reopened";
        patch.resolution_date = "";
        patch.resolved_by_email = "";
        patch.resolved_by_name = "";
        patch.verified_at = "";
        patch.verified_by_email = "";
        patch.closed_at = "";
        patch.reopened_at = now;
        patch.reopened_by_email = context.user.email;
        patch.sla_cycle_started_at = now;
        patch.paused_sla_hours = 0;
        patch.last_warning_at = null;
        const baseline = Number(ticket.resolution_deadline_hours) > 0
          ? Number(ticket.resolution_deadline_hours)
          : Number(ticket.sla_hours) > 0
            ? Number(ticket.sla_hours)
            : Number(org.sla_hours) > 0
              ? Number(org.sla_hours)
              : 48;
        patch.due_date = new Date(Date.now() + baseline * 3600000).toISOString();
      }
    }
    if (data.comment) {
      await sr.entities.TicketComment.create({
        organization_id: org.id,
        ticket_id: ticket.id,
        author_email: context.user.email,
        author_name: profile.full_name,
        body: data.comment,
      });
    }
    patch.history = history;
    await sr.entities.ActionTicket.update(ticket.id, patch);

    let customerEmail = null;
    if (movingToResolved) {
      let feedback = null;
      if (ticket.feedback_id) {
        try {
          feedback = await sr.entities.Feedback.get(ticket.feedback_id);
        } catch (error) {
          console.error("Could not load ticket feedback for the resolution email.", {
            ticketId: ticket.id,
            error,
          });
          customerEmail = { status: "failed", reason: "Could not load submitter details." };
        }
      }
      if (!customerEmail) {
        try {
          const { sendCustomerResolutionEmail } = await import("@/lib/email-notifications.server");
          customerEmail = await sendCustomerResolutionEmail(db, {
            org,
            ticket: { ...ticket, ...patch },
            feedback,
            fromEmail: context.user.email,
            fromName: profile.full_name,
          });
        } catch (error) {
          console.error("Could not prepare the customer resolution email.", { ticketId: ticket.id, error });
          customerEmail = { status: "failed", reason: "Could not prepare the customer email." };
        }
      }
    }

    if (patch.status === "Escalated" && !["Resolved", "Verified", "Closed"].includes(ticket.status)) {
      try {
        const { resolveEscalationTargets } = await import("@/lib/escalation.server");
        const { sendTicketEscalationEmails } = await import("@/lib/email-notifications.server");
        const level = Number(patch.escalation_level) || 1;
        const targets = await resolveEscalationTargets(db, org, { ...ticket, ...patch });
        const recipients = await staffEmails(db, org.id, ["org_admin", "manager"]);
        await sendTicketEscalationEmails(db, {
          org,
          ticket: { ...ticket, ...patch },
          level,
          targets,
          recipients,
          reason: patch.escalation_reason,
          idempotencyKey: `${org.id}:${ticket.id}:manual:L${level}:${now}`,
          escalationDate: now,
        });
      } catch (error) {
        console.error("Could not prepare manual escalation email notifications.", { ticketId: ticket.id, error });
      }
    }

    if (patch.status && ["Resolved", "Verified"].includes(patch.status)) {
      await notifyStaff(db, {
        orgId: org.id,
        emails: await staffEmails(db, org.id, ["org_admin", "manager"]),
        type: "ticket_resolved",
        title: `${ticket.ticket_number} marked ${patch.status.toLowerCase()}`,
        message: ticket.title,
        link: `/tickets/${ticket.id}`,
        severity: "success",
      });
    }
    if (patch.status === "Escalated") {
      await notifyStaff(db, {
        orgId: org.id,
        emails: await staffEmails(db, org.id, ["org_admin", "manager"]),
        type: "ticket_escalated",
        title: `${ticket.ticket_number} was escalated`,
        message: patch.escalation_reason || ticket.title,
        link: `/tickets/${ticket.id}`,
        severity: "critical",
      });
    }
    if (patch.verification_status === "Rejected") {
      await notifyStaff(db, {
        orgId: org.id,
        emails: await staffEmails(db, org.id, MANAGERS),
        type: "ticket_reopened",
        title: `${ticket.ticket_number} resolution was rejected`,
        message: "The ticket is back in the queue until the work is redone.",
        link: `/tickets/${ticket.id}`,
        severity: "warning",
      });
    }

    await logAudit(db, {
      orgId: org.id,
      actor: { email: context.user.email, full_name: profile.full_name },
      action: "ticket.updated",
      entityType: "ActionTicket",
      entityId: ticket.id,
      details: Object.keys(patch).join(", "),
    });

    return { ok: true, customerEmail };
  });

export const addTicketComment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ticketId: z.string().min(1), body: z.string().min(1).max(1000) }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership, profile } = await requireOrg(db, context.user, STAFF);
    const ticket = await sr.entities.ActionTicket.get(data.ticketId).catch(() => null);
    if (!ticket || ticket.organization_id !== org.id) {
      throw Object.assign(new Error("Ticket not found"), { status: 404 });
    }
    const assignments = await sr.entities.LocationDepartmentAssignment.filter(
      { organization_id: org.id, department_id: ticket.department_id, active: true },
      { limit: 1000 }
    );
    if (!canAccessTicket(membership, ticket, assignments)) {
      throw Object.assign(new Error("This ticket is outside your assigned branch or department."), { status: 403 });
    }
    const comment = await sr.entities.TicketComment.create({
      organization_id: org.id,
      ticket_id: ticket.id,
      author_email: context.user.email,
      author_name: profile.full_name,
      body: data.body,
    });
    return comment;
  });

export const detectEmerging = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ location_id: z.string().max(80).optional() }).optional())
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    const { detectEmergingForOrg } = await import("@/lib/analysis.server");
    if (membership.role === "manager" && membership.location_ids?.length) {
      const locationId = data?.location_id;
      if (locationId && !canAccessLocation(membership, locationId)) {
        throw Object.assign(new Error("This location is outside your assigned scope."), { status: 403 });
      }
      const locations = locationId ? [locationId] : membership.location_ids;
      const results = [];
      for (const scopedLocationId of locations) {
        const alerts = await detectEmergingForOrg(db, {
          org,
          actor: { email: context.user.email, full_name: profile.full_name },
          locationId: scopedLocationId,
        });
        results.push(...alerts);
      }
      return { created: results.length, alerts: results };
    }
    const alerts = await detectEmergingForOrg(db, {
      org,
      actor: { email: context.user.email, full_name: profile.full_name },
      locationId: data?.location_id,
    });
    return { created: alerts.length, alerts };
  });

export const updateAlert = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      status: z.enum(["Open", "Investigating", "Resolved", "Dismissed"]),
      note: z.string().max(600).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    const alert = await sr.entities.EmergingAlert.get(data.id).catch(() => null);
    if (!alert || alert.organization_id !== org.id) {
      throw Object.assign(new Error("Alert not found"), { status: 404 });
    }
    if (!canAccessLocation(membership, alert.location_id)) {
      throw Object.assign(new Error("This alert is outside your assigned locations."), { status: 403 });
    }
    await sr.entities.EmergingAlert.update(alert.id, { status: data.status, note: data.note || alert.note || "" });
    await logAudit(db, {
      orgId: org.id,
      actor: { email: context.user.email, full_name: profile.full_name },
      action: "alert.updated",
      entityType: "EmergingAlert",
      entityId: alert.id,
      details: `Status ${data.status}`,
    });
    return { ok: true };
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ids: z.array(z.string()).max(100).optional() }).optional())
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org } = await requireOrg(db, context.user);
    const query = { organization_id: org.id, user_email: context.user.email, read: false };
    if (data?.ids?.length) {
      await sr.entities.Notification.updateMany(
        { organization_id: org.id, user_email: context.user.email, id: { $in: data.ids } },
        { $set: { read: true } }
      );
    } else {
      await sr.entities.Notification.updateMany(query, { $set: { read: true } });
    }
    return { ok: true };
  });

export const escalateOverdueTickets = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    requireOrganizationWideManager(membership);
    const { runEscalationSweep } = await import("@/lib/escalation.server");
    const result = await runEscalationSweep(db, {
      org,
      now: new Date(),
      limit: 300,
      triggeredBy: context.user.email,
    });
    return { escalated: result.l2 + result.l3, ...result };
  });