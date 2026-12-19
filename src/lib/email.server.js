import { createHash } from "node:crypto";
import {
  customerFeedbackConfirmationEmail,
  ticketAssignedEmail,
  ticketEscalatedEmail,
} from "./email-templates.server.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_ENDPOINT = "https://api.resend.com/emails";

function isValidEmail(value) {
  return typeof value === "string" && EMAIL_PATTERN.test(value.trim());
}

function recipientHash(email) {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 24);
}

function recipientName(membership, fallback) {
  return String(membership?.full_name || fallback || "").trim();
}

async function findRecipientName(sr, organizationId, email, fallback) {
  if (fallback && fallback.toLowerCase() !== email.toLowerCase()) return fallback;
  const members = await sr.entities.Membership.filter({
    organization_id: organizationId,
    status: "active",
  }).catch((error) => {
    console.error("Could not resolve notification recipient name.", error);
    return [];
  });
  const member = members.find((item) => item.user_email?.toLowerCase() === email.toLowerCase());
  return recipientName(member, email.split("@")[0]);
}

function safeSubject(value) {
  return String(value).replace(/[\r\n]+/g, " ").slice(0, 240);
}

function safelySend(type, callback) {
  return Promise.resolve()
    .then(callback)
    .catch((error) => {
      console.error(`Could not prepare ${type} email notification.`, error);
      return { sent: false, logged: false };
    });
}

async function responseMessage(response) {
  const body = await response.text().catch(() => "");
  if (!body) return `Email provider returned HTTP ${response.status}.`;
  try {
    const parsed = JSON.parse(body);
    return String(parsed.message || parsed.error?.message || `Email provider returned HTTP ${response.status}.`).slice(0, 500);
  } catch {
    return `Email provider returned HTTP ${response.status}.`;
  }
}

async function recordEmailAttempt(db, {
  organizationId,
  recipient,
  type,
  title,
  idempotencyKey,
}) {
  const sr = db.asServiceRole;
  const key = `${idempotencyKey}:${recipientHash(recipient)}`;
  try {
    const record = await sr.entities.Notification.create({
      organization_id: organizationId,
      user_email: recipient,
      type,
      title,
      message: "",
      link: "",
      read: false,
      severity: type === "ticket_escalated_email" ? "critical" : "info",
      channel: "email",
      delivery_status: "pending",
      attempt_count: 1,
      idempotency_key: key,
    });
    return { record, key };
  } catch (error) {
    if (error?.code === "23505") return { duplicate: true, key };
    console.error(`Could not log ${type} notification attempt.`, error);
    return { failed: true, key };
  }
}

async function updateEmailLog(db, record, fields, context) {
  try {
    await db.asServiceRole.entities.Notification.update(record.id, fields);
  } catch (error) {
    console.error(`Could not update email delivery log for ${context}.`, error);
  }
}

export async function sendNotificationEmail(db, {
  organizationId,
  recipient,
  type,
  subject,
  html,
  text,
  idempotencyKey,
}) {
  const email = String(recipient || "").trim();
  if (!isValidEmail(email)) {
    console.warn(`Skipping ${type}: recipient email is missing or invalid.`);
    return { sent: false, skipped: true };
  }

  const attempt = await recordEmailAttempt(db, {
    organizationId,
    recipient: email,
    type,
    title: safeSubject(subject),
    idempotencyKey,
  });
  if (attempt.duplicate) return { sent: false, duplicate: true };
  if (attempt.failed) return { sent: false, logged: false };

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.ALERT_FROM_EMAIL;
  const fromName = String(process.env.EMAIL_FROM_NAME || "Pointers").replace(/[<>]/g, "").trim();
  if (!apiKey || !isValidEmail(fromEmail)) {
    const reason = !apiKey
      ? "RESEND_API_KEY is not configured."
      : "ALERT_FROM_EMAIL is missing or invalid.";
    await updateEmailLog(db, attempt.record, {
      delivery_status: "failed",
      failure_reason: reason,
    }, attempt.key);
    console.error(`${type} email was not sent: ${reason}`);
    return { sent: false, logged: true };
  }

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [email],
        subject: safeSubject(subject),
        html,
        text,
      }),
    });
    if (!response.ok) throw new Error(await responseMessage(response));
    await updateEmailLog(db, attempt.record, {
      delivery_status: "sent",
      sent_at: new Date().toISOString(),
      failure_reason: "",
    }, attempt.key);
    return { sent: true };
  } catch (error) {
    const reason = error?.message || "Email delivery failed.";
    await updateEmailLog(db, attempt.record, {
      delivery_status: "failed",
      failure_reason: reason.slice(0, 500),
    }, attempt.key);
    console.error(`${type} email delivery failed for ticket notification.`, error);
    return { sent: false, logged: true };
  }
}

