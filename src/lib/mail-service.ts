import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sanitizeHeaderValue } from "@/lib/security";

export const MAIL_DOMAIN = "vnrscans.com";
const DEFAULT_MAIL_EDGE_URL = "https://smtp-edge.vnrscans.com";

export interface DomainMailboxRecord {
  id: string;
  local_part: string;
  domain: string;
  address: string;
  display_name: string;
  role_badge: string;
  description: string | null;
  accent_color: string;
  signature_text: string;
  signature_html: string;
  forward_to: string | null;
  auto_reply_enabled: boolean;
  auto_reply_subject: string | null;
  auto_reply_body: string | null;
  is_system: boolean;
  is_active: boolean;
  daily_quota: number;
  sent_today: number;
  last_sent_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface MailAttachmentInput {
  filename: string;
  mimeType: string;
  base64: string;
  disposition?: "attachment" | "inline";
}

export interface SendDomainMailParams {
  fromAddress: string;
  to: Array<string | { email: string; name?: string | null }>;
  cc?: Array<string | { email: string; name?: string | null }>;
  bcc?: Array<string | { email: string; name?: string | null }>;
  replyTo?: string | null;
  subject: string;
  textBody?: string;
  htmlBody?: string;
  appendSignature?: boolean;
  threadId?: string | null;
  inReplyToMessageId?: string | null;
  attachments?: MailAttachmentInput[];
  sentByUserId?: string | null;
  saveAsDraft?: boolean;
  draftThreadId?: string | null;
  labels?: string[];
}

export function sanitizeEnvSecret(
  raw: string | undefined | null,
  fallback = ""
): string {
  const cleaned = (raw ?? "")
    .replace(/^[\uFEFF\u200B-\u200D\s"']+|[\uFEFF\u200B-\u200D\s"']+$/g, "");
  return cleaned || fallback;
}

export function getMailEdgeConfig() {
  const rawUrl = sanitizeEnvSecret(process.env.MAIL_EDGE_URL, DEFAULT_MAIL_EDGE_URL).replace(
    /\/+$/,
    ""
  );
  // Guarantee valid URL even if an environment string was malformed
  let url = DEFAULT_MAIL_EDGE_URL;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      url = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
    }
  } catch {
    url = DEFAULT_MAIL_EDGE_URL;
  }
  const secret = sanitizeEnvSecret(process.env.MAIL_WORKER_SECRET);
  return { url, secret };
}

export function normalizeSubjectForThread(subject: string): string {
  return (subject || "")
    .replace(/^(?:\s*(?:re|fwd|fw)\s*(?:\[\d+\])?\s*:\s*)+/i, "")
    .trim()
    .toLowerCase()
    .slice(0, 180);
}

export function escapeMailHtml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function plainTextToCleanHtml(text: string): string {
  const paragraphs = (text || "")
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) =>
      `<p style="margin:0 0 14px 0;line-height:1.62;">${escapeMailHtml(block).replace(
        /\n/g,
        "<br>"
      )}</p>`
    )
    .join("");

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif;font-size:14.5px;color:#111827;max-width:640px;">${paragraphs}</div>`;
}

