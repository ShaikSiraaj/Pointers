import { DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, priorityLevel } from "@/lib/taxonomy";

export const RESTRICTED_ROLES = ["org_admin", "manager"];

export async function loadUserContext(db, user) {
  const sr = db.asServiceRole;
  const userRecord = await sr.entities.User.get(user.id).catch(() => null);
  const email = user.email || userRecord?.email;
  if (!email) return { userRecord, membership: null, org: null, memberships: [] };

  // An invitation sent before the person had an account becomes active the first time they sign in.
  await sr.entities.Membership.updateMany({ user_email: email, status: "invited" }, { $set: { status: "active", user_id: user.id } }).catch(() => null);
  const memberships = await sr.entities.Membership.filter({ user_email: email, status: "active" });
  if (!memberships.length) return { userRecord, membership: null, org: null, memberships: [] };

  const activeId = userRecord?.organization_id;
  const membership = memberships.find((m) => m.organization_id === activeId) || memberships[0];
  const org = await sr.entities.Organization.get(membership.organization_id).catch(() => null);

  const orgIds = memberships.map((m) => m.organization_id);
  const needsSync =
    !userRecord?.organization_id ||
    userRecord.organization_id !== membership.organization_id ||
    JSON.stringify([...(userRecord?.organization_ids || [])].sort()) !== JSON.stringify([...orgIds].sort());
  if (needsSync) {
    await sr.entities.User.update(user.id, {
      organization_id: membership.organization_id,
      organization_ids: orgIds,
    }).catch(() => null);
  }

  return { userRecord, membership, org, memberships };
}

export async function requireOrg(db, user, roles = []) {
  const ctx = await loadUserContext(db, user);
  if (!ctx.membership || !ctx.org) {
    throw Object.assign(new Error("No organization is linked to this account yet."), { status: 403 });
  }
  if (roles.length && !roles.includes(ctx.membership.role)) {
    throw Object.assign(new Error("Your role does not allow this action."), { status: 403 });
  }
  const profile = {
    id: user.id,
    email: user.email,
    full_name: ctx.userRecord?.full_name || user.full_name || user.email,
  };
  return { ...ctx, profile };
}

export async function logAudit(db, { orgId, actor, action, entityType, entityId, details }) {
  await db.asServiceRole.entities.AuditLog.create({
    organization_id: orgId,
    actor_email: actor?.email || "system",
    actor_name: actor?.full_name || actor?.email || "System",
    action,
    entity_type: entityType,
    entity_id: entityId || "",
    details: details || "",
  }).catch(() => null);
}

export async function notifyStaff(db, { orgId, emails, type, title, message, link, severity = "info" }) {
  const unique = [...new Set((emails || []).filter(Boolean))];
  if (!unique.length) return;
  await db.asServiceRole.entities.Notification.bulkCreate(
    unique.map((email) => ({
      organization_id: orgId,
      user_email: email,
      type,
      title,
      message,
      link: link || "",
      read: false,
      severity,
    }))
  ).catch(() => null);

  const alertWebhook = process.env.ALERT_WEBHOOK_URL;
  if (alertWebhook) {
    await fetch(alertWebhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        organizationId: orgId,
        recipients: unique,
        type,
        title,
        message,
        link: link || "",
        severity,
      }),
    }).catch(() => null);
  }
}

export async function staffEmails(db, orgId, roles = ["org_admin", "manager"]) {
  const members = await db.asServiceRole.entities.Membership.filter({
    organization_id: orgId,
    status: "active",
  });
  return members.filter((m) => roles.includes(m.role)).map((m) => m.user_email);
}

