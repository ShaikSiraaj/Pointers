import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { computeDashboard, loadUserContext, requireOrg } from "@/lib/workspace-core";
import { canAccessLocation, isOrganizationWideManager } from "@/lib/access-scope";
import { canAccessTicket, filterTicketsByAccess } from "@/lib/ticket-access.server";
import { fetchAllPages } from "@/lib/fetch-all-pages";

export const listOf = (result) => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.items)) return result.items;
  return [];
};

const filters = z
  .object({
    days: z.number().min(1).max(365).optional(),
    location_id: z.string().optional(),
    department_id: z.string().optional(),
    category: z.string().optional(),
    sentiment: z.string().optional(),
    severity: z.string().optional(),
    source: z.string().optional(),
    language: z.string().optional(),
    status: z.string().optional(),
  })
  .optional();

function nameMaps(locations, departments) {
  return {
    loc: Object.fromEntries((locations || []).map((l) => [l.id, l.name])),
    dept: Object.fromEntries((departments || []).map((d) => [d.id, d.name])),
  };
}

function canSeeRestricted(role, membership, feedback, assignments = []) {
  if (["org_admin", "super_admin"].includes(role)) return true;
  if (role === "manager") return canAccessLocation(membership, feedback.location_id);
  if (role === "department_owner") {
    return canAccessTicket(membership, feedback, assignments);
  }
  return false;
}

function canAccessFeedback(role, membership, feedback, assignments = []) {
  if (["org_admin", "super_admin"].includes(role)) return true;
  if (role === "manager") return canAccessLocation(membership, feedback.location_id);
  if (role === "department_owner") return canAccessTicket(membership, feedback, assignments);
  if (role === "submitter") return true;
  return false;
}

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { membership, org, userRecord, memberships } = await loadUserContext(db, context.user);

    const profile = {
      id: context.user.id,
      email: context.user.email,
      full_name: userRecord?.full_name || context.user.full_name || context.user.email,
      job_title: membership?.job_title || userRecord?.job_title || "",
      role: membership?.role || "submitter",
    };

    if (!membership || !org) {
      return {
        needsOnboarding: true,
        profile,
        org: null,
        membership: null,
        organizations: [],
        notifications: [],
        unreadCount: 0,
      };
    }

    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};
    const canManageLocations = ["org_admin", "manager", "super_admin"].includes(membership.role);
    const [locationsRaw, departmentsRaw, categoriesRaw, sourcesRaw, unreadRaw, assignmentsRaw, pointsRaw, membersRaw, eventsRaw] = await Promise.all([
      sr.entities.Location.filter(
        scopedLocationIds
          ? { organization_id: org.id, id: { $in: scopedLocationIds } }
          : { organization_id: org.id },
        { sort: "name", limit: 500 }
      ),
      sr.entities.Department.filter({ organization_id: org.id }, { sort: "name", limit: 500 }),
      sr.entities.IssueCategory.filter({ organization_id: org.id }, { sort: "sort_order", limit: 200 }),
      sr.entities.FeedbackSource.filter({ organization_id: org.id }, { sort: "name", limit: 50 }),
      sr.entities.Notification.filter({ organization_id: org.id, user_email: profile.email, read: false }),
      canManageLocations
        ? sr.entities.LocationDepartmentAssignment.filter({ organization_id: org.id, ...locationFilter }, { limit: 1000 })
        : Promise.resolve([]),
      canManageLocations
        ? sr.entities.FeedbackPoint.filter({ organization_id: org.id, ...locationFilter }, { limit: 1000 })
        : Promise.resolve([]),
      canManageLocations
        ? sr.entities.Membership.filter({ organization_id: org.id, status: "active" }, { limit: 1000 })
        : Promise.resolve([]),
      canManageLocations
        ? sr.entities.OperationalEvent.filter({ organization_id: org.id, ...locationFilter }, { sort: "-event_at", limit: 1000 })
        : Promise.resolve([]),
    ]);

    const locationScope = membership.role === "manager" && membership.location_ids?.length
      ? new Set(membership.location_ids)
      : null;
    const locations = listOf(locationsRaw).filter((location) =>
      !locationScope || locationScope.has(location.id)
    );
    const assignments = listOf(assignmentsRaw).filter((assignment) =>
      !locationScope || locationScope.has(assignment.location_id)
    );
    const departments = listOf(departmentsRaw);
    const categories = listOf(categoriesRaw);
    const sources = listOf(sourcesRaw);
    const unread = listOf(unreadRaw);

    const orgRows = await Promise.all(
      memberships.map(async (m) => {
        const o = await sr.entities.Organization.get(m.organization_id).catch(() => null);
        return o ? { id: o.id, name: o.name, domain: o.domain, role: m.role, is_demo: o.is_demo } : null;
      })
    );

    return {
      needsOnboarding: false,
      profile,
      membership,
      org: {
        id: org.id,
        name: org.name,
        domain: org.domain,
        type: org.type,
        city: org.city,
        address: org.address,
        contact_email: org.contact_email,
        is_demo: Boolean(org.is_demo),
        sla_hours: org.sla_hours || 48,
        retention_days: org.retention_days || 730,
        priority_weights: org.priority_weights,
        priority_thresholds: org.priority_thresholds,
        emerging_multiplier: org.emerging_multiplier || 1.8,
        ai_provider: org.ai_provider || "builtin",
        external_api_url: org.external_api_url || "",
        has_default_member_password: ["org_admin", "super_admin"].includes(membership.role) &&
          Boolean(org.default_member_password_encrypted),
        locations,
        departments,
        categories,
        sources,
        assignments,
        feedback_points: listOf(pointsRaw).filter((point) =>
          !locationScope || locationScope.has(point.location_id)
        ),
        operational_events: listOf(eventsRaw).filter((event) =>
          !locationScope || locationScope.has(event.location_id)
        ),
        members: listOf(membersRaw)
          .filter((member) =>
            !locationScope || (member.location_ids || []).some((id) => locationScope.has(id))
          )
          .map(({ id, user_email, full_name, role, department_ids }) => ({
          id,
          user_email,
          full_name,
          role,
          department_ids: department_ids || [],
        })),
      },
      organizations: orgRows.filter(Boolean),
      notifications: unread.slice(0, 8),
      unreadCount: unread.length,
    };
  });

