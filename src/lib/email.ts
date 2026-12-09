import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { normalizeEmail } from "./email-policy";

const APP_NAME = process.env.APP_NAME || "Raccoon Inc.";
const APP_URL = process.env.APP_URL || "http://127.0.0.1:3000";

export type EmailAttachment = {
  filename: string;
  content: Buffer;
  cid?: string;
  contentType?: string;
};

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
};

let transporter: Transporter | null | undefined;

function getTransporter() {
  if (transporter !== undefined) return transporter;
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    transporter = null;
    return transporter;
  }
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
  return transporter;
}

export function brandedEmailHtml(title: string, body: string, cta?: { label: string; href: string }) {
  const button = cta
    ? `<p style="margin:28px 0 8px"><a href="${cta.href}" style="display:inline-block;background:#0f766e;color:#fff;text-decoration:none;padding:12px 18px;border-radius:999px;font-weight:600">${cta.label}</a></p>`
    : "";
  return `<!doctype html>
<html><body style="margin:0;background:#f5f7fb;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#172033">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fb;padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #e6eaf0;border-radius:20px;padding:28px 28px 24px">
        <tr><td>
          <p style="margin:0 0 18px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#0f766e;font-weight:700">${APP_NAME}</p>
          <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${title}</h1>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#475569">${body}</p>
          ${button}
          <p style="margin:24px 0 0;font-size:12px;color:#94a3b8">${APP_URL}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export function smtpIsConfigured() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  return Boolean(host && user && pass);
}

export async function sendEmail(message: EmailMessage) {
  const recipient = normalizeEmail(message.to);
  if (!recipient) throw new Error("A valid recipient email address is required.");
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || `${APP_NAME} <notifications@raccoon.com>`;
  const mail = {
    from,
    to: recipient,
    subject: message.subject,
    text: message.text,
    html: message.html ?? brandedEmailHtml(message.subject, message.text),
    attachments: message.attachments,
  };
  const transport = getTransporter();
  if (!transport) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email delivery is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.");
    }
    console.info(`[raccoon:email:dev] To: ${mail.to} | ${mail.subject}\n${mail.text}`);
    return { delivered: false as const, mode: "log" as const };
  }
  await transport.sendMail(mail);
  return { delivered: true as const, mode: "smtp" as const };
}

export async function sendUserEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  cta?: { label: string; href: string };
  attachments?: EmailAttachment[];
}) {
  return sendEmail({
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html ?? brandedEmailHtml(input.subject, input.text, input.cta),
    attachments: input.attachments,
  });
}