export function makeReference() {
  return `FB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export function isoWeekLabel(date) {
  const d = new Date(date);
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - start) / 86400000 + start.getUTCDay() + 1) / 7);
  return `W${week}`;
}

export function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function countBy(list, key) {
  return list.reduce((acc, item) => {
    const value = item[key] || "Unspecified";
    acc[value] = (acc[value] || 0) + 1;
    return acc;
  }, {});
}

export function toSeries(map, limit) {
  const rows = Object.entries(map)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  return limit ? rows.slice(0, limit) : rows;
}

export function priorityBreakdown({ severity, frequency, trend, impact, actionability, weights, thresholds }) {
  const w = { ...DEFAULT_WEIGHTS, ...(weights || {}) };
  const th = { ...DEFAULT_THRESHOLDS, ...(thresholds || {}) };
  const factors = {
    severity: Math.max(0, Math.min(1, severity)),
    frequency: Math.max(0, Math.min(1, frequency)),
    trend: Math.max(0, Math.min(1, trend)),
    impact: Math.max(0, Math.min(1, impact)),
    actionability: Math.max(0, Math.min(1, actionability)),
  };
  const score = Math.round(
    100 *
      (w.severity * factors.severity +
        w.frequency * factors.frequency +
        w.trend * factors.trend +
        w.impact * factors.impact +
        w.actionability * factors.actionability)
  );
  const level = priorityLevel(score, th);
  const reason = `Severity ${Math.round(factors.severity * 100)}% · Frequency ${Math.round(
    factors.frequency * 100
  )}% · Trend ${Math.round(factors.trend * 100)}% · Impact ${Math.round(
    factors.impact * 100
  )}% · Actionability ${Math.round(factors.actionability * 100)}% → ${level} priority`;
  return { score, level, factors, weights: w, thresholds: th, reason };
}

export function computeDashboard({ feedback, tickets, alerts, org, filters = {}, locationDailyMetrics = [] }) {
  const days = Number(filters.days) || 30;
  const since = Date.now() - days * 86400000;

  let list = (feedback || []).filter((f) => {
    const t = new Date(f.submitted_at || f.created_date).getTime();
    return Number.isFinite(t) ? t >= since : true;
  });

  if (filters.location_id) list = list.filter((f) => f.location_id === filters.location_id);
  if (filters.department_id) list = list.filter((f) => f.department_id === filters.department_id);
  if (filters.category) list = list.filter((f) => f.category === filters.category);
  if (filters.sentiment) list = list.filter((f) => f.sentiment === filters.sentiment);
  if (filters.severity) list = list.filter((f) => f.severity === filters.severity);
  if (filters.source) list = list.filter((f) => f.source === filters.source);
  if (filters.language) list = list.filter((f) => (f.detected_language || f.language) === filters.language);

  const ticketList = (tickets || []).filter((t) => {
    if (filters.location_id && t.location_id !== filters.location_id) return false;
    if (filters.department_id && t.department_id !== filters.department_id) return false;
    return true;
  });

  const total = list.length;
  const sentiment = countBy(list, "sentiment");
  const severity = countBy(list, "severity");
  const category = countBy(list, "category");
  const department = countBy(list, "department_id");
  const location = countBy(list, "location_id");
  const source = countBy(list, "source");
  const language = countBy(list.filter((f) => f.detected_language || f.language), "detected_language");

  const ratings = list.filter((f) => Number(f.rating) > 0).map((f) => Number(f.rating));
  const satisfaction = ratings.length
    ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
    : 0;

  const openStatuses = ["Open", "Assigned", "In Progress", "Reopened", "Escalated", "On Hold"];
  const resolvedStatuses = ["Resolved", "Verified", "Closed"];
  const openTickets = ticketList.filter((t) => openStatuses.includes(t.status)).length;
  const resolvedTickets = ticketList.filter((t) => resolvedStatuses.includes(t.status)).length;
  const resolutionRate = ticketList.length ? Math.round((resolvedTickets / ticketList.length) * 100) : 0;

  const resolvedDurations = ticketList
    .filter((t) => t.resolution_date && (t.created_at || t.created_date))
    .map((t) => (new Date(t.resolution_date) - new Date(t.created_at || t.created_date)) / 86400000)
    .filter((n) => Number.isFinite(n) && n >= 0);
  const avgResolution = resolvedDurations.length
    ? Math.round((resolvedDurations.reduce((a, b) => a + b, 0) / resolvedDurations.length) * 10) / 10
    : 0;

  const deptMap = Object.fromEntries((org?.departments || []).map((d) => [d.id, d.name]));
  const locMap = Object.fromEntries((org?.locations || []).map((l) => [l.id, l.name]));
  const locRegionMap = Object.fromEntries((org?.locations || []).map((l) => [l.id, l.region || "Unassigned"]));
  const now = Date.now();
  const approachingSla = ticketList.filter((t) =>
    openStatuses.includes(t.status) &&
    t.due_date &&
    new Date(t.due_date).getTime() > now &&
    (new Date(t.due_date).getTime() - now) <= 24 * 3600000
  ).length;
  const criticalUnacknowledged = ticketList.filter((t) =>
    ["Critical", "High"].includes(t.severity) &&
    openStatuses.includes(t.status) &&
    !t.acknowledged_at
  ).length;
  const acknowledgementDurations = ticketList
    .filter((t) => t.acknowledged_at && (t.created_at || t.created_date))
    .map((t) => (new Date(t.acknowledged_at) - new Date(t.created_at || t.created_date)) / 3600000)
    .filter((n) => Number.isFinite(n) && n >= 0);
  const avgAcknowledgement = acknowledgementDurations.length
    ? Math.round((acknowledgementDurations.reduce((a, b) => a + b, 0) / acknowledgementDurations.length) * 10) / 10
    : 0;
  const repeatCounts = ticketList.reduce((acc, ticket) => {
    if (!ticket.location_id || !ticket.category) return acc;
    const key = `${ticket.location_id}:${ticket.category}`;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const topRepeatBranches = Object.entries(repeatCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, count]) => {
      const [locationId, category] = key.split(":");
      return { location: locMap[locationId] || "Unassigned", region: locRegionMap[locationId] || "Unassigned", category, count };
    });

  const expectedMetricDays = Math.max(1, days);
  const metricStart = new Date();
  metricStart.setUTCHours(0, 0, 0, 0);
  metricStart.setUTCDate(metricStart.getUTCDate() - expectedMetricDays + 1);
  const metricStartDate = metricStart.toISOString().slice(0, 10);
  const metricsByLocation = new Map();
  for (const metric of locationDailyMetrics || []) {
    if (metric.metric_date < metricStartDate) continue;
    if (filters.location_id && metric.location_id !== filters.location_id) continue;
    if (!metricsByLocation.has(metric.location_id)) metricsByLocation.set(metric.location_id, []);
    metricsByLocation.get(metric.location_id).push(metric);
  }
  const branchMetrics = (org?.locations || [])
    .filter((location) => !filters.location_id || location.id === filters.location_id)
    .map((location) => {
      const locationFeedback = list.filter((f) => f.location_id === location.id);
      const negativeCount = locationFeedback.filter((f) => ["Negative", "Mixed"].includes(f.sentiment)).length;
      const rows = metricsByLocation.get(location.id) || [];
      const dates = new Set(rows.map((row) => row.metric_date));
      const transactions = rows.reduce((sum, row) => sum + Number(row.transaction_count || 0), 0);
      const denominatorComplete = dates.size >= expectedMetricDays;
      return {
        id: location.id,
        name: location.name,
        region: location.region || "Unassigned",
        feedback_count: locationFeedback.length,
        negative_count: negativeCount,
        transaction_count: denominatorComplete ? transactions : null,
        metric_coverage_days: dates.size,
        metric_expected_days: expectedMetricDays,
        complaints_per_1000_transactions:
          denominatorComplete && transactions > 0
            ? Math.round((negativeCount / transactions) * 100000) / 100
            : null,
      };
    });
  const regionGroups = new Map();
  for (const branch of branchMetrics) {
    if (!regionGroups.has(branch.region)) regionGroups.set(branch.region, []);
    regionGroups.get(branch.region).push(branch);
  }
  const regionalMetrics = [...regionGroups.entries()].map(([region, branches]) => {
    const allCovered = branches.length > 0 && branches.every((branch) => branch.transaction_count !== null);
    const transactions = allCovered ? branches.reduce((sum, branch) => sum + branch.transaction_count, 0) : null;
    const negativeCount = branches.reduce((sum, branch) => sum + branch.negative_count, 0);
    return {
      region,
      branch_count: branches.length,
      feedback_count: branches.reduce((sum, branch) => sum + branch.feedback_count, 0),
      negative_count: negativeCount,
      transaction_count: transactions,
      complaints_per_1000_transactions:
        transactions > 0
          ? Math.round((negativeCount / transactions) * 100000) / 100
          : null,
    };
  }).sort((a, b) => b.negative_count - a.negative_count);

  const buckets = days <= 31 ? days : Math.ceil(days / 7);
  const trend = Array.from({ length: buckets }, (_, i) => {
    const step = days <= 31 ? 1 : 7;
    const end = Date.now() - (buckets - 1 - i) * step * 86400000;
    const start = end - step * 86400000;
    const inBucket = list.filter((f) => {
      const t = new Date(f.submitted_at || f.created_date).getTime();
      return t > start && t <= end;
    });
    return {
      label: new Date(end).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        timeZone: "Asia/Calcutta",
      }),
      total: inBucket.length,
      positive: inBucket.filter((f) => f.sentiment === "Positive").length,
      negative: inBucket.filter((f) => f.sentiment === "Negative").length,
    };
  });

  const weeks = Array.from({ length: 6 }, (_, i) => {
    const end = Date.now() - (5 - i) * 7 * 86400000;
    const start = end - 7 * 86400000;
    const resolved = ticketList.filter((t) => {
      const d = new Date(t.resolution_date || 0).getTime();
      return d > start && d <= end;
    }).length;
    const opened = ticketList.filter((t) => {
      const d = new Date(t.created_at || t.created_date).getTime();
      return d > start && d <= end;
    }).length;
    return { label: isoWeekLabel(new Date(end)), resolved, opened };
  });

  const emergingOpen = (alerts || []).filter((a) => ["Open", "Investigating"].includes(a.status));

  return {
    kpis: {
      total,
      positive: sentiment.Positive || 0,
      negative: sentiment.Negative || 0,
      neutral: sentiment.Neutral || 0,
      mixed: sentiment.Mixed || 0,
      actionable: list.filter((f) => f.actionable).length,
      critical: severity.Critical || 0,
      high: severity.High || 0,
      emerging: emergingOpen.length,
      openTickets,
      resolvedTickets,
      resolutionRate,
      avgResolution,
      avgAcknowledgement,
      approachingSla,
      criticalUnacknowledged,
      escalatedL2: ticketList.filter((t) => Number(t.escalation_level) === 2).length,
      escalatedL3: ticketList.filter((t) => Number(t.escalation_level) >= 3).length,
      satisfaction,
      humanReview: list.filter((f) => f.human_review_required && f.status === "analyzed").length,
      pending: list.filter((f) => ["pending", "failed"].includes(f.status)).length,
    },
    trend,
    sentiment: toSeries(sentiment),
    severity: toSeries(severity),
    categories: toSeries(category, 8),
    departments: toSeries(department, 8).map((row) => ({ ...row, name: deptMap[row.name] || "Unassigned" })),
    locations: toSeries(location, 8).map((row) => ({ ...row, name: locMap[row.name] || "Unassigned" })),
    sources: toSeries(source, 8),
    languages: toSeries(language, 6),
    ticketPerformance: weeks,
    recent: list.slice(0, 8).map((f) => ({
      id: f.id,
      reference: f.reference,
      text: f.text,
      sentiment: f.sentiment,
      severity: f.severity,
      category: f.category,
      location: locMap[f.location_id] || "—",
      department: deptMap[f.department_id] || "Unassigned",
      submitted_at: f.submitted_at || f.created_date,
      status: f.status,
    })),
    criticalAlerts: (alerts || [])
      .filter((a) => ["Open", "Investigating"].includes(a.status))
      .slice(0, 4)
      .map((a) => ({
        id: a.id,
        category: a.category,
        location: a.location_name || locMap[a.location_id] || "—",
        current_count: a.current_count,
        baseline_rate: a.baseline_rate,
        confidence: a.confidence,
        severity: a.severity,
        detected_at: a.detected_at,
      })),
    topRecurring: toSeries(
      countBy(list.filter((f) => f.sentiment === "Negative"), "category"),
      5
    ),
    topRepeatBranches,
    branchMetrics,
    regionalMetrics,
    priorityQueue: ticketList
      .filter((t) => openStatuses.includes(t.status))
      .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0))
      .slice(0, 6)
      .map((t) => ({
        id: t.id,
        ticket_number: t.ticket_number,
        title: t.title,
        severity: t.severity,
        priority_score: t.priority_score,
        status: t.status,
        department: t.department_name || deptMap[t.department_id] || "Unassigned",
        due_date: t.due_date,
      })),
  };
}