export const getDashboard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ filters }).optional())
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const filtersIn = data?.filters || {};

    const metricStartDate = new Date();
    metricStartDate.setUTCHours(0, 0, 0, 0);
    metricStartDate.setUTCDate(metricStartDate.getUTCDate() - (Number(filtersIn.days) || 30) + 1);
    const metricStart = metricStartDate.toISOString().slice(0, 10);
    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};
    const [feedbackRaw, ticketsRaw, alertsRaw, locationsRaw, departmentsRaw, assignmentsRaw, metricsRaw] = await Promise.all([
      fetchAllPages(({ skip, limit }) => sr.entities.Feedback.filter(
        { organization_id: org.id, ...locationFilter },
        { sort: "-submitted_at", skip, limit }
      )),
      fetchAllPages(({ skip, limit }) => sr.entities.ActionTicket.filter(
        { organization_id: org.id, ...locationFilter },
        { sort: "-created_at", skip, limit }
      )),
      fetchAllPages(({ skip, limit }) => sr.entities.EmergingAlert.filter(
        { organization_id: org.id, ...locationFilter },
        { sort: "-detected_at", skip, limit }
      )),
      sr.entities.Location.filter(
        scopedLocationIds
          ? { organization_id: org.id, id: { $in: scopedLocationIds } }
          : { organization_id: org.id },
        { limit: 500 }
      ),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 500 }),
      sr.entities.LocationDepartmentAssignment.filter({ organization_id: org.id, active: true, ...locationFilter }, { limit: 1000 }),
      sr.entities.LocationDailyMetric.filter({
        organization_id: org.id,
        metric_date: { $gte: metricStart, $lte: new Date().toISOString().slice(0, 10) },
        ...locationFilter,
      }, { limit: 50000 }),
    ]);

    const feedback = listOf(feedbackRaw);
    const tickets = listOf(ticketsRaw);
    const alerts = listOf(alertsRaw).filter((alert) =>
      membership.role !== "manager" || canAccessLocation(membership, alert.location_id)
    );
    const locations = listOf(locationsRaw);
    const departments = listOf(departmentsRaw);

    const assignments = listOf(assignmentsRaw);
    const visible = feedback.filter(
      (f) =>
        canAccessFeedback(membership.role, membership, f, assignments) &&
        (membership.role !== "submitter" || f.submitter_user_id === context.user.id)
    );
    const visibleTickets = filterTicketsByAccess(tickets, membership, assignments);
    const dailyMetrics = listOf(metricsRaw).filter((metric) => {
      if (["org_admin", "super_admin"].includes(membership.role)) return true;
      if (membership.role === "manager") return canAccessLocation(membership, metric.location_id);
      return (membership.location_ids || []).includes(metric.location_id) ||
        assignments.some((assignment) =>
          assignment.location_id === metric.location_id &&
          (assignment.primary_membership_id === membership.id || assignment.backup_membership_id === membership.id)
        );
    });

    return computeDashboard({
      feedback: visible,
      tickets: visibleTickets,
      alerts: alerts.filter((alert) =>
        membership.role !== "manager" || canAccessLocation(membership, alert.location_id)
      ),
      org: {
        locations: locations.filter((location) =>
          membership.role !== "manager" || canAccessLocation(membership, location.id)
        ),
        departments,
      },
      locationDailyMetrics: dailyMetrics,
      filters: filtersIn,
    });
  });

