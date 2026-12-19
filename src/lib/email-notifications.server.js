import { isValidEmail, sendEmail } from "./email.server.js";
import {
  renderCustomerConfirmationEmail,
  renderCustomerResolutionEmail,
  renderEmployeeAssignmentEmail,
  renderEscalationEmail,
} from "./email-templates.server.js";

const RESOLVED_STATUSES = new Set(["Resolved", "Verified", "Closed"]);

function safeFailureReason(error) {
  if (error?.code) return `Email delivery failed (${String(error.code).slice(0, 40)}).`;
  if (/^(SMTP_|Configure both|A valid EMAIL_FROM)/.test(error?.message || "")) return error.message.slice(0, 200);
  return "Email delivery failed.";
}

export async function sendLoggedEmail(db, {
  organizationId,
  recipient,
  type,
  subject,
  html,
  text,
  fromEmail,
  fromName,
  idempotencyKey,
  link,
  severity = "info",
  deliver = sendEmail,
}) {
  const email = String(recipient || "").trim();
  if (!isValidEmail(email)) {
    console.warn("Email notification skipped because the recipient address is missing or invalid.", { type });
    return false;
  }

  const notificationFields = {
    organization_id: organizationId,
    user_email: email,
    type: `email_${type}`,
    title: subject,
    message: `Email delivery attempt for ${String(idempotencyKey || "unknown").split(":").slice(1, 3).join(":")}.`,
    link: link || "",
    read: false,
    severity,
    channel: "email",
    delivery_status: "pending",
    attempt_count: 1,
    idempotency_key: idempotencyKey,
  };
  let notification;
  try {
    notification = await db.asServiceRole.entities.Notification.create(notificationFields);
  } catch (error) {
    if (error?.code === "23505") {
      console.info("Duplicate email notification skipped.", { type, idempotencyKey });
      return false;
    }
    console.error("Could not record email notification attempt.", { type, idempotencyKey, error });
    return false;
  }

  try {
    await deliver({ to: email, subject, html, text, fromEmail, fromName });
  } catch (error) {
    const failureReason = safeFailureReason(error);
    try {
      await db.asServiceRole.entities.Notification.update(notification.id, {
        delivery_status: "failed",
        failure_reason: failureReason,
      });
    } catch (logError) {
      console.error("Could not record email delivery failure.", { type, notificationId: notification.id, error: logError });
    }
    console.error("Email notification delivery failed.", { type, notificationId: notification.id, failureReason });
    return false;
  }

  try {
    await db.asServiceRole.entities.Notification.update(notification.id, {
      delivery_status: "sent",
      failure_reason: "",
      sent_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Email was delivered but its success could not be recorded.", {
      type,
      notificationId: notification.id,
      error,
    });
  }
  console.info("Email notification sent.", { type, notificationId: notification.id });
  return true;
}

async function findMembershipByEmail(db, organizationId, email) {
  if (!email) return null;
  try {
    const matches = await db.asServiceRole.entities.Membership.filter({
      organization_id: organizationId,
      user_email: email,
      status: "active",
    }, { limit: 1 });
    return matches[0] || null;
  } catch (error) {
    console.error("Could not look up an email recipient's membership.", { organizationId, error });
    return null;
  }
}

async function findLocation(db, locationId) {
  if (!locationId) return null;
  try {
    return await db.asServiceRole.entities.Location.get(locationId);
  } catch (error) {
    console.error("Could not load a ticket location for email.", { locationId, error });
    return null;
  }
}

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Not recorded";
}

function ticketDetails(ticket, location) {
  return {
    ticketNumber: ticket.ticket_number || ticket.id,
    storeName: location?.name || "Not specified",
    category: ticket.category || ticket.title || "Not specified",
    description: ticket.description || "Not provided",
    priority: ticket.severity || "Not specified",
    dueDate: formatDate(ticket.due_date),
    originalDueDate: formatDate(ticket.original_due_date || ticket.due_date),
    status: ticket.status || "Not specified",
  };
}

export async function sendTicketCreatedEmails(db, {
  org,
  ticket,
  feedback,
  fromEmail,
  fromName,
}, { deliver = sendEmail } = {}) {
  try {
    const location = await findLocation(db, ticket.location_id);
    const details = ticketDetails(ticket, location);
    const sends = [];
    const ownerEmail = String(ticket.owner_email || "").trim();

    if (ownerEmail) {
      const membership = await findMembershipByEmail(db, org.id, ownerEmail);
      const storedName = typeof ticket.owner_name === "string" &&
        ticket.owner_name.toLowerCase() !== ownerEmail.toLowerCase()
        ? ticket.owner_name
        : "";
      const email = renderEmployeeAssignmentEmail({
        ...details,
        employeeName: membership?.full_name || storedName || "there",
        assignedDate: formatDate(ticket.assigned_at || ticket.created_at || ticket.created_date),
      });
      sends.push(sendLoggedEmail(db, {
        organizationId: org.id,
        recipient: ownerEmail,
        type: "ticket_assigned",
        ...email,
        idempotencyKey: `${org.id}:${ticket.id}:email:ticket_assigned`,
        link: `/tickets/${ticket.id}`,
        severity: ticket.severity === "Critical" ? "critical" : "info",
        fromEmail,
        fromName,
        deliver,
      }));
    } else {
      console.warn("Ticket assignment email skipped because the created ticket has no assigned employee.", {
        ticketId: ticket.id,
      });
    }

    const customerEmail = String(feedback?.submitter_email || "").trim();
    if (feedback && !feedback.is_anonymous && isValidEmail(customerEmail)) {
      const confirmation = renderCustomerConfirmationEmail({
        ...details,
        summary: feedback.summary || ticket.title || ticket.category || "Customer feedback",
        customerName: feedback.submitter_name || "Customer",
        submissionDate: formatDate(feedback.submitted_at || feedback.created_date),
      });
      sends.push(sendLoggedEmail(db, {
        organizationId: org.id,
        recipient: customerEmail,
        type: "feedback_confirmation",
        ...confirmation,
        idempotencyKey: `${org.id}:${ticket.id}:email:feedback_confirmation`,
        link: "",
        fromEmail,
        fromName,
        deliver,
      }));
    } else {
      console.info("Customer confirmation email skipped because feedback is anonymous or has no valid email.", {
        ticketId: ticket.id,
      });
    }

    return await Promise.all(sends);
  } catch (error) {
    console.error("Could not prepare ticket creation email notifications.", { ticketId: ticket?.id, error });
    return [];
  }
}

