import { Resend } from "resend";
import { formatAppDate } from "./date";
import { sanitizeHeaderValue } from "./security";
import { ingestWebContactToMailbox, sendDomainEmail } from "./mail-service";

/**
 * Authoritative Transactional & Contact Email Dispatcher for MommyScans (vnrscans.com).
 *
 * Primary transport: Cloudflare Email Service via `vnrscans-mail-edge` (`*@vnrscans.com`,
 * SPF + RSA-2048 DKIM + p=reject DMARC).
 * Secondary fallback: Resend API if RESEND_API_KEY is configured.
 */

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const OWNER_EMAIL =
  process.env.OWNER_EMAIL || process.env.CONTACT_EMAIL || "bbvnr610@proton.me";
const DEFAULT_FROM_MAILBOX = "noreply@vnrscans.com";

let resend: Resend | null = null;

function getResend() {
  if (!RESEND_API_KEY) return null;
  if (!resend) {
    resend = new Resend(RESEND_API_KEY);
  }
  return resend;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000);
}

function extractDomainMailbox(from?: string): string {
  if (!from) return DEFAULT_FROM_MAILBOX;
  const angle = from.match(/<([^>]+)>/);
  const candidate = (angle ? angle[1] : from).trim().toLowerCase();
  return candidate.endsWith("@vnrscans.com") ? candidate : DEFAULT_FROM_MAILBOX;
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
  from,
  replyTo,
}: SendEmailOptions) {
  const recipients = Array.isArray(to) ? to : [to];
  const fromMailbox = extractDomainMailbox(from);

  // 1. Primary: Native @vnrscans.com Cloudflare Email Service
  if (process.env.MAIL_WORKER_SECRET) {
    const domainRes = await sendDomainEmail({
      fromAddress: fromMailbox,
      to: recipients,
      subject,
      htmlBody: html,
      textBody: text || stripHtml(html),
      replyTo: replyTo || null,
      appendSignature: false,
    });
    if (domainRes.ok) {
      return {
        success: true,
        id: domainRes.providerMessageId || domainRes.messageId,
      };
    }
    console.warn("[email] Cloudflare domain send warning:", domainRes.error);
  }

  // 2. Fallback: Resend API if configured
  const client = getResend();
  if (!client) {
    return {
      success: false,
      error: "Email service not configured",
    };
  }

  try {
    const result = await client.emails.send({
      from: from || `MommyScans <${DEFAULT_FROM_MAILBOX}>`,
      to: recipients,
      subject: sanitizeHeaderValue(subject, 200),
      html,
      text: text || stripHtml(html),
      ...(replyTo ? { replyTo: sanitizeHeaderValue(replyTo, 254) } : {}),
    });

    if (result.error) {
      return { success: false, error: result.error.message || "Failed to send email" };
    }

    return { success: true, id: result.data?.id };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unexpected email error" };
  }
}

export async function sendNewUserNotification(params: {
  email: string;
  username?: string | null;
  userId: string;
  createdAt?: string;
}) {
  const { email, username, userId, createdAt } = params;
  const subject = sanitizeHeaderValue(`New user registered: ${username || email}`, 180);

  const html = `
    <div style="font-family: system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111;">
      <h2 style="margin:0 0 16px;">New User Registration</h2>
      <table style="width:100%; border-collapse: collapse; font-size:14px;">
        <tr>
          <td style="padding:8px 0; font-weight:600; width:120px;">Username</td>
          <td style="padding:8px 0;">${escapeHtml(username || "(none provided)")}</td>
        </tr>
        <tr>
          <td style="padding:8px 0; font-weight:600;">Email</td>
          <td style="padding:8px 0;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td>
        </tr>
        <tr>
          <td style="padding:8px 0; font-weight:600;">User ID</td>
          <td style="padding:8px 0; font-family:monospace; font-size:12px;">${escapeHtml(userId)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0; font-weight:600;">Registered</td>
          <td style="padding:8px 0;">${createdAt ? formatAppDate(createdAt) : "just now"}</td>
        </tr>
      </table>
      <p style="margin-top:24px; font-size:13px; color:#555;">
        View in <a href="https://admin.vnrscans.com/community">MommyScans Studio</a>.
      </p>
    </div>
  `;

  return sendEmail({
    from: "noreply@vnrscans.com",
    to: OWNER_EMAIL,
    subject,
    html,
  });
}

export async function sendContactFormEmail(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
  inquiryType?: string;
  contactNo?: string;
}) {
  const { name, email, subject: inquirySubject, message, inquiryType } = params;
  const contactNo =
    params.contactNo ||
    `CT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  // 1. Ingest directly into support@vnrscans.com / dmca@vnrscans.com / creator@vnrscans.com on mail.vnrscans.com
  const ingested = await ingestWebContactToMailbox({
    name,
    email,
    subject: inquirySubject,
    message,
    inquiryType,
    contactNo,
  }).catch(() => ({ ok: false, threadId: undefined, targetMailbox: "support@vnrscans.com" }));

  // 2. Send automatic receipt confirmation from the matched @vnrscans.com mailbox to the submitter
  const replyMailbox = ingested.targetMailbox || "support@vnrscans.com";
  const category = inquiryType || inquirySubject;
  const receiptSubject = sanitizeHeaderValue(
    `[${contactNo}] We received your MommyScans inquiry — ${category}`,
    180
  );

  const receiptHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color:#111827;">
      <h2 style="margin:0 0 12px 0; font-size:18px;">Inquiry Received (${escapeHtml(contactNo)})</h2>
      <p style="font-size:14px; line-height:1.6; color:#374151;">
        Hello ${escapeHtml(name)},<br><br>
        Your message has been routed to <strong>${escapeHtml(replyMailbox)}</strong>. You can reply directly to this email at any time to add details to ticket <code>${escapeHtml(contactNo)}</code>.
      </p>
      <div style="margin:16px 0; padding:14px 16px; border-radius:8px; background:#f9fafb; border:1px solid #e5e7eb; font-size:13.5px; white-space:pre-wrap; color:#1f2937;">${escapeHtml(message)}</div>
      <p style="margin-top:20px; font-size:12px; color:#6b7280;">
        MommyScans · <a href="https://vnrscans.com" style="color:#e11d48; text-decoration:none;">vnrscans.com</a>
      </p>
    </div>
  `;

  if (process.env.MAIL_WORKER_SECRET) {
    const sent = await sendDomainEmail({
      fromAddress: replyMailbox,
      to: [{ email, name }],
      subject: receiptSubject,
      htmlBody: receiptHtml,
      replyTo: replyMailbox,
      threadId: ingested.threadId || null,
      appendSignature: true,
    });
    if (sent.ok || ingested.ok) {
      return {
        success: true,
        id: sent.providerMessageId || ingested.threadId || contactNo,
      };
    }
  }

  if (ingested.ok) {
    return { success: true, id: ingested.threadId || contactNo };
  }

  return sendEmail({
    from: replyMailbox,
    to: OWNER_EMAIL,
    subject: sanitizeHeaderValue(`[Contact] ${category}`, 180),
    html: receiptHtml,
    replyTo: email,
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