export const getAnalysisStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org, membership } = await requireOrg(db, context.user);
    const locationFilter = membership.role === "manager" && membership.location_ids?.length
      ? { location_id: { $in: membership.location_ids } }
      : {};
    const [rows, pendingCount] = await Promise.all([
      db.asServiceRole.entities.Feedback.filter(
        { organization_id: org.id, status: { $in: ["pending", "failed", "analyzed"] } },
        { sort: "-updated_date", limit: 1 }
      ),
      ["org_admin", "manager"].includes(membership.role)
        ? db.asServiceRole.entities.Feedback.count({
            organization_id: org.id,
            status: "pending",
            ...locationFilter,
          })
        : Promise.resolve(0),
    ]);
    return { lastFeedbackUpdate: rows[0]?.updated_date || "", pendingCount };
  });

export const listFeedback = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      filters,
      q: z.string().max(120).optional(),
      page: z.number().min(1).max(100).optional(),
      limit: z.number().min(5).max(100).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const f = data.filters || {};
    const limit = data.limit || 25;
    const page = data.page || 1;
    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};

    const feedbackFilter = {
      organization_id: org.id,
      ...locationFilter,
      ...(f.status ? { status: f.status } : {}),
    };
    const [rowsRaw, locationsRaw, departmentsRaw, issuesRaw, ticketsRaw, assignmentsRaw] = await Promise.all([
      sr.entities.Feedback.filter(feedbackFilter, {
        sort: "-submitted_at",
        limit: f.status ? 5000 : 300,
      }),
      sr.entities.Location.filter(
        scopedLocationIds
          ? { organization_id: org.id, id: { $in: scopedLocationIds } }
          : { organization_id: org.id },
        { limit: 500 }
      ),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 500 }),
      sr.entities.ExtractedIssue.filter({ organization_id: org.id, ...locationFilter }, { limit: 500 }),
      sr.entities.ActionTicket.filter({ organization_id: org.id, ...locationFilter }, { limit: 300 }),
      sr.entities.LocationDepartmentAssignment.filter({ organization_id: org.id, active: true, ...locationFilter }, { limit: 1000 }),
    ]);

    const rows = listOf(rowsRaw);
    const locations = listOf(locationsRaw);
    const departments = listOf(departmentsRaw);
    const issues = listOf(issuesRaw);
    const tickets = listOf(ticketsRaw);
    const assignments = listOf(assignmentsRaw);

    const maps = nameMaps(locations, departments);
    const issueByFeedback = issues.reduce((acc, issue) => {
      acc[issue.feedback_id] = (acc[issue.feedback_id] || 0) + 1;
      return acc;
    }, {});
    const ticketByFeedback = Object.fromEntries(tickets.map((t) => [t.feedback_id, t.id]));

    let items = rows.filter((row) => canAccessFeedback(membership.role, membership, row, assignments));
    if (membership.role === "submitter") {
      items = items.filter(
        (row) => row.submitter_user_id === context.user.id || row.created_by_id === context.user.id
      );
    }
    if (f.location_id) items = items.filter((row) => row.location_id === f.location_id);
    if (f.department_id) items = items.filter((row) => row.department_id === f.department_id);
    if (f.category) items = items.filter((row) => row.category === f.category);
    if (f.sentiment) items = items.filter((row) => row.sentiment === f.sentiment);
    if (f.severity) items = items.filter((row) => row.severity === f.severity);
    if (f.source) items = items.filter((row) => row.source === f.source);
    if (f.language) items = items.filter((row) => (row.detected_language || row.language) === f.language);
    if (f.status) items = items.filter((row) => row.status === f.status);
    if (f.days) {
      const since = Date.now() - f.days * 86400000;
      items = items.filter((row) => new Date(row.submitted_at || row.created_date).getTime() >= since);
    }
    if (data.q) {
      const q = data.q.toLowerCase();
      items = items.filter(
        (row) =>
          (row.text || "").toLowerCase().includes(q) ||
          (row.reference || "").toLowerCase().includes(q) ||
          (row.category || "").toLowerCase().includes(q)
      );
    }

    const total = items.length;
    const start = (page - 1) * limit;
    const shaped = items.slice(start, start + limit).map((row) => ({
      id: row.id,
      reference: row.reference,
      text: row.text,
      summary: row.summary,
      rating: row.rating,
      source: row.source,
      language: row.detected_language || row.language,
      sentiment: row.sentiment,
      severity: row.severity,
      priority_score: row.priority_score,
      category: row.category,
      status: row.status,
      visibility: row.visibility,
      is_anonymous: row.is_anonymous,
      human_review_required: row.human_review_required,
      submitted_at: row.submitted_at || row.created_date,
      location: maps.loc[row.location_id] || "—",
      location_id: row.location_id,
      department: maps.dept[row.department_id] || "Unassigned",
      department_id: row.department_id,
      issue_count: issueByFeedback[row.id] || row.issue_count || 0,
      ticket_id: ticketByFeedback[row.id] || "",
      submitter: row.is_anonymous ? "Anonymous" : row.submitter_name || row.created_by_name || "—",
    }));

    return { items: shaped, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
  });

