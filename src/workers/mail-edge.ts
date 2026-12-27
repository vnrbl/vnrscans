/**
 * Dedicated Cloudflare Email Server Edge Worker for VNRScans / MommyScans (mail.vnrscans.com).
 *
 * Responsibilities:
 *  1. Outbound Domain Mail Relay (`POST /internal/send`):
 *     Dispatches SPF/DKIM/DMARC-authenticated `@vnrscans.com` emails (`creator@`, `support@`,
 *     `dmca@`, `noreply@`, and any dynamically created `@vnrscans.com` mailbox) via Cloudflare
 *     Email Service's native `send_email` binding (`env.EMAIL.send`).
 *  2. Inbound SMTP & MIME Delivery (`async email(message, env, ctx)`):
 *     Receives all incoming mail routed to `*@vnrscans.com`, enforces blocklist/suppression
 *     policies, validates active mailboxes in `public.domain_mailboxes`, parses RFC 5322 MIME
 *     with `postal-mime`, inspects cryptographic SPF/DKIM/DMARC headers, stores attachments
 *     in R2 (`vnrscans-media`), threads conversations into `public.mail_threads` +
 *     `public.mail_messages`, optionally forwards backup copies, and handles RFC 3834-safe
 *     auto-responders.
 */

/// <reference types="@cloudflare/workers-types" />
import PostalMime from "postal-mime";

interface EmailAddressObj {
  email: string;
  name: string;
}

interface OutboundAttachmentInput {
  content: string; // base64
  filename: string;
  type: string;
  disposition?: "attachment" | "inline";
  contentId?: string;
}

interface SendEmailBinding {
  send(message: {
    from: string | EmailAddressObj;
    to?: string | EmailAddressObj | Array<string | EmailAddressObj>;
    cc?: string | EmailAddressObj | Array<string | EmailAddressObj>;
    bcc?: string | EmailAddressObj | Array<string | EmailAddressObj>;
    replyTo?: string | EmailAddressObj;
    subject: string;
    html?: string;
    text?: string;
    headers?: Record<string, string>;
    attachments?: Array<{
      content: string;
      filename: string;
      type: string;
      disposition: "attachment" | "inline";
      contentId?: string;
    }>;
  }): Promise<{ messageId: string }>;
}

export interface MailEdgeEnv {
  EMAIL: SendEmailBinding;
  MEDIA: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  MAIL_WORKER_SECRET: string;
  MAIL_DOMAIN?: string;
}

const MAX_INBOUND_BYTES = 20 * 1024 * 1024; // 20 MiB
const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MiB
const NO_STORE = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  "X-Content-Type-Options": "nosniff",
};

async function verifyWorkerSecret(received: string | null, expected: string | undefined): Promise<boolean> {
  const cleanRec = (received || "").trim();
  const cleanExp = (expected || "").trim();
  if (!cleanRec || !cleanExp) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(cleanRec)),
    crypto.subtle.digest("SHA-256", enc.encode(cleanExp)),
  ]);
  const sc = crypto.subtle as SubtleCrypto & {
    timingSafeEqual(first: ArrayBuffer, second: ArrayBuffer): boolean;
  };
  return sc.timingSafeEqual(a, b);
}

function normalizeSubject(subject: string): string {
  return (subject || "")
    .replace(/^(?:\s*(?:re|fwd|fw)\s*(?:\[\d+\])?\s*:\s*)+/i, "")
    .trim()
    .toLowerCase()
    .slice(0, 180);
}

function sanitizeFilename(name: string): string {
  const clean = (name || "attachment.bin")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (clean || "attachment.bin").slice(0, 100);
}

function extractAddressOnly(raw: string): string {
  const trimmed = (raw || "").trim();
  const angle = trimmed.match(/<([^>]+)>/);
  return (angle ? angle[1] : trimmed).trim().toLowerCase();
}

function formatOutboundAddress(addr: string | { email: string; name?: string | null }): string | EmailAddressObj {
  if (typeof addr === "string") {
    return addr.trim();
  }
  const email = (addr.email || "").trim();
  const name = (addr.name || "").trim();
  if (name.length > 0) {
    return { email, name };
  }
  return email;
}

