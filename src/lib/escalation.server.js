export const DEFAULT_ESCALATION_CONFIG = {
  warning_percentage: 75,
  critical_acknowledgement_hours: 2,
  repeat_complaint_threshold: 3,
  repeat_complaint_lookback_days: 7,
  l3_sla_multiplier: 2,
  l2_to_l3_hours: 24,
  pause_sla_on_hold: true,
};
export const ACTIVE_ESCALATION_STATUSES = [
  "Open",
  "Assigned",
  "In Progress",
  "On Hold",
  "Reopened",
  "Escalated",
];

export function shouldAutoCreateSimilarFeedbackTicket({ count, threshold = 10, hasExistingTicket = false }) {
  return !hasExistingTicket && Number(count) >= Number(threshold);
}

async function logEscalationAudit(db, { orgId, actorEmail, action, ticketId, details }) {
  await db.asServiceRole.entities.AuditLog.create({
    organization_id: orgId,
    actor_email: actorEmail || "system",
    actor_name: actorEmail || "System",
    action,
    entity_type: "ActionTicket",
    entity_id: ticketId,
    details,
  }).catch(() => null);
}

export function mergeEscalationConfig(org) {
  const raw = org?.escalation_config && typeof org.escalation_config === "object"
    ? org.escalation_config
    : {};
  return { ...DEFAULT_ESCALATION_CONFIG, ...raw };
}

export function parseTicketDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function getResolutionBaseline(ticket, org) {
  const sla = Number(ticket?.resolution_deadline_hours) > 0
    ? Number(ticket.resolution_deadline_hours)
    : Number(ticket?.sla_hours) > 0
      ? Number(ticket.sla_hours)
      : Number(org?.sla_hours) > 0
        ? Number(org.sla_hours)
        : 48;
  return sla;
}

export function calculateSlaProgress(ticket, org, now = new Date()) {
  const config = mergeEscalationConfig(org);
  const created = parseTicketDate(ticket.created_at || ticket.created_date);
  const cycleStarted = parseTicketDate(ticket.sla_cycle_started_at) || created;
  const due = parseTicketDate(ticket.due_date);
  if (!cycleStarted) return { percent: 0, elapsedHours: 0, remainingHours: 0, dueDate: due };
  const slaHours = getResolutionBaseline(ticket, org);
  const pausedHours = Number(ticket.paused_sla_hours) || 0;
  let elapsedMs = now.getTime() - cycleStarted.getTime() - pausedHours * 3600000;
  elapsedMs = Math.max(0, elapsedMs);
  const elapsedHours = elapsedMs / 3600000;
  const deadline = due || new Date(cycleStarted.getTime() + slaHours * 3600000);
  const remainingHours = (deadline.getTime() - now.getTime() + pausedHours * 3600000) / 3600000;
  return {
    percent: slaHours > 0 ? (elapsedHours / slaHours) * 100 : 0,
    elapsedHours,
    remainingHours,
    dueDate: deadline,
    slaHours,
    warningPercentage: config.warning_percentage,
  };
}

export function evaluateWarningEligibility(ticket, org, now = new Date()) {
  const progress = calculateSlaProgress(ticket, org, now);
  if (["Resolved", "Verified", "Closed"].includes(ticket.status)) return false;
  if (Number(ticket.escalation_level) > 0) return false;
  if (parseTicketDate(ticket.last_warning_at)) return false;
  return progress.percent >= progress.warningPercentage && progress.remainingHours >= 0;
}

export async function resolveEscalationTargets(db, org, ticket) {
  const sr = db.asServiceRole;
  const location = ticket.location_id
    ? await sr.entities.Location.get(ticket.location_id).catch(() => null)
    : null;
  const departmentMembers = await sr.entities.Membership.filter({
    organization_id: org.id,
    status: "active",
  });
  const backupOwner = ticket.backup_owner_membership_id
    ? await sr.entities.Membership.get(ticket.backup_owner_membership_id).catch(() => null)
    : null;
  const deptOwners = departmentMembers
    .filter((m) => m.role === "department_owner" &&
      (m.department_ids || []).includes(ticket.department_id))
    .map((m) => m.user_email);
  const organizationAdmins = departmentMembers
    .filter((m) => m.role === "org_admin")
    .map((m) => m.user_email);
  const branchManager = location?.manager_email || organizationAdmins[0] || "";
  const names = Object.fromEntries(
    departmentMembers
      .filter((member) => member.user_email && member.full_name)
      .map((member) => [member.user_email, member.full_name])
  );
  if (backupOwner?.user_email && backupOwner.full_name) names[backupOwner.user_email] = backupOwner.full_name;

  return {
    names,
    l0: {
      branchManager: ticket.owner_email || branchManager,
      departmentOwner: [
        ...deptOwners,
        ...(backupOwner?.status === "active" ? [backupOwner.user_email] : []),
      ],
    },
    l2: {
      areaManager: location?.area_manager_email || "",
      clusterManager: "",
      centralDepartmentLead: deptOwners,
    },
    l3: {
      regionalHead: location?.regional_head_email || "",
      organizationAdmin: organizationAdmins,
    },
  };
}