export const getFeedbackDetail = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const feedback = await sr.entities.Feedback.get(data.id).catch(() => null);
    if (!feedback || feedback.organization_id !== org.id) {
      throw Object.assign(new Error("Feedback not found"), { status: 404 });
    }
    const feedbackAssignments = await sr.entities.LocationDepartmentAssignment.filter({
      organization_id: org.id,
      department_id: feedback.department_id,
      active: true,
    }, { limit: 1000 });
    if (
      !canAccessFeedback(membership.role, membership, feedback, listOf(feedbackAssignments)) ||
      (membership.role === "submitter" && feedback.submitter_user_id !== context.user.id)
    ) {
      throw Object.assign(new Error("This feedback is restricted to authorised personnel."), { status: 403 });
    }

    const [issuesRaw, ticketsRaw, locationsRaw, departmentsRaw, relatedRaw] = await Promise.all([
      sr.entities.ExtractedIssue.filter({ feedback_id: feedback.id }),
      sr.entities.ActionTicket.filter({ feedback_id: feedback.id }),
      sr.entities.Location.filter({ organization_id: org.id }, { limit: 100 }),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 100 }),
      sr.entities.Feedback.filter(
        { organization_id: org.id, category: feedback.category, location_id: feedback.location_id },
        { sort: "-submitted_at", limit: 6 }
      ),
    ]);

    const issues = listOf(issuesRaw);
    const tickets = listOf(ticketsRaw);
    const locations = listOf(locationsRaw);
    const departments = listOf(departmentsRaw);
    const related = listOf(relatedRaw);
    const maps = nameMaps(locations, departments);

    return {
      feedback: {
        ...feedback,
        location: maps.loc[feedback.location_id] || "—",
        department: maps.dept[feedback.department_id] || "Unassigned",
        submitter: feedback.is_anonymous ? "Anonymous" : feedback.submitter_name || feedback.created_by_name || "—",
        contact:
          feedback.is_anonymous || !canSeeRestricted(membership.role, membership, feedback, listOf(feedbackAssignments))
            ? ""
            : [feedback.submitter_email, feedback.submitter_phone].filter(Boolean).join(" · "),
      },
      issues: issues.map((issue) => ({
        ...issue,
        department: issue.department_name || maps.dept[issue.department_id] || "Unassigned",
      })),
      tickets,
      related: related
        .filter((row) => row.id !== feedback.id && canAccessFeedback(membership.role, membership, row, listOf(feedbackAssignments)))
        .map((row) => ({
          id: row.id,
          reference: row.reference,
          text: row.text,
          submitted_at: row.submitted_at || row.created_date,
          severity: row.severity,
        })),
    };
  });