export function sendTicketAssignmentEmail(db, {
  org,
  ticket,
  locationName,
  ownerEmail = ticket.owner_email,
  ownerName = ticket.owner_name,
  assignedAt = ticket.assigned_at || ticket.created_at,
}) {
  return safelySend("ticket assignment", async () => {
    if (!isValidEmail(ownerEmail)) return { sent: false, skipped: true };
    const name = await findRecipientName(db.asServiceRole, org.id, ownerEmail, ownerName);
    const template = ticketAssignedEmail({
      employeeName: name,
      ticket,
      locationName,
      assignedAt,
      organization: org.name,
    });
    return sendNotificationEmail(db, {
      organizationId: org.id,
      recipient: ownerEmail,
      type: "ticket_assigned_email",
      subject: template.subject,
      html: template.html,
      text: template.text,
      idempotencyKey: `ticket-assigned:${ticket.id}:${assignedAt || "created"}`,
    });
  });
}

export function sendCustomerTicketConfirmation(db, { org, ticket, feedback, locationName }) {
  return safelySend("customer confirmation", async () => {
    const email = feedback?.is_anonymous ? "" : feedback?.submitter_email;
    if (!isValidEmail(email)) return { sent: false, skipped: true };
    const template = customerFeedbackConfirmationEmail({
      customerName: feedback.submitter_name || "Customer",
      ticket,
      locationName,
      issueSummary: ticket.title || ticket.category,
      submittedAt: feedback.submitted_at,
      organization: org.name,
    });
    return sendNotificationEmail(db, {
      organizationId: org.id,
      recipient: email,
      type: "customer_ticket_confirmation_email",
      subject: template.subject,
      html: template.html,
      text: template.text,
      idempotencyKey: `customer-ticket-confirmation:${ticket.id}`,
    });
  });
}

export async function sendTicketCreatedEmails(db, { org, ticket, feedback, location }) {
  const results = await Promise.all([
    sendTicketAssignmentEmail(db, {
      org,
      ticket,
      locationName: location?.name || "—",
    }),
    sendCustomerTicketConfirmation(db, {
      org,
      ticket,
      feedback,
      locationName: location?.name || "—",
    }),
  ]);
  return results;
}

export function sendTicketEscalationEmail(db, {
  org,
  ticket,
  recipient,
  level,
  reason,
  escalationDate,
  status = "Escalated",
}) {
  return safelySend("ticket escalation", async () => {
    if (["Resolved", "Verified", "Closed"].includes(ticket.status)) {
      return { sent: false, skipped: true };
    }
    if (level < 2) return { sent: false, skipped: true };

    const sr = db.asServiceRole;
    const [location, memberships] = await Promise.all([
      ticket.location_id ? sr.entities.Location.get(ticket.location_id).catch(() => null) : null,
      sr.entities.Membership.filter({
        organization_id: org.id,
        status: "active",
      }).catch((error) => {
        console.error("Could not resolve escalation recipient name.", error);
        return [];
      }),
    ]);
    const member = memberships.find((item) => item.user_email?.toLowerCase() === recipient.toLowerCase());
    const name = member?.full_name || "Management";
    const history = (ticket.history || [])
      .slice(-5)
      .map((item) => [item.at ? new Date(item.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "", item.action, item.note].filter(Boolean).join(" — "))
      .filter(Boolean);
    const previousActions = [
      ...history,
      reason ? `Escalation reason: ${reason}` : "",
    ].filter(Boolean);
    const template = ticketEscalatedEmail({
      officialName: name,
      ticket: { ...ticket, status },
      locationName: location?.name || "—",
      escalationDate,
      previousActions: previousActions.length ? previousActions.join("; ") : "No previous actions recorded.",
      organization: org.name,
    });
    return sendNotificationEmail(db, {
      organizationId: org.id,
      recipient,
      type: "ticket_escalated_email",
      subject: template.subject,
      html: template.html,
      text: template.text,
      idempotencyKey: `ticket-escalated:L${level}:${ticket.id}`,
    });
  });
}

export async function sendEscalationEmails(db, { org, ticket, level, targets, reason, escalationDate }) {
  if (["Resolved", "Verified", "Closed"].includes(ticket.status)) return [];
  const recipients = level === 2
    ? [targets?.l2?.areaManager, ...(targets?.l2?.centralDepartmentLead || [])]
    : level === 3
    ? [targets?.l3?.regionalHead, ...(targets?.l3?.organizationAdmin || [])]
    : [];
  const unique = [...new Set(recipients.filter(isValidEmail).map((email) => email.trim().toLowerCase()))];
  return Promise.all(unique.map((recipient) =>
    sendTicketEscalationEmail(db, { org, ticket, recipient, level, reason, escalationDate })
  ));
}