function parseAuthResults(authHeader: string): {
  spf: string;
  dkim: string;
  dmarc: string;
  verdict: "verified" | "neutral" | "warning" | "spoof_risk";
} {
  const h = (authHeader || "").toLowerCase();
  const matchToken = (key: string) => {
    const m = h.match(new RegExp(`\\b${key}=(pass|fail|softfail|neutral|temperror|permerror|none)\\b`, "i"));
    return m ? m[1].toLowerCase() : "none";
  };
  const spf = matchToken("spf");
  const dkim = matchToken("dkim");
  const dmarc = matchToken("dmarc");

  let verdict: "verified" | "neutral" | "warning" | "spoof_risk" = "neutral";
  if (dmarc === "fail" || spf === "fail" || dkim === "fail") {
    verdict = "spoof_risk";
  } else if (dmarc === "pass" || (spf === "pass" && dkim === "pass") || spf === "pass" || dkim === "pass") {
    verdict = "verified";
  } else if (spf === "softfail" || spf === "permerror" || dkim === "permerror") {
    verdict = "warning";
  }
  return { spf, dkim, dmarc, verdict };
}

function stripHtmlToSnippet(text: string | undefined, html: string | undefined): string {
  const base =
    text && text.trim().length > 0
      ? text
      : (html || "")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<[^>]+>/g, " ");
  return base.replace(/\s+/g, " ").trim().slice(0, 220);
}