export function dedupeRecipients(...groups) {
  return [...new Set(groups.flat().filter((email) => typeof email === "string" && email.includes("@")))];
}

export async function detectRepeatComplaints(db, org, ticket) {
  const config = mergeEscalationConfig(org);
  const threshold = Number(config.repeat_complaint_threshold) || 3;
  const lookbackDays = Number(config.repeat_complaint_lookback_days) || 7;
  const since = new Date(Date.now() - lookbackDays * 86400000).toISOString();
  const [feedbackRaw, issuesRaw, targetIssue] = await Promise.all([
    db.asServiceRole.entities.Feedback.filter({
      organization_id: org.id,
      submitted_at: { $gte: since },
    }, { limit: 5000 }),
    db.asServiceRole.entities.ExtractedIssue.filter({
      organization_id: org.id,
      submitted_at: { $gte: since },
    }, { limit: 10000 }),
    ticket.issue_id
      ? db.asServiceRole.entities.ExtractedIssue.get(ticket.issue_id).catch(() => null)
      : Promise.resolve(null),
  ]);
  const feedback = Array.isArray(feedbackRaw) ? feedbackRaw : feedbackRaw?.items || [];
  const issues = Array.isArray(issuesRaw) ? issuesRaw : issuesRaw?.items || [];
  const theme = String(targetIssue?.theme_label || "").trim().toLocaleLowerCase();
  const matchingFeedbackIds = theme
    ? new Set(issues
        .filter((issue) =>
          String(issue.theme_label || "").trim().toLocaleLowerCase() === theme &&
          Number(issue.theme_confidence) >= 0.65 &&
          issue.theme_review_status !== "rejected" &&
          issue.status !== "Superseded"
        )
        .map((issue) => issue.feedback_id))
    : null;
  const refs = feedback.filter((row) =>
    row.actionable === true &&
    row.status !== "Duplicate" &&
    (matchingFeedbackIds
      ? matchingFeedbackIds.has(row.id)
      : row.category === ticket.category) &&
    parseTicketDate(row.submitted_at || row.created_date)?.getTime() >= new Date(since).getTime()
  );
  const distinct = refs.filter((row, index, list) =>
    row.duplicate_of == null &&
    list.findIndex((candidate) => candidate.id === row.id) === index
  );
  return {
    matched: distinct.length >= threshold,
    count: distinct.length,
    branchCount: new Set(distinct.map((row) => row.location_id).filter(Boolean)).size,
    theme: targetIssue?.theme_label || "",
    lookbackDays,
    refs: distinct.map((row) => row.reference || row.id),
  };
}

export async function evaluateL2Eligibility(db, org, ticket, now = new Date()) {
  if (Number(ticket.escalation_level) >= 2) return null;
  const progress = calculateSlaProgress(ticket, org, now);
  if (progress.remainingHours <= 0) {
    return { triggerType: "resolution_sla_expired", reason: "Resolution SLA has expired." };
  }
  const config = mergeEscalationConfig(org);
  if (["Critical", "Safety"].includes(ticket.severity) && !ticket.acknowledged_at) {
    const created = parseTicketDate(ticket.created_at || ticket.created_date);
    if (created && (now.getTime() - created.getTime()) >= Number(config.critical_acknowledgement_hours) * 3600000) {
      return { triggerType: "critical_unacknowledged", reason: "Critical ticket remained unacknowledged beyond the configured timeout." };
    }
  }
  const escalationAfterHours = Number(ticket.escalation_after_hours);
  if (escalationAfterHours > 0 && progress.elapsedHours >= escalationAfterHours) {
    return {
      triggerType: "category_escalation_deadline",
      reason: `Category escalation deadline of ${escalationAfterHours} hours was reached.`,
    };
  }
  const repeat = await detectRepeatComplaints(db, org, ticket);
  if (repeat.matched) {
    return {
      triggerType: "repeat_complaint",
      reason: `${repeat.count} actionable ${repeat.theme ? `"${repeat.theme}"` : ticket.category} complaints across ${repeat.branchCount} branch(es) within ${repeat.lookbackDays} days.`,
      metadata: repeat,
    };
  }
  return null;
}

