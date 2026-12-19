function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeText(value, fallback = "—") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return safeText(value);
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function detailsTable(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:20px 0">${rows
    .map(
      ([label, value], index) =>
        `<tr style="background:${index % 2 ? "#f8fafc" : "#ffffff"}"><td style="padding:11px 12px;border:1px solid #e2e8f0;color:#64748b;font-size:13px;width:34%">${escapeHtml(label)}</td><td style="padding:11px 12px;border:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:600;word-break:break-word">${escapeHtml(safeText(value))}</td></tr>`
    )
    .join("")}</table>`;
}

function layout({ heading, greeting, paragraphs, rows, closing, organization }) {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"></head><body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden"><tr><td style="padding:22px 28px;background:#172554;color:#ffffff"><div style="font-size:12px;letter-spacing:1.5px;font-weight:700;color:#bfdbfe">POINTERS</div><div style="margin-top:7px;font-size:20px;line-height:1.35;font-weight:700">${escapeHtml(heading)}</div></td></tr><tr><td style="padding:26px 28px;font-size:14px;line-height:1.65"><p style="margin:0 0 16px">Dear ${escapeHtml(greeting)},</p>${paragraphs.map((paragraph) => `<p style="margin:0 0 14px">${escapeHtml(paragraph)}</p>`).join("")}${detailsTable(rows)}<p style="margin:18px 0 0">${escapeHtml(closing).replace(/\n/g, "<br>")}</p></td></tr><tr><td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;color:#64748b;font-size:11px;line-height:1.5">Pointers — Retail Feedback and Issue Management System<br>${escapeHtml(organization)}</td></tr></table></td></tr></table></body></html>`;
  const text = [
    `POINTERS — ${heading}`,
    "",
    `Dear ${greeting},`,
    "",
    ...paragraphs,
    "",
    ...rows.map(([label, value]) => `${label}: ${safeText(value)}`),
    "",
    closing,
    "",
    "Pointers — Retail Feedback and Issue Management System",
    organization,
  ].join("\n");
  return { html, text };
}

function ticketNumber(ticket) {
  return safeText(ticket.ticket_number || ticket.id);
}

function priority(ticket) {
  return ticket.priority_score !== undefined && ticket.priority_score !== null
    ? `${safeText(ticket.severity)} (${ticket.priority_score})`
    : safeText(ticket.severity);
}

export function ticketAssignedEmail({ employeeName, ticket, locationName, assignedAt, organization }) {
  const id = ticketNumber(ticket);
  return {
    subject: `New Support Ticket Assigned – Ticket #${id}`,
    ...layout({
      heading: "A new support ticket is assigned to you",
      greeting: employeeName,
      paragraphs: [
        "A new customer issue has been registered in the Pointers system and assigned to you for resolution.",
        "Please review the issue and take the necessary action within the specified timeframe.",
      ],
      rows: [
        ["Ticket ID", id],
        ["Store Name", locationName],
        ["Issue Category", ticket.category],
        ["Customer Feedback / Issue Description", ticket.description],
        ["Priority", priority(ticket)],
        ["Assigned Date", formatDate(assignedAt || ticket.assigned_at || ticket.created_at)],
        ["Resolution Due Date", formatDate(ticket.due_date)],
        ["Current Status", ticket.status],
      ],
      closing: "Thank you for your attention and cooperation.\n\nRegards,\nPointers – Retail Feedback Management System",
      organization,
    }),
  };
}

export function customerFeedbackConfirmationEmail({
  customerName,
  ticket,
  locationName,
  issueSummary,
  submittedAt,
  organization,
}) {
  const id = ticketNumber(ticket);
  return {
    subject: `Your Feedback Has Been Registered – Ticket #${id}`,
    ...layout({
      heading: "Your feedback has been registered",
      greeting: customerName,
      paragraphs: [
        "Thank you for sharing your valuable feedback with us.",
        "Your feedback has been reviewed and registered as a support ticket in our Pointers system.",
        "Our concerned team has been notified and will work towards resolving your concern.",
        "We appreciate your patience and the opportunity to improve our services.",
      ],
      rows: [
        ["Ticket ID", id],
        ["Store Name", locationName],
        ["Issue Summary", issueSummary || ticket.title || ticket.category],
        ["Submission Date", formatDate(submittedAt)],
        ["Current Status", ticket.status],
      ],
      closing: "Thank you for choosing us.\n\nWarm regards,\nCustomer Support Team\nPointers – Retail Feedback Management System",
      organization,
    }),
  };
}

export function ticketEscalatedEmail({
  officialName,
  ticket,
  locationName,
  escalationDate,
  previousActions,
  organization,
}) {
  const id = ticketNumber(ticket);
  return {
    subject: `URGENT: Unresolved Customer Issue Escalated – Ticket #${id}`,
    ...layout({
      heading: "Unresolved customer issue escalated",
      greeting: officialName,
      paragraphs: [
        "This is to bring to your attention that the following customer issue remains unresolved and has been escalated for your intervention.",
        "Despite being assigned to the concerned employee, the issue has not been resolved within the expected timeframe.",
      ],
      rows: [
        ["Ticket ID", id],
        ["Store Name", locationName],
        ["Responsible Employee", ticket.owner_name || ticket.owner_email],
        ["Issue Category", ticket.category],
        ["Customer Feedback / Issue Description", ticket.description],
        ["Priority", priority(ticket)],
        ["Original Due Date", formatDate(ticket.due_date)],
        ["Current Status", ticket.status],
        ["Escalation Date", formatDate(escalationDate)],
        ["Previous Actions Taken", previousActions],
      ],
      closing: "Required action: Please review this matter, investigate the reason for the delay, and take the necessary action to ensure timely resolution. Your immediate attention would be appreciated.\n\nThank you.\n\nRegards,\nPointers – Management Notification System",
      organization,
    }),
  };
}