async function supabaseRest(
  env: MailEdgeEnv,
  pathWithQuery: string,
  init: RequestInit = {}
): Promise<Response> {
  const cleanKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const cleanUrl = (env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const headers = new Headers(init.headers || {});
  headers.set("apikey", cleanKey);
  headers.set("Authorization", `Bearer ${cleanKey}`);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${cleanUrl}/rest/v1${pathWithQuery}`, {
    ...init,
    headers,
  });
}

function shouldSuppressAutoReply(headers: Headers, fromAddr: string): boolean {
  const autoSubmitted = (headers.get("auto-submitted") || "").toLowerCase();
  if (autoSubmitted && autoSubmitted !== "no") return true;
  const precedence = (headers.get("precedence") || "").toLowerCase();
  if (["bulk", "list", "junk", "auto_reply"].includes(precedence)) return true;
  if (headers.has("list-id") || headers.has("list-unsubscribe") || headers.has("x-autoreply")) {
    return true;
  }
  if (/(?:^|[._-])(noreply|no-reply|donotreply|mailer-daemon|postmaster|bounce)@/i.test(fromAddr)) {
    return true;
  }
  return false;
}

export default {
  async fetch(request: Request, env: MailEdgeEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (pathname === "/health" && (method === "GET" || method === "HEAD")) {
      return Response.json(
        {
          ok: true,
          service: "vnrscans-mail-edge",
          domain: env.MAIL_DOMAIN || "vnrscans.com",
          inboundRouting: "active",
          outboundBinding: Boolean(env.EMAIL),
          timestamp: new Date().toISOString(),
        },
        { headers: NO_STORE }
      );
    }

    // All /internal/* endpoints require constant-time verified X-Mail-Worker-Secret
    if (!pathname.startsWith("/internal/")) {
      return Response.json({ error: "Not found" }, { status: 404, headers: NO_STORE });
    }

    const authorized = await verifyWorkerSecret(
      request.headers.get("x-mail-worker-secret"),
      env.MAIL_WORKER_SECRET
    );
    if (!authorized) {
      return Response.json({ error: "Unauthorized edge relay request" }, { status: 401, headers: NO_STORE });
    }

    // 1. Outbound send relay via Cloudflare send_email binding
    if (pathname === "/internal/send" && method === "POST") {
      try {
        const body = (await request.json()) as {
          from: string | { email: string; name?: string | null };
          to: Array<string | { email: string; name?: string | null }>;
          cc?: Array<string | { email: string; name?: string | null }>;
          bcc?: Array<string | { email: string; name?: string | null }>;
          replyTo?: string | { email: string; name?: string | null };
          subject: string;
          html?: string;
          text?: string;
          headers?: Record<string, string>;
          attachments?: OutboundAttachmentInput[];
        };

        const allowedDomain = (env.MAIL_DOMAIN || "vnrscans.com").toLowerCase();
        const fromEmail =
          typeof body.from === "string"
            ? extractAddressOnly(body.from)
            : extractAddressOnly(body.from?.email || "");

        if (!fromEmail.endsWith(`@${allowedDomain}`)) {
          return Response.json(
            { ok: false, error: `Sender must belong to @${allowedDomain}` },
            { status: 400, headers: NO_STORE }
          );
        }

        const formattedTo = (body.to || []).map(formatOutboundAddress);
        const formattedCc = body.cc?.length ? body.cc.map(formatOutboundAddress) : undefined;
        const formattedBcc = body.bcc?.length ? body.bcc.map(formatOutboundAddress) : undefined;

        if (formattedTo.length === 0 && !formattedCc?.length && !formattedBcc?.length) {
          return Response.json(
            { ok: false, error: "At least one recipient is required" },
            { status: 400, headers: NO_STORE }
          );
        }

        const cleanHeaders: Record<string, string> = {};
        if (body.headers && typeof body.headers === "object") {
          for (const [k, v] of Object.entries(body.headers)) {
            if (
              k &&
              k.toLowerCase() !== "message-id" &&
              typeof v === "string" &&
              v.trim().length > 0
            ) {
              cleanHeaders[k] = v.replace(/[\r\n]+/g, " ").trim();
            }
          }
        }

        const formattedAttachments = body.attachments?.length
          ? body.attachments.map((att) => ({
              content: att.content,
              filename: sanitizeFilename(att.filename),
              type: att.type || "application/octet-stream",
              disposition: att.disposition === "inline" ? ("inline" as const) : ("attachment" as const),
              ...(att.contentId ? { contentId: att.contentId } : {}),
            }))
          : undefined;

        const sendPayload = {
          from: formatOutboundAddress(body.from),
          to: formattedTo.length === 1 ? formattedTo[0] : formattedTo,
          ...(formattedCc ? { cc: formattedCc.length === 1 ? formattedCc[0] : formattedCc } : {}),
          ...(formattedBcc ? { bcc: formattedBcc.length === 1 ? formattedBcc[0] : formattedBcc } : {}),
          ...(body.replyTo ? { replyTo: formatOutboundAddress(body.replyTo) } : {}),
          subject: (body.subject || "(no subject)").replace(/[\r\n]+/g, " ").trim(),
          ...(body.html ? { html: body.html } : {}),
          text: body.text || stripHtmlToSnippet(undefined, body.html) || " ",
          ...(Object.keys(cleanHeaders).length > 0 ? { headers: cleanHeaders } : {}),
          ...(formattedAttachments ? { attachments: formattedAttachments } : {}),
        };

        const res = await env.EMAIL.send(sendPayload);
        console.log(
          JSON.stringify({
            event: "outbound_email_sent",
            from: fromEmail,
            toCount: formattedTo.length,
            messageId: res.messageId,
          })
        );

        return Response.json(
          {
            ok: true,
            messageId: res.messageId,
          },
          { headers: NO_STORE }
        );
      } catch (err: any) {
        console.error(
          JSON.stringify({
            event: "outbound_email_error",
            code: err?.code || null,
            message: err?.message || String(err),
          })
        );
        return Response.json(
          {
            ok: false,
            code: err?.code || "SEND_FAILED",
            error: err?.message || "Failed to send outbound email",
          },
          { status: 502, headers: NO_STORE }
        );
      }
    }

    // 2. Store outbound attachment in R2
    if (pathname === "/internal/upload-attachment" && method === "POST") {
      const body = (await request.json()) as {
        filename: string;
        mimeType: string;
        base64: string;
      };
      const binaryStr = atob(body.base64 || "");
      if (binaryStr.length > MAX_ATTACHMENT_BYTES) {
        return Response.json({ ok: false, error: "Attachment exceeds 15 MiB" }, { status: 413, headers: NO_STORE });
      }
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
      const month = new Date().toISOString().slice(0, 7);
      const safeName = sanitizeFilename(body.filename);
      const key = `mail-attachments/${month}/${crypto.randomUUID()}-${safeName}`;
      await env.MEDIA.put(key, bytes, {
        httpMetadata: { contentType: body.mimeType || "application/octet-stream" },
      });
      return Response.json(
        { ok: true, storageKey: key, filename: safeName, size: bytes.byteLength },
        { headers: NO_STORE }
      );
    }

    // 3. Stream stored attachment from R2
    if (pathname === "/internal/attachment" && method === "GET") {
      const key = url.searchParams.get("key") || "";
      if (!key.startsWith("mail-attachments/") || key.includes("..") || key.includes("\\")) {
        return Response.json({ error: "Invalid attachment key" }, { status: 400, headers: NO_STORE });
      }
      const obj = await env.MEDIA.get(key);
      if (!obj) {
        return Response.json({ error: "Attachment not found" }, { status: 404, headers: NO_STORE });
      }
      const filename = sanitizeFilename(key.split("/").pop() || "attachment.bin");
      const headers = new Headers(NO_STORE);
      headers.set("Content-Type", obj.httpMetadata?.contentType || "application/octet-stream");
      headers.set("Content-Disposition", `attachment; filename="${filename}"`);
      headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
      return new Response(obj.body, { status: 200, headers });
    }

    return Response.json({ error: "Unknown endpoint" }, { status: 404, headers: NO_STORE });
  },

  async email(message: ForwardableEmailMessage, env: MailEdgeEnv, ctx: ExecutionContext): Promise<void> {
    const rcptTo = extractAddressOnly(message.to);
    const envelopeFrom = extractAddressOnly(message.from);

    if (message.rawSize > MAX_INBOUND_BYTES) {
      message.setReject("552 5.3.4 Message exceeds maximum allowed size (20 MiB)");
      return;
    }

    // 1. Check sender suppression / blocklist
    if (envelopeFrom) {
      const supRes = await supabaseRest(
        env,
        `/mail_suppressions?select=reason&email=eq.${encodeURIComponent(envelopeFrom)}&limit=1`
      );
      if (supRes.ok) {
        const supRows = (await supRes.json()) as Array<{ reason: string }>;
        if (supRows.length > 0 && (supRows[0].reason === "manual_block" || supRows[0].reason === "spoof_attempt")) {
          message.setReject("550 5.7.1 Sender rejected by domain policy");
          return;
        }
      }
    }

    // 2. Resolve target @vnrscans.com mailbox in public.domain_mailboxes
    const mbRes = await supabaseRest(
      env,
      `/domain_mailboxes?select=*&address=eq.${encodeURIComponent(rcptTo)}&limit=1`
    );
    const mbRows = mbRes.ok ? ((await mbRes.json()) as Array<any>) : [];
    const mailbox = mbRows[0] || null;

    if (!mailbox || !mailbox.is_active) {
      message.setReject(`550 5.1.1 <${rcptTo}>: Recipient mailbox does not exist or is inactive`);
      return;
    }

    // 3. Buffer raw MIME stream once & parse with postal-mime
    const rawBuffer = await new Response(message.raw).arrayBuffer();
    const parsed = await PostalMime.parse(rawBuffer);

    const headerFromAddr = extractAddressOnly(parsed.from?.address || envelopeFrom || "unknown@unknown");
    const headerFromName = (parsed.from?.name || "").trim() || null;
    const subject = (parsed.subject || message.headers.get("subject") || "(no subject)").trim();
    const normSubj = normalizeSubject(subject);
    const rfcMessageId = (parsed.messageId || message.headers.get("message-id") || "").trim() || null;
    const inReplyTo = (parsed.inReplyTo || message.headers.get("in-reply-to") || "").trim() || null;
    const referencesHdr = (message.headers.get("references") || "").trim() || null;
    const replyToAddr = parsed.replyTo?.[0]?.address || message.headers.get("reply-to") || null;

    const authHeader =
      message.headers.get("authentication-results") ||
      message.headers.get("arc-authentication-results") ||
      "";
    const auth = parseAuthResults(authHeader);

    const rawHeadersMap: Record<string, string> = {};
    for (const h of parsed.headers || []) {
      if (h.key && typeof h.value === "string" && !(h.key in rawHeadersMap)) {
        rawHeadersMap[h.key] = h.value.slice(0, 1000);
      }
    }

    // 4. Store inbound attachments in R2 safely
    const storedAttachments: Array<{
      filename: string;
      mimeType: string;
      size: number;
      storageKey: string;
    }> = [];
    const month = new Date().toISOString().slice(0, 7);
    for (const att of parsed.attachments || []) {
      const contentBytes =
        att.content instanceof Uint8Array
          ? att.content
          : att.content instanceof ArrayBuffer
            ? new Uint8Array(att.content)
            : typeof att.content === "string"
              ? new TextEncoder().encode(att.content)
              : new Uint8Array(att.content as unknown as ArrayBuffer);
      if (contentBytes.byteLength === 0 || contentBytes.byteLength > MAX_ATTACHMENT_BYTES) continue;
      const safeName = sanitizeFilename(att.filename || "attachment.bin");
      const storageKey = `mail-attachments/${month}/${crypto.randomUUID()}-${safeName}`;
      await env.MEDIA.put(storageKey, contentBytes, {
        httpMetadata: { contentType: att.mimeType || "application/octet-stream" },
      });
      storedAttachments.push({
        filename: safeName,
        mimeType: att.mimeType || "application/octet-stream",
        size: contentBytes.byteLength,
        storageKey,
      });
    }

    // 5. Find matching thread (In-Reply-To -> References -> Subject + Participant)
    let threadId: string | null = null;
    const refCandidates: string[] = [];
    if (inReplyTo) refCandidates.push(inReplyTo);
    if (referencesHdr) {
      for (const token of referencesHdr.split(/\s+/)) {
        if (token.startsWith("<") && token.endsWith(">") && !refCandidates.includes(token)) {
          refCandidates.push(token);
        }
      }
    }

    for (const refId of refCandidates.slice(0, 5)) {
      const matchMsg = await supabaseRest(
        env,
        `/mail_messages?select=thread_id&rfc_message_id=eq.${encodeURIComponent(refId)}&limit=1`
      );
      if (matchMsg.ok) {
        const rows = (await matchMsg.json()) as Array<{ thread_id: string }>;
        if (rows[0]?.thread_id) {
          threadId = rows[0].thread_id;
          break;
        }
      }
    }

    if (!threadId && normSubj.length > 0) {
      const subjMatch = await supabaseRest(
        env,
        `/mail_threads?select=id,folder&mailbox_address=eq.${encodeURIComponent(
          rcptTo
        )}&participant_email=eq.${encodeURIComponent(
          headerFromAddr
        )}&normalized_subject=eq.${encodeURIComponent(normSubj)}&order=last_message_at.desc&limit=1`
      );
      if (subjMatch.ok) {
        const rows = (await subjMatch.json()) as Array<{ id: string }>;
        if (rows[0]?.id) threadId = rows[0].id;
      }
    }

    const snippet = stripHtmlToSnippet(parsed.text, parsed.html);
    const targetFolder = auth.verdict === "spoof_risk" ? "spam" : "inbox";
    const nowIso = new Date().toISOString();

    if (threadId) {
      // Fetch existing thread count & update
      const existingRes = await supabaseRest(
        env,
        `/mail_threads?select=message_count,has_attachments,folder&id=eq.${threadId}&limit=1`
      );
      const existing = existingRes.ok ? ((await existingRes.json()) as Array<any>)[0] : null;
      const nextCount = Number(existing?.message_count || 1) + 1;
      const nextFolder =
        existing?.folder === "spam" || existing?.folder === "trash" ? existing.folder : targetFolder;

      await supabaseRest(env, `/mail_threads?id=eq.${threadId}`, {
        method: "PATCH",
        body: JSON.stringify({
          folder: nextFolder,
          is_unread: true,
          snippet,
          message_count: nextCount,
          has_attachments: Boolean(existing?.has_attachments || storedAttachments.length > 0),
          security_verdict: auth.verdict,
          last_message_at: nowIso,
          updated_at: nowIso,
        }),
      });
    } else {
      const autoLabel =
        mailbox.local_part === "dmca"
          ? ["DMCA"]
          : mailbox.local_part === "support"
            ? ["Support"]
            : mailbox.local_part === "creator"
              ? ["Creator"]
              : [];

      const createThreadRes = await supabaseRest(env, `/mail_threads`, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          mailbox_id: mailbox.id,
          mailbox_address: rcptTo,
          subject,
          normalized_subject: normSubj,
          participant_email: headerFromAddr,
          participant_name: headerFromName,
          folder: targetFolder,
          is_starred: false,
          is_unread: true,
          labels: autoLabel,
          snippet,
          message_count: 1,
          has_attachments: storedAttachments.length > 0,
          security_verdict: auth.verdict,
          last_message_at: nowIso,
        }),
      });
      if (createThreadRes.ok) {
        const created = (await createThreadRes.json()) as Array<{ id: string }>;
        threadId = created[0]?.id || null;
      }
    }

    if (threadId) {
      await supabaseRest(env, `/mail_messages`, {
        method: "POST",
        body: JSON.stringify({
          thread_id: threadId,
          mailbox_id: mailbox.id,
          direction: "inbound",
          from_address: headerFromAddr,
          from_name: headerFromName,
          to_addresses: (parsed.to || [{ address: rcptTo, name: "" }]).map((t) => ({
            email: extractAddressOnly(t.address || rcptTo),
            name: t.name || null,
          })),
          cc_addresses: (parsed.cc || []).map((c) => ({
            email: extractAddressOnly(c.address || ""),
            name: c.name || null,
          })),
          reply_to: replyToAddr ? extractAddressOnly(replyToAddr) : null,
          subject,
          text_body: parsed.text || "",
          html_body: parsed.html || "",
          rfc_message_id: rfcMessageId,
          in_reply_to: inReplyTo,
          references_header: referencesHdr,
          delivery_status: "received",
          spf_result: auth.spf,
          dkim_result: auth.dkim,
          dmarc_result: auth.dmarc,
          raw_headers: rawHeadersMap,
          attachments: storedAttachments,
          size_bytes: rawBuffer.byteLength,
        }),
      });
    }

    // 6. Optional backup forward to verified destination (e.g., manojthapapubg@gmail.com / bbvnr610@proton.me)
    if (mailbox.forward_to && auth.verdict !== "spoof_risk") {
      ctx.waitUntil(
        message.forward(mailbox.forward_to).catch((err) => {
          console.warn(
            JSON.stringify({
              event: "inbound_backup_forward_skipped",
              to: mailbox.forward_to,
              reason: err?.message || String(err),
            })
          );
        })
      );
    }

    // 7. Optional RFC 3834 loop-safe auto-responder
    if (
      mailbox.auto_reply_enabled &&
      mailbox.auto_reply_body &&
      auth.verdict !== "spoof_risk" &&
      !shouldSuppressAutoReply(message.headers, headerFromAddr)
    ) {
      const replySubj = mailbox.auto_reply_subject?.trim() || `Re: ${subject}`;
      const replyHeaders: Record<string, string> = {
        "Auto-Submitted": "auto-replied",
        "X-Auto-Response-Suppress": "All",
      };
      if (rfcMessageId) {
        replyHeaders["In-Reply-To"] = rfcMessageId;
        replyHeaders["References"] = rfcMessageId;
      }
      ctx.waitUntil(
        env.EMAIL.send({
          from: { email: rcptTo, name: mailbox.display_name || "MommyScans" },
          to: headerFromAddr,
          subject: replySubj,
          text: mailbox.auto_reply_body,
          headers: replyHeaders,
        }).catch((err) => {
          console.warn(
            JSON.stringify({
              event: "auto_reply_failed",
              error: err?.message || String(err),
            })
          );
        })
      );
    }
  },
} satisfies ExportedHandler<MailEdgeEnv>;