export function evaluateL3Eligibility(ticket, org, now = new Date()) {
  if (Number(ticket.escalation_level) >= 3) return null;
  const config = mergeEscalationConfig(org);
  const progress = calculateSlaProgress(ticket, org, now);
  const multiplier = Number(config.l3_sla_multiplier) || 2;
  if (progress.elapsedHours >= progress.slaHours * multiplier) {
    return { triggerType: "two_times_sla", reason: `Ticket exceeded ${multiplier} times its original resolution SLA.` };
  }
  if ([2, 3].includes(Number(ticket.escalation_level)) &&
      ["Critical", "High"].includes(ticket.severity)) {
    const escalated = parseTicketDate(ticket.escalated_at);
    if (escalated && now.getTime() - escalated.getTime() >= Number(config.l2_to_l3_hours) * 3600000 &&
        !["Resolved", "Verified", "Closed"].includes(ticket.status)) {
      return { triggerType: "l2_unresolved_24h", reason: "Critical or High ticket remained unresolved 24 hours after L2 escalation." };
    }
  }
  return null;
}

export async function recordEscalationEvent(db, { org, ticket, fromLevel, toLevel, triggerType, reason, triggeredBy, metadata = {} }) {
  const idempotencyKey = `${ticket.organization_id}:${ticket.id}:L${toLevel}:${triggerType}`;
  try {
    await db.asServiceRole.entities.TicketEscalationEvent.create({
      organization_id: org.id,
      ticket_id: ticket.id,
      from_level: fromLevel,
      to_level: toLevel,
      trigger_type: triggerType,
      reason,
      triggered_at: new Date().toISOString(),
      triggered_by: triggeredBy || "system",
      idempotency_key: idempotencyKey,
      metadata,
    });
  } catch (error) {
    if (error?.code === "23505") return { duplicate: true, idempotencyKey };
    throw error;
  }
  return { duplicate: false, idempotencyKey };
}

export async function dispatchEscalationNotifications(db, { org, ticket, level, targets, reason }) {
  const sr = db.asServiceRole;
  const recipients = dedupeRecipients(
    level === 1 ? [targets.l0?.branchManager, ...(targets.l0?.departmentOwner || [])] : [],
    level === 2 ? [targets.l2?.areaManager, ...(targets.l2?.centralDepartmentLead || [])] : [],
    level === 3 ? [targets.l3?.regionalHead, ...(targets.l3?.organizationAdmin || [])] : []
  );
  for (const email of recipients) {
    const key = `${ticket.organization_id}:${ticket.id}:notify:L${level}:${email}`;
    await sr.entities.Notification.create({
      organization_id: org.id,
      user_email: email,
      type: level === 1 ? "ticket_sla_warning" : "ticket_escalated",
      title: `${ticket.ticket_number} escalated to L${level}`,
      message: reason,
      link: `/tickets/${ticket.id}`,
      read: false,
      severity: level >= 3 ? "critical" : level === 2 ? "warning" : "info",
      channel: "in_app",
      delivery_status: "sent",
      attempt_count: 1,
      sent_at: new Date().toISOString(),
      idempotency_key: key,
    }).catch((error) => {
      if (error?.code !== "23505") throw error;
    });
  }
  return recipients.length;
}

