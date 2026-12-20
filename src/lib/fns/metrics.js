import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireOrg } from "@/lib/workspace-core";
import { canAccessLocation } from "@/lib/access-scope";

const OPEN_STATUSES = ["Open", "Assigned", "In Progress", "Reopened", "Escalated", "On Hold"];
const RESOLVED_STATUSES = ["Resolved", "Verified", "Closed"];

const METRICS = {
  total: {
    title: "Total feedback",
    description: "Every submission received in the selected window, with its analysis status.",
  },
  actionable: {
    title: "Actionable issues",
    description: "Feedback the analysis engine flagged as needing a decision or a fix.",
  },
  "open-tickets": {
    title: "Open action tickets",
    description: "Tickets still waiting in the resolution queue, highest priority first.",
  },
  critical: {
    title: "Critical feedback",
    description: "Submissions scored Critical — safety incidents and severe complaints.",
  },
  positive: { title: "Positive feedback", description: "Submissions classified as positive." },
  negative: { title: "Negative feedback", description: "Submissions classified as negative." },
  neutral: {
    title: "Neutral and mixed feedback",
    description: "Submissions with no strong sentiment, or a mix of praise and criticism.",
  },
  emerging: {
    title: "Emerging issues",
    description: "Category and location spikes that are still open or under investigation.",
  },
  resolved: {
    title: "Resolved tickets",
    description: "Tickets marked Resolved, Verified or Closed, across the whole workspace.",
  },
  "resolution-rate": {
    title: "Resolution rate",
    description: "Share of all action tickets that reached a resolved state.",
  },
  "avg-resolution": {
    title: "Average resolution time",
    description: "Days from ticket creation to resolution, averaged over resolved tickets.",
  },
  satisfaction: {
    title: "Customer satisfaction rate",
    description: "Average star rating across every submission that carried a rating.",
  },
};

const listOf = (result) => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.items)) return result.items;
  return [];
};

const round = (value, places = 1) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