export const listIssues = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ filters, q: z.string().max(120).optional() }).optional())
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const f = data?.filters || {};
    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};

    const [issuesRaw, feedbackRaw, departmentsRaw, locationsRaw, assignmentsRaw] = await Promise.all([
      sr.entities.ExtractedIssue.filter({ organization_id: org.id, ...locationFilter }, { sort: "-submitted_at", limit: 400 }),
      sr.entities.Feedback.filter({ organization_id: org.id, ...locationFilter }, { limit: 400 }),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 500 }),
      sr.entities.Location.filter(
        scopedLocationIds
          ? { organization_id: org.id, id: { $in: scopedLocationIds } }
          : { organization_id: org.id },
        { limit: 500 }
      ),
      sr.entities.LocationDepartmentAssignment.filter({ organization_id: org.id, active: true, ...locationFilter }, { limit: 1000 }),
    ]);

    const issues = listOf(issuesRaw);
    const feedback = listOf(feedbackRaw);
    const departments = listOf(departmentsRaw);
    const locations = listOf(locationsRaw);
    const assignments = listOf(assignmentsRaw);

    const fbMap = Object.fromEntries(feedback.map((row) => [row.id, row]));
    const maps = nameMaps(locations, departments);
    let items = issues.filter((issue) => {
      const fb = fbMap[issue.feedback_id];
      if (!fb || !canAccessFeedback(membership.role, membership, fb, assignments)) return false;
      return membership.role !== "submitter" || fb.submitter_user_id === context.user.id;
    });
    if (f.severity) items = items.filter((issue) => issue.severity === f.severity);
    if (f.category) items = items.filter((issue) => issue.category === f.category);
    if (f.status) items = items.filter((issue) => issue.status === f.status);
    if (f.department_id) items = items.filter((issue) => issue.department_id === f.department_id);
    if (f.location_id) items = items.filter((issue) => issue.location_id === f.location_id);
    if (f.sentiment) items = items.filter((issue) => issue.sentiment === f.sentiment);
    if (data?.q) {
      const q = data.q.toLowerCase();
      items = items.filter(
        (issue) =>
          (issue.category || "").toLowerCase().includes(q) ||
          (issue.evidence || "").toLowerCase().includes(q)
      );
    }

    return items.map((issue) => ({
      ...issue,
      department: issue.department_name || maps.dept[issue.department_id] || "Unassigned",
      location: maps.loc[issue.location_id] || "—",
      reference: fbMap[issue.feedback_id]?.reference || "",
      feedback_text: fbMap[issue.feedback_id]?.text || "",
      feedback_status: fbMap[issue.feedback_id]?.status || "",
    }));
  });