export function stripHtmlToText(html: string): string {
  return (html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeRecipient(
  item: string | { email: string; name?: string | null }
): { email: string; name: string | null } {
  if (typeof item === "string") {
    const trimmed = item.trim();
    const angle = trimmed.match(/^(.+?)\s*<([^>]+)>$/);
    if (angle) {
      return {
        name: angle[1].replace(/^["']|["']$/g, "").trim() || null,
        email: angle[2].trim().toLowerCase(),
      };
    }
    return { email: trimmed.toLowerCase(), name: null };
  }
  return {
    email: (item.email || "").trim().toLowerCase(),
    name: item.name ? item.name.trim() : null,
  };
}

export async function checkMailEdgeHealth(): Promise<{
  reachable: boolean;
  outboundBinding: boolean;
  inboundRouting: string;
  edgeUrl: string;
  secretConfigured: boolean;
  latencyMs: number;
}> {
  const { url, secret } = getMailEdgeConfig();
  const started = Date.now();
  try {
    const res = await fetch(`${url}/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        reachable: false,
        outboundBinding: false,
        inboundRouting: "unreachable",
        edgeUrl: url,
        secretConfigured: Boolean(secret),
        latencyMs,
      };
    }
    const data = (await res.json()) as any;
    return {
      reachable: Boolean(data?.ok),
      outboundBinding: Boolean(data?.outboundBinding),
      inboundRouting: String(data?.inboundRouting || "active"),
      edgeUrl: url,
      secretConfigured: Boolean(secret),
      latencyMs,
    };
  } catch {
    return {
      reachable: false,
      outboundBinding: false,
      inboundRouting: "unreachable",
      edgeUrl: url,
      secretConfigured: Boolean(secret),
      latencyMs: Date.now() - started,
    };
  }
}

export async function sendDomainEmail(params: SendDomainMailParams): Promise<{
  ok: boolean;
  threadId?: string;
  messageId?: string;
  providerMessageId?: string | null;
  thread?: any;
  message?: any;
  error?: string;
}> {
  const normalizedFrom = (params.fromAddress || "support@vnrscans.com").trim().toLowerCase();
  const { data: mailbox, error: mbErr } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .select("*")
    .eq("address", normalizedFrom)
    .maybeSingle();

  if (mbErr || !mailbox) {
    return { ok: false, error: `Mailbox ${normalizedFrom} is not configured` };
  }
  if (!mailbox.is_active && !params.saveAsDraft) {
    return { ok: false, error: `Mailbox ${normalizedFrom} is currently disabled` };
  }

  const toList = (params.to || []).map(normalizeRecipient).filter((r) => r.email.includes("@"));
  const ccList = (params.cc || []).map(normalizeRecipient).filter((r) => r.email.includes("@"));
  const bccList = (params.bcc || []).map(normalizeRecipient).filter((r) => r.email.includes("@"));

  if (!params.saveAsDraft && toList.length === 0 && ccList.length === 0 && bccList.length === 0) {
    return { ok: false, error: "At least one valid recipient email address is required" };
  }

  const cleanSubject = sanitizeHeaderValue(params.subject || "(no subject)", 200) || "(no subject)";
  const normSubj = normalizeSubjectForThread(cleanSubject);
  const rawText = (params.textBody || "").trim();
  const rawHtml = (params.htmlBody || "").trim();

  let finalText = rawText || stripHtmlToText(rawHtml);
  let finalHtml = rawHtml || plainTextToCleanHtml(finalText);

  if (params.appendSignature !== false && !params.saveAsDraft) {
    if (mailbox.signature_text && !finalText.includes(mailbox.signature_text.trim())) {
      finalText = `${finalText}\n\n${mailbox.signature_text}`;
    }
    const brandHeaderBadge = `<div style="margin-top:20px;padding-top:14px;border-top:1px solid #e5e7eb;display:flex;align-items:center;gap:10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;"><img src="https://vnrscans.com/brand/opt/favicon-48.png" alt="MommyScans Mail" width="24" height="24" style="width:24px;height:24px;border-radius:6px;display:inline-block;vertical-align:middle;" /><span style="font-size:12px;font-weight:600;color:#4b5563;vertical-align:middle;">${escapeMailHtml(mailbox.display_name || "MommyScans")} &middot; <a href="https://vnrscans.com" style="color:#b82d42;text-decoration:none;">vnrscans.com</a></span></div>`;
    if (mailbox.signature_html) {
      finalHtml = `${finalHtml}${mailbox.signature_html}`;
      if (!finalHtml.includes("favicon-48.png") && !finalHtml.includes("bimi-logo.svg")) {
        finalHtml = `${finalHtml}${brandHeaderBadge}`;
      }
    } else {
      finalHtml = `${finalHtml}${brandHeaderBadge}`;
    }
  }

  const snippet = (finalText || stripHtmlToText(finalHtml)).replace(/\s+/g, " ").trim().slice(0, 220);
  const primaryRecipient = toList[0] || ccList[0] || bccList[0] || { email: "draft@vnrscans.com", name: null };
  const nowIso = new Date().toISOString();

  // Handle Draft Save without dispatching over SMTP
  if (params.saveAsDraft) {
    let threadId = params.draftThreadId || params.threadId || null;
    if (threadId) {
      await (supabaseAdmin as any)
        .from("mail_threads")
        .update({
          mailbox_id: mailbox.id,
          mailbox_address: mailbox.address,
          subject: cleanSubject,
          normalized_subject: normSubj,
          participant_email: primaryRecipient.email,
          participant_name: primaryRecipient.name,
          snippet,
          last_message_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", threadId);

      const { data: existingDraft } = await (supabaseAdmin as any)
        .from("mail_messages")
        .select("id")
        .eq("thread_id", threadId)
        .eq("direction", "draft")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingDraft?.id) {
        await (supabaseAdmin as any)
          .from("mail_messages")
          .update({
            mailbox_id: mailbox.id,
            from_address: mailbox.address,
            from_name: mailbox.display_name,
            to_addresses: toList,
            cc_addresses: ccList,
            bcc_addresses: bccList,
            reply_to: params.replyTo || null,
            subject: cleanSubject,
            text_body: rawText,
            html_body: rawHtml,
            delivery_status: "draft",
          })
          .eq("id", existingDraft.id);
        return { ok: true, threadId, messageId: existingDraft.id, providerMessageId: null };
      }
    } else {
      const { data: createdThread, error: ctErr } = await (supabaseAdmin as any)
        .from("mail_threads")
        .insert({
          mailbox_id: mailbox.id,
          mailbox_address: mailbox.address,
          subject: cleanSubject,
          normalized_subject: normSubj,
          participant_email: primaryRecipient.email,
          participant_name: primaryRecipient.name,
          folder: "drafts",
          is_unread: false,
          labels: params.labels || [],
          snippet,
          message_count: 1,
          has_attachments: false,
          security_verdict: "verified",
          last_message_at: nowIso,
        })
        .select("id")
        .single();
      if (ctErr || !createdThread?.id) {
        return { ok: false, error: ctErr?.message || "Could not create draft thread" };
      }
      threadId = createdThread.id;
    }

    const { data: msgRow, error: msgErr } = await (supabaseAdmin as any)
      .from("mail_messages")
      .insert({
        thread_id: threadId,
        mailbox_id: mailbox.id,
        direction: "draft",
        from_address: mailbox.address,
        from_name: mailbox.display_name,
        to_addresses: toList,
        cc_addresses: ccList,
        bcc_addresses: bccList,
        reply_to: params.replyTo || null,
        subject: cleanSubject,
        text_body: rawText,
        html_body: rawHtml,
        delivery_status: "draft",
        sent_by: params.sentByUserId || null,
      })
      .select("id")
      .single();

    if (msgErr) return { ok: false, error: msgErr.message };
    return { ok: true, threadId: threadId || undefined, messageId: msgRow?.id, providerMessageId: null };
  }

  // Enforce daily quota per mailbox
  const todayStr = nowIso.slice(0, 10);
  const currentSentToday = mailbox.last_sent_date === todayStr ? Number(mailbox.sent_today || 0) : 0;
  if (currentSentToday >= Number(mailbox.daily_quota || 500)) {
    return {
      ok: false,
      error: `Daily quota (${mailbox.daily_quota}) reached for ${mailbox.address}`,
    };
  }

  // Check recipient suppression list
  const allRcptEmails = [...toList, ...ccList, ...bccList].map((r) => r.email);
  const { data: suppressedRows } = await (supabaseAdmin as any)
    .from("mail_suppressions")
    .select("email, reason")
    .in("email", allRcptEmails);
  if (Array.isArray(suppressedRows) && suppressedRows.length > 0) {
    return {
      ok: false,
      error: `Recipient ${suppressedRows[0].email} is suppressed (${suppressedRows[0].reason})`,
    };
  }

  // Resolve RFC 5322 threading headers if replying to an existing thread/message
  // Note: Cloudflare Email Service generates the authoritative Message-ID itself (returned as res.messageId)
  const customHeaders: Record<string, string> = {
    "X-Mailer": "MommyScans-Domain-Mail",
  };
  let inReplyToRfc: string | null = null;
  let referencesRfc: string | null = null;

  if (params.threadId || params.inReplyToMessageId) {
    let prevQuery = (supabaseAdmin as any)
      .from("mail_messages")
      .select("id, rfc_message_id, references_header")
      .order("created_at", { ascending: false })
      .limit(5);

    if (params.threadId) {
      prevQuery = prevQuery.eq("thread_id", params.threadId);
    } else if (params.inReplyToMessageId) {
      prevQuery = prevQuery.eq("id", params.inReplyToMessageId);
    }

    const { data: prevMsgs } = await prevQuery;

    const targetPrev =
      (params.inReplyToMessageId &&
        prevMsgs?.find((m: any) => m.id === params.inReplyToMessageId)) ||
      prevMsgs?.[0];

    if (targetPrev?.rfc_message_id) {
      inReplyToRfc = targetPrev.rfc_message_id;
      referencesRfc = [targetPrev.references_header, targetPrev.rfc_message_id]
        .filter(Boolean)
        .join(" ")
        .trim();
      customHeaders["In-Reply-To"] = inReplyToRfc!;
      customHeaders["References"] = referencesRfc;
    }
  }

  // Upload attachments to R2 in parallel (for persistent thread viewing) & prepare base64 attachments for Edge Relay
  const { url: edgeUrl, secret: edgeSecret } = getMailEdgeConfig();
  if (!edgeSecret) {
    return { ok: false, error: "MAIL_WORKER_SECRET is not configured on server" };
  }

  const storedAttachmentsMeta: Array<{
    filename: string;
    mimeType: string;
    size: number;
    storageKey: string;
  }> = [];

  if (params.attachments && params.attachments.length > 0) {
    const uploadedResults = await Promise.all(
      params.attachments.map(async (att) => {
        try {
          const uploadRes = await fetch(`${edgeUrl}/internal/upload-attachment`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Mail-Worker-Secret": edgeSecret,
            },
            body: JSON.stringify({
              filename: att.filename,
              mimeType: att.mimeType,
              base64: att.base64,
            }),
            signal: AbortSignal.timeout(15000),
          });
          if (!uploadRes.ok) return null;
          const uploaded = (await uploadRes.json().catch(() => null)) as any;
          if (uploaded?.ok) {
            return {
              filename: String(uploaded.filename || att.filename),
              mimeType: att.mimeType,
              size: Number(uploaded.size || 0),
              storageKey: String(uploaded.storageKey),
            };
          }
        } catch (err) {
          console.warn("[mail-service] R2 attachment archive warning:", err);
        }
        return null;
      })
    );
    for (const item of uploadedResults) {
      if (item) storedAttachmentsMeta.push(item);
    }
  }

  // Dispatch via Cloudflare Email Service Edge Worker (`vnrscans-mail-edge`)
  let relayRes: Response;
  try {
    relayRes = await fetch(`${edgeUrl}/internal/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Mail-Worker-Secret": edgeSecret,
    },
    body: JSON.stringify({
      from: {
        email: mailbox.address,
        name: mailbox.display_name,
      },
      to: toList.map((r) => (r.name ? { email: r.email, name: r.name } : r.email)),
      ...(ccList.length > 0
        ? { cc: ccList.map((r) => (r.name ? { email: r.email, name: r.name } : r.email)) }
        : {}),
      ...(bccList.length > 0
        ? { bcc: bccList.map((r) => (r.name ? { email: r.email, name: r.name } : r.email)) }
        : {}),
      ...(params.replyTo ? { replyTo: params.replyTo.trim() } : { replyTo: mailbox.address }),
      subject: cleanSubject,
      html: finalHtml,
      text: finalText,
      headers: customHeaders,
      ...(params.attachments && params.attachments.length > 0
        ? {
            attachments: params.attachments.map((att) => ({
              content: att.base64,
              filename: att.filename,
              type: att.mimeType,
              disposition: att.disposition || "attachment",
            })),
          }
        : {}),
    }),
    signal: AbortSignal.timeout(15000),
    });
  } catch (err: any) {
    return {
      ok: false,
      error: `Mail relay connection error: ${err?.message || "Unable to reach smtp-edge.vnrscans.com"}`,
    };
  }

  const relayData = (await relayRes.json().catch(() => ({}))) as {
    ok?: boolean;
    messageId?: string;
    error?: string;
    code?: string;
  };

  if (!relayRes.ok || !relayData.ok) {
    return {
      ok: false,
      error: relayData.error || `Outbound relay failed (${relayRes.status})`,
    };
  }

  // Update daily sent counter on mailbox
  await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .update({
      sent_today: currentSentToday + 1,
      last_sent_date: todayStr,
      updated_at: nowIso,
    })
    .eq("id", mailbox.id);

  // Persist thread & outbound message in canonical database
  let activeThreadId = params.threadId || null;
  let persistedThread: any = null;
  if (activeThreadId) {
    const { data: currThread } = await (supabaseAdmin as any)
      .from("mail_threads")
      .select("*")
      .eq("id", activeThreadId)
      .maybeSingle();

    if (currThread?.id) {
      // Remove any draft messages inside this thread if converting draft -> sent
      await (supabaseAdmin as any)
        .from("mail_messages")
        .delete()
        .eq("thread_id", activeThreadId)
        .eq("direction", "draft");

      const nextFolder = currThread.folder === "drafts" ? "sent" : currThread.folder;
      const { data: updatedThread } = await (supabaseAdmin as any)
        .from("mail_threads")
        .update({
          folder: nextFolder,
          is_unread: false,
          snippet,
          message_count:
            currThread.folder === "drafts"
              ? 1
              : Math.max(1, Number(currThread.message_count || 1) + 1),
          has_attachments: Boolean(currThread.has_attachments || storedAttachmentsMeta.length > 0),
          last_message_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", activeThreadId)
        .select("*")
        .single();
      persistedThread = updatedThread || currThread;
    } else {
      activeThreadId = null;
    }
  }

  if (!activeThreadId) {
    const { data: newThread } = await (supabaseAdmin as any)
      .from("mail_threads")
      .insert({
        mailbox_id: mailbox.id,
        mailbox_address: mailbox.address,
        subject: cleanSubject,
        normalized_subject: normSubj,
        participant_email: primaryRecipient.email,
        participant_name: primaryRecipient.name,
        folder: "sent",
        is_starred: false,
        is_unread: false,
        labels: params.labels || [],
        snippet,
        message_count: 1,
        has_attachments: storedAttachmentsMeta.length > 0,
        security_verdict: "verified",
        last_message_at: nowIso,
      })
      .select("*")
      .single();
    activeThreadId = newThread?.id || null;
    persistedThread = newThread || null;
  }

  const providerMsgId = relayData.messageId || null;
  const canonicalRfcId = providerMsgId
    ? providerMsgId.startsWith("<")
      ? providerMsgId
      : `<${providerMsgId}>`
    : null;

  let savedMessageId: string | undefined;
  let persistedMessage: any = null;
  if (activeThreadId) {
    const { data: savedMsg } = await (supabaseAdmin as any)
      .from("mail_messages")
      .insert({
        thread_id: activeThreadId,
        mailbox_id: mailbox.id,
        direction: "outbound",
        from_address: mailbox.address,
        from_name: mailbox.display_name,
        to_addresses: toList,
        cc_addresses: ccList,
        bcc_addresses: bccList,
        reply_to: params.replyTo || mailbox.address,
        subject: cleanSubject,
        text_body: finalText,
        html_body: finalHtml,
        rfc_message_id: canonicalRfcId,
        in_reply_to: inReplyToRfc,
        references_header: referencesRfc,
        provider_message_id: relayData.messageId || null,
        delivery_status: "delivered",
        spf_result: "pass",
        dkim_result: "pass",
        dmarc_result: "pass",
        attachments: storedAttachmentsMeta,
        size_bytes: new TextEncoder().encode(finalHtml + finalText).byteLength,
        sent_by: params.sentByUserId || null,
      })
      .select("*")
      .single();
    savedMessageId = savedMsg?.id;
    persistedMessage = savedMsg || null;
  }

  return {
    ok: true,
    threadId: activeThreadId || undefined,
    messageId: savedMessageId,
    providerMessageId: relayData.messageId || null,
    thread: persistedThread,
    message: persistedMessage,
  };
}

/**
 * Routes public Contact & DMCA form submissions directly into the matching
 * @vnrscans.com mailbox inbox (`support@`, `dmca@`, or `creator@`) inside mail.vnrscans.com.
 */
export async function ingestWebContactToMailbox(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
  inquiryType?: string;
  contactNo: string;
}): Promise<{ ok: boolean; threadId?: string; targetMailbox: string }> {
  const cat = (params.inquiryType || params.subject || "").toLowerCase();
  const targetAddress =
    cat.includes("dmca") || cat.includes("copyright") || cat.includes("legal")
      ? "dmca@vnrscans.com"
      : cat.includes("creator") || cat.includes("partner") || cat.includes("collab")
        ? "creator@vnrscans.com"
        : "support@vnrscans.com";

  const { data: mailbox } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .select("id, address, local_part")
    .eq("address", targetAddress)
    .maybeSingle();

  const fullSubject = `[${params.contactNo}] ${params.subject}`.slice(0, 200);
  const snippet = params.message.replace(/\s+/g, " ").trim().slice(0, 220);
  const nowIso = new Date().toISOString();

  const { data: thread } = await (supabaseAdmin as any)
    .from("mail_threads")
    .insert({
      mailbox_id: mailbox?.id || null,
      mailbox_address: targetAddress,
      subject: fullSubject,
      normalized_subject: normalizeSubjectForThread(fullSubject),
      participant_email: params.email.trim().toLowerCase(),
      participant_name: params.name.trim(),
      folder: "inbox",
      is_unread: true,
      labels: [
        "Web Form",
        targetAddress.startsWith("dmca@")
          ? "DMCA"
          : targetAddress.startsWith("creator@")
            ? "Creator"
            : "Support",
      ],
      snippet,
      message_count: 1,
      has_attachments: false,
      security_verdict: "verified",
      last_message_at: nowIso,
    })
    .select("id")
    .single();

  if (thread?.id) {
    await (supabaseAdmin as any).from("mail_messages").insert({
      thread_id: thread.id,
      mailbox_id: mailbox?.id || null,
      direction: "inbound",
      from_address: params.email.trim().toLowerCase(),
      from_name: params.name.trim(),
      to_addresses: [{ email: targetAddress, name: "MommyScans" }],
      reply_to: params.email.trim().toLowerCase(),
      subject: fullSubject,
      text_body: params.message,
      html_body: plainTextToCleanHtml(params.message),
      delivery_status: "received",
      spf_result: "web_form",
      dkim_result: "web_form",
      dmarc_result: "web_form",
      raw_headers: {
        "X-Source": "vnrscans.com/contact",
        "X-Ticket-ID": params.contactNo,
        "X-Category": params.inquiryType || "General",
      },
      size_bytes: new TextEncoder().encode(params.message).byteLength,
    });
  }

  return { ok: Boolean(thread?.id), threadId: thread?.id, targetMailbox: targetAddress };
}