export const getMetricDetail = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      metric: z.string().min(1).max(40),
      filters: z
        .object({
          days: z.number().min(1).max(365).optional(),
          location_id: z.string().optional(),
          department_id: z.string().optional(),
        })
        .optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const meta = METRICS[data.metric];
    if (!meta) throw Object.assign(new Error("That KPI does not exist."), { status: 404 });

    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const filters = data.filters || {};
    const days = Number(filters.days) || 30;
    const since = Date.now() - days * 86400000;
    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};

    const [feedbackRaw, ticketsRaw, alertsRaw, locationsRaw, departmentsRaw] = await Promise.all([
      sr.entities.Feedback.filter({ organization_id: org.id, ...locationFilter }, { sort: "-submitted_at", limit: 500 }),
      sr.entities.ActionTicket.filter({ organization_id: org.id, ...locationFilter }, { sort: "-created_at", limit: 500 }),
      sr.entities.EmergingAlert.filter({ organization_id: org.id, ...locationFilter }, { sort: "-detected_at", limit: 100 }),
      sr.entities.Location.filter(
        scopedLocationIds
          ? { organization_id: org.id, id: { $in: scopedLocationIds } }
          : { organization_id: org.id },
        { limit: 500 }
      ),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 500 }),
    ]);

    const scopedManager = Boolean(scopedLocationIds);
    const accessibleLocation = (row) =>
      !scopedManager || canAccessLocation(membership, row.location_id);
    const locations = listOf(locationsRaw).filter((row) =>
      !scopedManager || canAccessLocation(membership, row.id)
    );
    const locMap = Object.fromEntries(locations.map((row) => [row.id, row.name]));
    const deptMap = Object.fromEntries(listOf(departmentsRaw).map((row) => [row.id, row.name]));
    const alerts = listOf(alertsRaw).filter((row) => accessibleLocation(row));

    const canSee = (feedback) => {
      if (!accessibleLocation(feedback)) return false;
      if (feedback.visibility !== "restricted") return true;
      if (["org_admin", "super_admin"].includes(membership.role)) return true;
      if (membership.role === "manager") return canAccessLocation(membership, feedback.location_id);
      if (membership.role === "department_owner") {
        return (membership.department_ids || []).includes(feedback.department_id);
      }
      return false;
    };

    const feedback = listOf(feedbackRaw)
      .filter(canSee)
      .filter((row) => {
        const at = new Date(row.submitted_at || row.created_date).getTime();
        return Number.isFinite(at) ? at >= since : true;
      })
      .filter((row) => !filters.location_id || row.location_id === filters.location_id)
      .filter((row) => !filters.department_id || row.department_id === filters.department_id);

    const tickets = listOf(ticketsRaw)
      .filter(accessibleLocation)
      .filter((row) => !filters.location_id || row.location_id === filters.location_id)
      .filter((row) => !filters.department_id || row.department_id === filters.department_id);

    const feedbackItem = (row) => ({
      id: row.id,
      kind: "feedback",
      href: `/feedback/${row.id}`,
      title: row.reference || "Feedback",
      subtitle: row.text || "",
      date: row.submitted_at || row.created_date,
      sentiment: row.sentiment,
      severity: row.severity,
      status: row.status,
      meta: [row.category, locMap[row.location_id], deptMap[row.department_id]].filter(Boolean).join(" · "),
    });

    const ticketItem = (row, extra) => ({
      id: row.id,
      kind: "ticket",
      href: `/tickets/${row.id}`,
      title: row.ticket_number || row.title,
      subtitle: row.title || "",
      date: row.created_at || row.created_date,
      severity: row.severity,
      status: row.status,
      extra,
      meta: [
        row.department_name || deptMap[row.department_id],
        locMap[row.location_id],
        row.owner_name || row.owner_email,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    const alertItem = (row) => ({
      id: row.id,
      kind: "alert",
      href: "/emerging",
      title: row.category || "Emerging issue",
      subtitle: row.recommended_action || row.note || "",
      date: row.detected_at || row.created_date,
      severity: row.severity,
      status: row.status,
      extra: row.current_count ? `${row.current_count} reports` : "",
      meta: [row.location_name || locMap[row.location_id], row.department_name || deptMap[row.department_id]]
        .filter(Boolean)
        .join(" · "),
    });

    let stats = [];
    let items = [];

    switch (data.metric) {
      case "total": {
        const analyzed = feedback.filter((row) => row.status === "analyzed").length;
        const pending = feedback.filter((row) => ["pending", "failed"].includes(row.status)).length;
        const rated = feedback.filter((row) => Number(row.rating) > 0);
        const avgRating = rated.length
          ? round(rated.reduce((sum, row) => sum + Number(row.rating), 0) / rated.length, 1)
          : "—";
        stats = [
          { label: "Submissions", value: feedback.length, hint: `Last ${days} days` },
          {
            label: "Analysed",
            value: analyzed,
            hint: `${feedback.length ? Math.round((analyzed / feedback.length) * 100) : 0}% of the window`,
          },
          { label: "Awaiting analysis", value: pending, hint: "Queued in the AI Analyzer" },
          { label: "Average rating", value: avgRating, hint: `${rated.length} rated submissions` },
        ];
        items = feedback.slice(0, 80).map(feedbackItem);
        break;
      }
      case "actionable": {
        const rows = feedback.filter((row) => row.actionable);
        const ticketed = rows.filter((row) => row.status === "analyzed" && row.issue_count);
        stats = [
          { label: "Actionable feedback", value: rows.length },
          { label: "Critical among them", value: rows.filter((row) => row.severity === "Critical").length },
          { label: "Awaiting review", value: rows.filter((row) => row.human_review_required).length },
          { label: "Already analysed", value: ticketed.length, hint: "Issues extracted" },
        ];
        items = rows.slice(0, 80).map(feedbackItem);
        break;
      }
      case "open-tickets": {
        const rows = tickets
          .filter((row) => OPEN_STATUSES.includes(row.status))
          .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0));
        const now = Date.now();
        const overdue = rows.filter((row) => row.due_date && new Date(row.due_date).getTime() < now);
        stats = [
          { label: "Open tickets", value: rows.length },
          { label: "Escalated", value: rows.filter((row) => row.status === "Escalated").length },
          { label: "Overdue", value: overdue.length, hint: "Past their due date" },
          { label: "Unassigned", value: rows.filter((row) => !row.owner_email).length },
        ];
        items = rows.slice(0, 80).map((row) => ticketItem(row));
        break;
      }
      case "critical": {
        const rows = feedback.filter((row) => row.severity === "Critical");
        stats = [
          { label: "Critical submissions", value: rows.length },
          { label: "Open tickets", value: tickets.filter((row) => row.severity === "Critical" && OPEN_STATUSES.includes(row.status)).length },
          { label: "Resolved", value: tickets.filter((row) => row.severity === "Critical" && RESOLVED_STATUSES.includes(row.status)).length },
          { label: "Restricted", value: rows.filter((row) => row.visibility === "restricted").length, hint: "Visible to authorised roles only" },
        ];
        items = rows.slice(0, 80).map(feedbackItem);
        break;
      }
      case "positive":
      case "negative":
      case "neutral": {
        const wanted = data.metric === "neutral" ? ["Neutral", "Mixed"] : [data.metric === "positive" ? "Positive" : "Negative"];
        const rows = feedback.filter((row) => wanted.includes(row.sentiment));
        stats = [
          { label: "Matching submissions", value: rows.length },
          { label: "Share of window", value: `${feedback.length ? Math.round((rows.length / feedback.length) * 100) : 0}%` },
          { label: "Critical among them", value: rows.filter((row) => row.severity === "Critical").length },
          { label: "Actionable", value: rows.filter((row) => row.actionable).length },
        ];
        items = rows.slice(0, 80).map(feedbackItem);
        break;
      }
      case "emerging": {
        const rows = alerts.filter((row) => ["Open", "Investigating"].includes(row.status));
        stats = [
          { label: "Open alerts", value: rows.filter((row) => row.status === "Open").length },
          { label: "Investigating", value: rows.filter((row) => row.status === "Investigating").length },
          { label: "Critical", value: rows.filter((row) => row.severity === "Critical").length },
          { label: "Resolved alerts", value: alerts.filter((row) => row.status === "Resolved").length },
        ];
        items = rows.slice(0, 80).map(alertItem);
        break;
      }
      case "resolved": {
        const rows = tickets.filter((row) => RESOLVED_STATUSES.includes(row.status));
        stats = [
          { label: "Resolved tickets", value: rows.length },
          { label: "Verified", value: rows.filter((row) => row.status === "Verified").length },
          { label: "Closed", value: rows.filter((row) => row.status === "Closed").length },
          {
            label: "Share of all tickets",
            value: `${tickets.length ? Math.round((rows.length / tickets.length) * 100) : 0}%`,
          },
        ];
        items = rows.slice(0, 80).map((row) => ticketItem(row));
        break;
      }
      case "resolution-rate": {
        const resolved = tickets.filter((row) => RESOLVED_STATUSES.includes(row.status));
        const now = Date.now();
        const overdue = tickets.filter(
          (row) => OPEN_STATUSES.includes(row.status) && row.due_date && new Date(row.due_date).getTime() < now
        );
        stats = [
          {
            label: "Resolution rate",
            value: `${tickets.length ? Math.round((resolved.length / tickets.length) * 100) : 0}%`,
            hint: "Resolved ÷ all tickets",
          },
          { label: "Resolved", value: resolved.length },
          { label: "Still open", value: tickets.filter((row) => OPEN_STATUSES.includes(row.status)).length },
          { label: "Overdue", value: overdue.length },
        ];
        items = tickets.slice(0, 80).map((row) => ticketItem(row));
        break;
      }
      case "avg-resolution": {
        const measured = tickets
          .filter((row) => row.resolution_date && (row.created_at || row.created_date))
          .map((row) => ({
            ...row,
            duration: (new Date(row.resolution_date) - new Date(row.created_at || row.created_date)) / 86400000,
          }))
          .filter((row) => Number.isFinite(row.duration) && row.duration >= 0)
          .sort((a, b) => b.duration - a.duration);
        const average = measured.length
          ? round(measured.reduce((sum, row) => sum + row.duration, 0) / measured.length, 1)
          : 0;
        stats = [
          { label: "Average resolution", value: `${average}d`, hint: `${measured.length} resolved tickets` },
          { label: "Fastest", value: measured.length ? `${round(measured[measured.length - 1].duration, 1)}d` : "—" },
          { label: "Slowest", value: measured.length ? `${round(measured[0].duration, 1)}d` : "—" },
          {
            label: "Resolved within 48h",
            value: measured.filter((row) => row.duration <= 2).length,
          },
        ];
        items = measured
          .slice(0, 80)
          .map((row) => ticketItem(row, `${round(row.duration, 1)}d to resolve`));
        break;
      }
      case "satisfaction": {
        const rated = feedback.filter((row) => Number(row.rating) > 0);
        const average = rated.length
          ? round(rated.reduce((sum, row) => sum + Number(row.rating), 0) / rated.length, 1)
          : 0;
        const promoters = rated.filter((row) => Number(row.rating) >= 4).length;
        const detractors = rated.filter((row) => Number(row.rating) <= 2).length;
        stats = [
          { label: "Average rating", value: rated.length ? `${average}/5` : "—" },
          { label: "Rated submissions", value: rated.length },
          { label: "4 and 5 star", value: rated.length ? `${Math.round((promoters / rated.length) * 100)}%` : "—" },
          { label: "1 and 2 star", value: rated.length ? `${Math.round((detractors / rated.length) * 100)}%` : "—" },
        ];
        items = rated
          .slice()
          .sort((a, b) => Number(b.rating) - Number(a.rating))
          .slice(0, 80)
          .map((row) => ({ ...feedbackItem(row), extra: `${row.rating}/5` }));
        break;
      }
      default:
        break;
    }

    return { metric: data.metric, title: meta.title, description: meta.description, days, stats, items, count: items.length };
  });