export const listTickets = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ filters, q: z.string().max(120).optional() }).optional())
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const f = data?.filters || {};
    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};

    const [ticketsRaw, departmentsRaw, locationsRaw, assignmentsRaw] = await Promise.all([
      sr.entities.ActionTicket.filter({ organization_id: org.id, ...locationFilter }, { sort: "-created_at", limit: 400 }),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 500 }),
      sr.entities.Location.filter(
        scopedLocationIds
          ? { organization_id: org.id, id: { $in: scopedLocationIds } }
          : { organization_id: org.id },
        { limit: 500 }
      ),
      sr.entities.LocationDepartmentAssignment.filter({ organization_id: org.id, active: true, ...locationFilter }, { limit: 1000 }),
    ]);

    const tickets = listOf(ticketsRaw);
    const maps = nameMaps(listOf(locationsRaw), listOf(departmentsRaw));

    let items = filterTicketsByAccess(tickets, membership, listOf(assignmentsRaw));
    if (f.status) items = items.filter((t) => t.status === f.status);
    if (f.severity) items = items.filter((t) => t.severity === f.severity);
    if (f.department_id) items = items.filter((t) => t.department_id === f.department_id);
    if (f.location_id) items = items.filter((t) => t.location_id === f.location_id);
    if (data?.q) {
      const q = data.q.toLowerCase();
      items = items.filter(
        (t) =>
          (t.title || "").toLowerCase().includes(q) ||
          (t.ticket_number || "").toLowerCase().includes(q) ||
          (t.feedback_reference || "").toLowerCase().includes(q)
      );
    }

    const now = Date.now();
    return items.map((ticket) => ({
      ...ticket,
      department: ticket.department_name || maps.dept[ticket.department_id] || "Unassigned",
      location: maps.loc[ticket.location_id] || "—",
      overdue:
        !["Resolved", "Verified", "Closed"].includes(ticket.status) &&
        ticket.due_date &&
        new Date(ticket.due_date).getTime() < now,
    }));
  });

export const getTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const ticket = await sr.entities.ActionTicket.get(data.id).catch(() => null);
    if (!ticket || ticket.organization_id !== org.id) {
      throw Object.assign(new Error("Ticket not found"), { status: 404 });
    }
    const assignments = await sr.entities.LocationDepartmentAssignment.filter(
      { organization_id: org.id, department_id: ticket.department_id, active: true },
      { limit: 1000 }
    );
    if (!canAccessTicket(membership, ticket, listOf(assignments))) {
      throw Object.assign(new Error("This ticket is outside your assigned branch or department."), { status: 403 });
    }
    const [commentsRaw, departmentsRaw, feedback, issuesRaw] = await Promise.all([
      sr.entities.TicketComment.filter({ ticket_id: ticket.id }, { sort: "created_date", limit: 100 }),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 100 }),
      ticket.feedback_id ? sr.entities.Feedback.get(ticket.feedback_id).catch(() => null) : null,
      sr.entities.ExtractedIssue.filter({ ticket_id: ticket.id }),
    ]);
    const feedbackAssignments = await sr.entities.LocationDepartmentAssignment.filter({
      organization_id: org.id,
      department_id: ticket.department_id,
      active: true,
    }, { limit: 1000 });
    const proofRecords = Array.isArray(ticket.repeat_complaint_refs)
      ? ticket.repeat_complaint_refs
      : [];
    const proofIds = [...new Set(proofRecords
      .map((proof) => typeof proof === "string" ? proof : proof?.id)
      .filter(Boolean))];
    let proofFeedback = [];
    if (proofIds.length) {
      proofFeedback = listOf(await sr.entities.Feedback.filter({
        organization_id: org.id,
        id: { $in: proofIds },
      }, { limit: proofIds.length }));
    }
    const proofMap = new Map(proofFeedback.map((row) => [row.id, row]));
    const proof = proofRecords.map((record) => {
      if (typeof record === "string") {
        const row = proofMap.get(record);
        return row ? {
          id: row.id,
          reference: row.reference || row.id,
          text: row.text || "",
          submitted_at: row.submitted_at || row.created_date || null,
          visibility: row.visibility || "standard",
          department_id: row.department_id || "",
          location_id: row.location_id || "",
        } : null;
      }
      const row = proofMap.get(record.id);
      return row ? {
        id: row.id,
        reference: row.reference || record.reference || row.id,
        text: row.text || record.text || "",
        submitted_at: row.submitted_at || record.submitted_at || row.created_date || null,
        visibility: row.visibility || record.visibility || "standard",
        department_id: row.department_id || "",
        location_id: row.location_id || "",
      } : record;
    }).filter(Boolean).filter((record) =>
      (membership.role !== "manager" || canAccessLocation(membership, record.location_id)) &&
      (record.visibility !== "restricted" ||
        canSeeRestricted(membership.role, membership, record, listOf(feedbackAssignments)))
    ).slice(0, 100);
    const restricted =
      (membership.role === "manager" && !canAccessLocation(membership, feedback?.location_id)) ||
      (feedback?.visibility === "restricted" &&
        !canSeeRestricted(membership.role, membership, feedback, listOf(feedbackAssignments)));
    return {
      ticket,
      comments: listOf(commentsRaw),
      departments: listOf(departmentsRaw),
      feedback: restricted
        ? null
        : feedback
        ? {
            id: feedback.id,
            reference: feedback.reference,
            text: feedback.text,
            language: feedback.language,
            submitted_at: feedback.submitted_at,
          }
        : null,
      issue: listOf(issuesRaw)[0] || null,
      proof,
      restricted,
    };
  });