export async function runEscalationSweep(db, { org, now = new Date(), limit = 300, triggeredBy = "system" }) {
  const sr = db.asServiceRole;
  const open = [];
  let skip = 0;
  while (true) {
    const batch = await sr.entities.ActionTicket.filter({
      organization_id: org.id,
      status: { $in: ACTIVE_ESCALATION_STATUSES },
    }, { sort: "created_date", limit, skip });
    open.push(...batch);
    if (batch.length < limit) break;
    skip += batch.length;
  }
  let warnings = 0;
  let l2 = 0;
  let l3 = 0;

  for (const ticket of open) {
    if (ticket.status === "On Hold") continue;
    const fromLevel = Number(ticket.escalation_level) || 0;
    const targets = await resolveEscalationTargets(db, org, ticket);

    if (evaluateWarningEligibility(ticket, org, now)) {
      const progress = calculateSlaProgress(ticket, org, now);
      const reason = `Ticket reached the configured ${progress.warningPercentage}% SLA warning threshold.`;
      await dispatchEscalationNotifications(db, { org, ticket, level: 1, targets, reason });
      await sr.entities.ActionTicket.update(ticket.id, {
        last_warning_at: now.toISOString(),
        escalation_reason: reason,
        escalated_to: dedupeRecipients(targets.l0.branchManager, targets.l0.departmentOwner).join(", "),
      });
      warnings += 1;
    }

    const l2Eligibility = await evaluateL2Eligibility(db, org, ticket, now);
    if (l2Eligibility && fromLevel < 2) {
      const event = await recordEscalationEvent(db, {
        org, ticket, fromLevel, toLevel: 2,
        triggerType: l2Eligibility.triggerType,
        reason: l2Eligibility.reason,
        triggeredBy,
        metadata: l2Eligibility.metadata || {},
      });
      await dispatchEscalationNotifications(db, { org, ticket, level: 2, targets, reason: l2Eligibility.reason });
      const escalationPatch = {
        escalation_level: 2,
        escalated_at: now.toISOString(),
        escalated_to: dedupeRecipients(targets.l2.areaManager, targets.l2.centralDepartmentLead).join(", "),
        escalation_reason: l2Eligibility.reason,
        repeat_complaint_refs: l2Eligibility.metadata?.refs || ticket.repeat_complaint_refs || null,
        status: "Escalated",
      };
      await sr.entities.ActionTicket.update(ticket.id, escalationPatch);
      try {
        const { sendTicketEscalationEmails } = await import("./email-notifications.server.js");
        await sendTicketEscalationEmails(db, {
          org,
          ticket: { ...ticket, ...escalationPatch },
          level: 2,
          targets,
          reason: l2Eligibility.reason,
          idempotencyKey: event.idempotencyKey,
          escalationDate: now,
        });
      } catch (error) {
        console.error("Could not prepare L2 escalation email notifications.", { ticketId: ticket.id, error });
      }
      if (!event.duplicate) {
        await logEscalationAudit(db, { orgId: org.id, actorEmail: triggeredBy, action: "ticket.escalated_l2", ticketId: ticket.id, details: l2Eligibility.reason });
        l2 += 1;
      }
      ticket.escalation_level = 2;
      ticket.escalated_at = now.toISOString();
    }

    const l3Eligibility = evaluateL3Eligibility(ticket, org, now);
    if (l3Eligibility && Number(ticket.escalation_level) < 3) {
      const event = await recordEscalationEvent(db, {
        org, ticket, fromLevel: Number(ticket.escalation_level) || 2,
        toLevel: 3,
        triggerType: l3Eligibility.triggerType,
        reason: l3Eligibility.reason,
        triggeredBy,
      });
      await dispatchEscalationNotifications(db, { org, ticket, level: 3, targets, reason: l3Eligibility.reason });
      const escalationPatch = {
        escalation_level: 3,
        escalated_at: now.toISOString(),
        escalated_to: dedupeRecipients(targets.l3.regionalHead, targets.l3.organizationAdmin).join(", "),
        escalation_reason: l3Eligibility.reason,
        status: "Escalated",
      };
      await sr.entities.ActionTicket.update(ticket.id, escalationPatch);
      try {
        const { sendTicketEscalationEmails } = await import("./email-notifications.server.js");
        await sendTicketEscalationEmails(db, {
          org,
          ticket: { ...ticket, ...escalationPatch },
          level: 3,
          targets,
          reason: l3Eligibility.reason,
          idempotencyKey: event.idempotencyKey,
          escalationDate: now,
        });
      } catch (error) {
        console.error("Could not prepare L3 escalation email notifications.", { ticketId: ticket.id, error });
      }
      if (!event.duplicate) {
        await logEscalationAudit(db, { orgId: org.id, actorEmail: triggeredBy, action: "ticket.escalated_l3", ticketId: ticket.id, details: l3Eligibility.reason });
        l3 += 1;
      }
    }
  }
  return { processed: open.length, warnings, l2, l3 };
}
