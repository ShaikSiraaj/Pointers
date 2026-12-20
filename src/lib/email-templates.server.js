function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emailFrame({ heading, greeting, introduction, details, closing, extra = "" }) {
  const rows = details.map(([label, value, highlight = false]) => `
    <tr>
      <td style="padding:12px 14px;border-bottom:1px solid #e8edf2;color:#64748b;font-size:13px;width:36%;vertical-align:top">${escapeHtml(label)}</td>
      <td style="padding:12px 14px;border-bottom:1px solid #e8edf2;color:${highlight ? "#b45309" : "#172033"};font-size:13px;font-weight:${highlight ? "700" : "500"};vertical-align:top;word-break:break-word">${escapeHtml(value || "Not recorded")}</td>
    </tr>`).join("");

  return `
  <!doctype html>
  <html lang="en">
    <head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta charset="utf-8"></head>
    <body style="margin:0;padding:24px 12px;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#172033">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
        <tr><td style="padding:22px 28px;background:#12304a;color:#ffffff">
          <div style="font-size:12px;letter-spacing:2px;font-weight:700;color:#b8d7e8">POINTERS</div>
          <div style="margin-top:8px;font-size:21px;line-height:1.35;font-weight:700">${escapeHtml(heading)}</div>
        </td></tr>
        <tr><td style="padding:26px 28px 12px;font-size:14px;line-height:1.7">
          <p style="margin:0 0 12px">Dear ${escapeHtml(greeting)},</p>
          <p style="margin:0">${escapeHtml(introduction)}</p>
        </td></tr>
        <tr><td style="padding:12px 20px 20px">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e8edf2;border-radius:8px;border-collapse:separate;border-spacing:0;overflow:hidden">
            ${rows}
          </table>
        </td></tr>
        ${extra ? `<tr><td style="padding:0 28px 18px;font-size:14px;line-height:1.7">${extra}</td></tr>` : ""}
        <tr><td style="padding:0 28px 26px;font-size:14px;line-height:1.7">
          <p style="margin:0 0 16px">${escapeHtml(closing)}</p>
          <p style="margin:0">Regards,<br><strong>Pointers – Retail Feedback Management System</strong></p>
        </td></tr>
        <tr><td style="padding:15px 28px;background:#f8fafc;border-top:1px solid #e8edf2;color:#64748b;font-size:11px;line-height:1.5">
          This is an automated notification from the Pointers Retail Feedback Management System.
        </td></tr>
      </table>
    </body>
  </html>`;
}

function makePlainText({ heading, greeting, introduction, details, closing, extra = "" }) {
  const lines = details.map(([label, value]) => `${label}: ${value || "Not recorded"}`);
  return [
    heading,
    "",
    `Dear ${greeting},`,
    "",
    introduction,
    "",
    ...lines,
    ...(extra ? ["", extra] : []),
    "",
    closing,
    "",
    "Regards,",
    "Pointers – Retail Feedback Management System",
  ].join("\n");
}

function renderEmail(content) {
  return {
    subject: content.subject,
    html: emailFrame(content),
    text: makePlainText(content),
  };
}

export function renderEmployeeAssignmentEmail(ticket) {
  const content = {
    subject: `New Support Ticket Assigned – Ticket #${ticket.ticketNumber}`,
    heading: "A support ticket has been assigned to you",
    greeting: ticket.employeeName || "there",
    introduction: "A new customer issue has been registered in the Pointers system and assigned to you for resolution.",
    details: [
      ["Ticket ID", ticket.ticketNumber, true],
      ["Store Name", ticket.storeName],
      ["Issue Category", ticket.category],
      ["Customer Feedback / Issue Description", ticket.description],
      ["Priority", ticket.priority, true],
      ["Assigned Date", ticket.assignedDate],
      ["Resolution Due Date", ticket.dueDate],
      ["Current Status", ticket.status, true],
    ],
    closing: "Please review the issue and take the necessary action within the specified timeframe. Thank you for your attention and cooperation.",
  };
  return renderEmail(content);
}

export function renderCustomerConfirmationEmail(ticket) {
  const content = {
    subject: `Your Feedback Has Been Registered – Ticket #${ticket.ticketNumber}`,
    heading: "Your feedback has been registered",
    greeting: ticket.customerName || "Customer",
    introduction: "Thank you for sharing your valuable feedback. It has been reviewed and registered as a support ticket in our Pointers system.",
    details: [
      ["Ticket ID", ticket.ticketNumber, true],
      ["Store Name", ticket.storeName],
      ["Issue Summary", ticket.summary],
      ["Submission Date", ticket.submissionDate],
      ["Current Status", ticket.status, true],
    ],
    closing: "Our concerned team has been notified and will work towards resolving your concern. We appreciate your patience and the opportunity to improve our services.",
    extra: `<p style="margin:0">Thank you for choosing us.</p>`,
  };
  return renderEmail(content);
}

export function renderCustomerResolutionEmail(ticket) {
  const content = {
    subject: `Your Concern Has Been Resolved – Ticket #${ticket.ticketNumber}`,
    heading: "Your concern has been resolved",
    greeting: ticket.customerName || "Customer",
    introduction: "The team has completed work on your feedback. Here are the resolution details.",
    details: [
      ["Ticket ID", ticket.ticketNumber, true],
      ["Store Name", ticket.storeName],
      ["Issue Summary", ticket.summary],
      ["Resolution Notes", ticket.resolutionNotes],
      ["Resolved Date", ticket.resolvedDate],
    ],
    closing: "Thank you for giving us the opportunity to address your concern.",
  };
  return renderEmail(content);
}

export function renderEscalationEmail(ticket) {
  const actions = ticket.previousActions?.length
    ? ticket.previousActions.map((action) => `<li style="margin:0 0 6px">${escapeHtml(action)}</li>`).join("")
    : "<li>No previous actions recorded.</li>";
  const content = {
    subject: `URGENT: Unresolved Customer Issue Escalated – Ticket #${ticket.ticketNumber}`,
    heading: "Unresolved issue escalated for your attention",
    greeting: ticket.officialName || "Management Team",
    introduction: "This issue remains unresolved and has been escalated for your intervention despite being assigned to the concerned employee.",
    details: [
      ["Ticket ID", ticket.ticketNumber, true],
      ["Store Name", ticket.storeName],
      ["Responsible Employee", ticket.employeeName],
      ["Issue Category", ticket.category],
      ["Customer Feedback / Issue Description", ticket.description],
      ["Priority", ticket.priority, true],
      ["Original Due Date", ticket.originalDueDate],
      ["Current Status", ticket.status, true],
      ["Escalation Date", ticket.escalationDate],
    ],
    closing: "Please review this matter, investigate the reason for the delay, and take the necessary action to ensure timely resolution. Your immediate attention would be appreciated.",
    extra: `<p style="margin:0 0 8px;font-weight:700">Previous actions taken</p><ul style="margin:0;padding-left:20px">${actions}</ul>`,
  };
  return renderEmail(content);
}