export const listAlerts = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user);
    const scopedLocationIds = membership.role === "manager" && membership.location_ids?.length
      ? membership.location_ids
      : null;
    const locationFilter = scopedLocationIds ? { location_id: { $in: scopedLocationIds } } : {};
    const [alertsRaw, assignmentsRaw] = await Promise.all([
      sr.entities.EmergingAlert.filter({ organization_id: org.id, ...locationFilter }, { sort: "-detected_at", limit: 100 }),
      sr.entities.LocationDepartmentAssignment.filter({ organization_id: org.id, active: true, ...locationFilter }, { limit: 1000 }),
    ]);
    const alerts = listOf(alertsRaw).filter((alert) =>
      membership.role !== "manager" || canAccessLocation(membership, alert.location_id)
    );
    const assignments = listOf(assignmentsRaw);
    const evidenceIds = [...new Set(alerts.flatMap((alert) => alert.evidence_ids || []))];
    const feedback = evidenceIds.length
      ? listOf(await sr.entities.Feedback.filter({
          organization_id: org.id,
          id: { $in: evidenceIds },
        }, { limit: evidenceIds.length }))
      : [];
    const map = Object.fromEntries(feedback.map((f) => [f.id, f]));
    return alerts.map((alert) => ({
      ...alert,
      evidence: (alert.evidence_ids || [])
        .map((id) => map[id])
        .filter(Boolean)
        .filter((f) =>
          canAccessFeedback(membership.role, membership, f, assignments) &&
          (membership.role !== "submitter" || f.submitter_user_id === context.user.id)
        )
        .slice(0, 5)
        .map((f) => ({ id: f.id, reference: f.reference, text: f.text, submitted_at: f.submitted_at })),
    }));
  });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org } = await requireOrg(db, context.user);
    const rows = await db.asServiceRole.entities.Notification.filter(
      { organization_id: org.id, user_email: context.user.email },
      { sort: "-created_date", limit: 100 }
    );
    return listOf(rows);
  });

export const listKnowledge = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org } = await requireOrg(db, context.user);
    const docs = await db.asServiceRole.entities.KnowledgeDocument.filter(
      { organization_id: org.id },
      { sort: "-created_date", limit: 100 }
    );
    return listOf(docs);
  });

export const listReports = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org, membership } = await requireOrg(db, context.user, ["org_admin", "manager"]);
    if (!isOrganizationWideManager(membership)) {
      throw Object.assign(new Error("Reports require organization-wide manager access."), { status: 403 });
    }
    const rows = await db.asServiceRole.entities.Report.filter(
      { organization_id: org.id },
      { sort: "-created_date", limit: 60 }
    );
    return listOf(rows);
  });

export const listMembers = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org, membership } = await requireOrg(db, context.user, ["org_admin", "manager"]);
    const rows = await db.asServiceRole.entities.Membership.filter(
      { organization_id: org.id },
      { sort: "-created_date", limit: 1000 }
    );
    return listOf(rows).filter((member) =>
      isOrganizationWideManager(membership) ||
      (member.location_ids || []).some((id) => canAccessLocation(membership, id))
    );
  });

export const listAuditLogs = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getDb();
    const { org, membership } = await requireOrg(db, context.user, ["org_admin", "manager"]);
    if (!isOrganizationWideManager(membership)) {
      throw Object.assign(new Error("Audit logs require organization-wide manager access."), { status: 403 });
    }
    const rows = await db.asServiceRole.entities.AuditLog.filter(
      { organization_id: org.id },
      { sort: "-created_date", limit: 100 }
    );
    return listOf(rows);
  });

export const getMyOrganizations = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { memberships } = await loadUserContext(context.getDb(), context.user);
    return memberships.map((m) => ({ id: m.organization_id, role: m.role }));
  });