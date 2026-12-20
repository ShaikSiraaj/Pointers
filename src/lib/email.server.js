import nodemailer from "nodemailer";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let cachedTransport;
let cachedConfigKey;

export function isValidEmail(value) {
  const email = String(value || "").trim();
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

function getTransport() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT);
  const username = process.env.SMTP_USERNAME?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.EMAIL_FROM?.trim();

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !isValidEmail(from)) {
    throw new Error("SMTP_HOST, a valid SMTP_PORT, and a valid EMAIL_FROM are required to send email.");
  }
  if (Boolean(username) !== Boolean(password)) {
    throw new Error("Configure both SMTP_USERNAME and SMTP_PASSWORD, or leave both empty.");
  }

  const configKey = JSON.stringify([host, port, username, password]);
  if (cachedTransport && cachedConfigKey === configKey) return cachedTransport;

  cachedConfigKey = configKey;
  cachedTransport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    ...(username && password ? { auth: { user: username, pass: password } } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  return cachedTransport;
}

export async function sendEmail({ to, subject, html, text, fromEmail, fromName }) {
  if (!isValidEmail(to)) throw new Error("A valid recipient email address is required.");
  const from = String(fromEmail || process.env.EMAIL_FROM || "").trim();
  if (!isValidEmail(from)) throw new Error("A valid sender email address is required.");
  const senderName = String(fromName || (fromEmail ? from : process.env.EMAIL_FROM_NAME) || "Pointers – Retail Feedback Management System").trim();
  return getTransport().sendMail({
    from: { name: senderName, address: from },
    to,
    subject,
    html,
    text,
  });
}