export async function sendCustomerResolutionEmail(db, {
  org,
  ticket,
  feedback,
  fromEmail,
  fromName,
}, { deliver = sendEmail } = {}) {
  const customerEmail = String(feedback?.submitter_email || "").trim();
  if (!feedback || feedback.is_anonymous || !isValidEmail(customerEmail)) {
    const reason = !feedback
      ? "No feedback record is linked to this ticket."
      : feedback.is_anonymous
        ? "Feedback was submitted anonymously."
        : "No valid submitter email is on file.";
    console.info("Customer resolution email skipped.", { ticketId: ticket.id, reason });
    return { status: "skipped", reason };
  }

  const location = await findLocation(db, ticket.location_id);
  const message = renderCustomerResolutionEmail({
    ...ticketDetails(ticket, location),
    customerName: feedback.submitter_name || "Customer",
    summary: feedback.summary || ticket.title || ticket.category || "Customer feedback",
    resolutionNotes: ticket.resolution_notes || "The team has completed its review.",
    resolvedDate: formatDate(ticket.resolution_date || ticket.updated_date),
  });
  const sent = await sendLoggedEmail(db, {
    organizationId: org.id,
    recipient: customerEmail,
    type: "feedback_resolved",
    ...message,
    idempotencyKey: `${org.id}:${ticket.id}:email:feedback_resolved`,
    link: "",
    severity: "success",
    fromEmail,
    fromName,
    deliver,
  });
  return sent
    ? { status: "sent" }
    : { status: "failed", reason: "Email delivery failed. Check the email notification log." };
}

export async function sendTicketEscalationEmails(db, {
  org,
  ticket,
  level,
  targets,
  reason,
  idempotencyKey,
  escalationDate,
  recipients: recipientOverride,
}, { deliver = sendEmail } = {}) {
  try {
    if (RESOLVED_STATUSES.has(ticket.status)) {
      console.info("Escalation email skipped for a resolved ticket.", { ticketId: ticket.id, level });
      return [];
    }

    const recipientGroups = recipientOverride || (level === 1
      ? [targets.l0?.branchManager, ...(targets.l0?.departmentOwner || [])]
      : level === 2
        ? [targets.l2?.areaManager, ...(targets.l2?.centralDepartmentLead || [])]
        : [targets.l3?.regionalHead, ...(targets.l3?.organizationAdmin || [])]);
    const recipients = [...new Set(recipientGroups.filter(Boolean))];
    if (!recipients.length) {
      console.warn("Escalation email skipped because no higher-official recipient is configured.", {
        ticketId: ticket.id,
        level,
      });
      return [];
    }

    const location = await findLocation(db, ticket.location_id);
    const details = ticketDetails(ticket, location);
    const history = Array.isArray(ticket.history) ? ticket.history : [];
    const previousActions = history.slice(-10).map((entry) => {
      const action = String(entry?.action || "").trim();
      const note = String(entry?.note || "").trim();
      return [action, note].filter(Boolean).join(" — ");
    }).filter(Boolean);
    const owner = await findMembershipByEmail(db, org.id, ticket.owner_email);
    const baseKey = idempotencyKey || `${org.id}:${ticket.id}:L${level}:manual`;

    return await Promise.all(recipients.map((recipient) => {
      const message = renderEscalationEmail({
        ...details,
        officialName: targets.names?.[recipient] || "Management Team",
        employeeName: owner?.full_name || ticket.owner_name || ticket.owner_email || "Unassigned",
        escalationDate: formatDate(escalationDate || ticket.escalated_at),
        previousActions: previousActions.length ? previousActions : [reason].filter(Boolean),
      });
      return sendLoggedEmail(db, {
        organizationId: org.id,
        recipient,
        type: `ticket_escalated_l${level}`,
        ...message,
        idempotencyKey: `${baseKey}:email:${recipient.toLowerCase()}`,
        link: `/tickets/${ticket.id}`,
        severity: "critical",
        deliver,
      });
    }));
  } catch (error) {
    console.error("Could not prepare escalation email notifications.", { ticketId: ticket?.id, level, error });
    return [];
  }
}
