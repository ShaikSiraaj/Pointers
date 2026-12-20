import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { createHmac } from "node:crypto";
import { getAdmin } from "@/lib/db.server";
import { makeReference, notifyStaff, staffEmails } from "@/lib/workspace-core";

const codeSchema = z.string().min(3).max(40).regex(/^[A-Za-z0-9-]+$/);

export const getPublicForm = createServerFn({ method: "POST" })
  .validator(z.object({ code: codeSchema }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const [locations, points] = await Promise.all([
      sr.entities.Location.filter({ code: data.code, active: true }),
      sr.entities.FeedbackPoint.filter({ public_code: data.code, active: true }),
    ]);
    const point = points[0];
    const location = point
      ? await sr.entities.Location.get(point.location_id).catch(() => null)
      : locations[0];
    if (!location || location.active === false) return { found: false };
    const org = await sr.entities.Organization.get(location.organization_id).catch(() => null);
    if (!org || org.status === "suspended") return { found: false };
    const [categories, sources] = await Promise.all([
      sr.entities.IssueCategory.filter({ organization_id: org.id, active: true }),
      sr.entities.FeedbackSource.filter({ organization_id: org.id, active: true }),
    ]);
    return {
      found: true,
      organization: { name: org.name, domain: org.domain },
      location: { name: location.name, city: location.city },
      pointName: point?.name || "",
      categories: categories
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        .map((c) => ({ name: c.name, subcategories: c.subcategories || [] })),
      sources: sources.map((s) => s.name),
    };
  });

export const submitPublicFeedback = createServerFn({ method: "POST" })
  .validator(
    z.object({
      code: codeSchema,
      text: z.string().min(5).max(4000),
      rating: z.number().min(1).max(5).optional(),
      category: z.string().max(80).optional(),
      is_anonymous: z.boolean().optional(),
      name: z.string().max(120).optional(),
      email: z.string().max(160).optional(),
      phone: z.string().max(40).optional(),
      language: z.string().max(30).optional(),
      source: z.string().max(60).optional(),
      source: z.string().max(60).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const [locations, points] = await Promise.all([
      sr.entities.Location.filter({ code: data.code, active: true }),
      sr.entities.FeedbackPoint.filter({ public_code: data.code, active: true }),
    ]);
    const point = points[0];
    const location = point
      ? await sr.entities.Location.get(point.location_id).catch(() => null)
      : locations[0];
    if (!location || location.active === false) {
      throw Object.assign(new Error("This feedback link is not valid."), { status: 404 });
    }
    const org = await sr.entities.Organization.get(location.organization_id).catch(() => null);
    if (!org) throw Object.assign(new Error("This feedback link is not valid."), { status: 404 });

    const request = getRequest();
    const forwardedFor = request.headers.get("x-forwarded-for") || "";
    const ip = request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-real-ip") ||
      forwardedFor.split(",").pop().trim() ||
      "unknown";
    const hashSecret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!hashSecret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for public feedback rate limiting.");
    const bucketKey = createHmac("sha256", hashSecret).update(`${ip}:${location.id}`).digest("hex");
    const { data: allowed, error: rateLimitError } = await getAdmin().rpc("consume_public_feedback_rate_limit", {
      p_bucket_key: bucketKey,
      p_max_requests: 5,
      p_window_seconds: 600,
    });
    if (rateLimitError) throw rateLimitError;
    if (!allowed) {
      throw Object.assign(new Error("Too many submissions. Please wait a few minutes and try again."), { status: 429 });
    }

    const categories = await sr.entities.IssueCategory.filter({ organization_id: org.id, active: true });
    const category = categories.find((c) => c.name === data.category);
    const reference = makeReference();

    const feedback = await sr.entities.Feedback.create({
      organization_id: org.id,
      reference,
      location_id: location.id,
      feedback_point_id: point?.id || null,
      department_id: category?.department_id || "",
      category: data.category || "",
      rating: data.rating || 0,
      text: data.text.trim(),
      source: data.source || (org.domain === "retail" ? "Store Feedback" : "Student Feedback"),
      language: data.language || "English",
      is_anonymous: Boolean(data.is_anonymous),
      submitter_name: data.is_anonymous ? "" : data.name || "",
      submitter_email: data.is_anonymous ? "" : data.email || "",
      submitter_phone: data.is_anonymous ? "" : data.phone || "",
      status: "pending",
      visibility: category?.sensitive ? "restricted" : "standard",
      submitted_at: new Date().toISOString(),
      acknowledged_at: acknowledgedAt,
      created_by_name: data.is_anonymous ? "Anonymous" : data.name || "Public form",
    });

    let analysis = "analyzed";
    let analysisError = "";
    try {
      if (org.ai_provider === "external" && !org.external_api_url) {
        throw Object.assign(new Error("The external ML endpoint is not configured."), { status: 400 });
      }
      const { analyzeFeedbackRecord } = await import("@/lib/analysis.server");
      await analyzeFeedbackRecord(db, {
        feedback,
        org,
        actor: { email: "public-feedback", full_name: "Public feedback form" },
        automatic: true,
      });
    } catch (error) {
      if (error?.status === 409) {
        analysis = "processing";
      } else if (error?.status === 429) {
        analysis = "pending";
      } else {
        analysis = "failed";
        analysisError = error?.message || "AI analysis failed";
        try {
          await sr.entities.Feedback.update(feedback.id, {
            status: "failed",
            analysis_error: analysisError,
          });
        } catch (statusError) {
          console.error(`Could not mark public feedback ${feedback.id} as failed.`, statusError);
        }
      }
    }

    const emails = await staffEmails(db, org.id, ["org_admin", "manager"]);
    await notifyStaff(db, {
      orgId: org.id,
      emails,
      type: "new_feedback",
      title: "New public feedback received",
      message: `${reference} · ${data.category || "Uncategorised"} · ${
        analysis === "analyzed" ? "AI analysis complete" : analysis === "processing" ? "AI analysis in progress" : analysis === "pending" ? "AI analysis queued after provider rate limit" : "AI analysis needs retry"
      }`,
      link: analysis === "failed" ? "/analyzer" : `/feedback/${feedback.id}`,
      severity: analysis === "failed" ? "warning" : "info",
    });

    return { reference, acknowledged: true, acknowledged_at: acknowledgedAt };
    return { reference, analysis, analysisError };
  });

export const trackFeedback = createServerFn({ method: "POST" })
  .validator(z.object({ reference: z.string().min(4).max(40).regex(/^[A-Za-z0-9-]+$/) }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const rows = await sr.entities.Feedback.filter({ reference: data.reference.toUpperCase() });
    const feedback = rows[0];
    if (!feedback) return { found: false };

    const [issues, tickets] = await Promise.all([
      sr.entities.ExtractedIssue.filter({ feedback_id: feedback.id }),
      sr.entities.ActionTicket.filter({ feedback_id: feedback.id }),
    ]);

    return {
      found: true,
      reference: feedback.reference,
      submitted_at: feedback.submitted_at || feedback.created_date,
      status: feedback.status,
      sentiment: feedback.sentiment,
      severity: feedback.severity,
      summary: feedback.summary,
      issues: issues.map((issue) => ({
        category: issue.category,
        severity: issue.severity,
        sentiment: issue.sentiment,
        status: issue.status,
      })),
      tickets: tickets.map((ticket) => ({
        ticket_number: ticket.ticket_number,
        status: ticket.status,
        due_date: ticket.due_date,
        resolution_date: ticket.resolution_date,
        verification_status: ticket.verification_status,
      })),
    };
  });