import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

interface ParsedMailQuery {
  freeText: string;
  from?: string;
  to?: string;
  subject?: string;
  label?: string;
  inFolder?: string;
  isUnread?: boolean;
  isStarred?: boolean;
  hasAttachment?: boolean;
}

function parseGmailSearchSyntax(raw: string): ParsedMailQuery {
  const out: ParsedMailQuery = { freeText: "" };
  const freeTokens: string[] = [];
  const regex = /(\b(?:from|to|subject|label|in|is|has):(?:"[^"]+"|\S+))|\S+/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    const token = match[0];
    const colonIdx = token.indexOf(":");
    if (colonIdx > 0) {
      const key = token.slice(0, colonIdx).toLowerCase();
      const val = token
        .slice(colonIdx + 1)
        .replace(/^"|"$/g, "")
        .trim();
      if (!val) continue;
      const lowerVal = val.toLowerCase();
      if (key === "from") out.from = val;
      else if (key === "to") out.to = val;
      else if (key === "subject") out.subject = val;
      else if (key === "label") out.label = val;
      else if (key === "in") out.inFolder = lowerVal;
      else if (key === "is") {
        if (lowerVal === "unread") out.isUnread = true;
        else if (lowerVal === "read") out.isUnread = false;
        else if (lowerVal === "starred") out.isStarred = true;
      } else if (key === "has") {
        if (lowerVal === "attachment" || lowerVal === "attachments") {
          out.hasAttachment = true;
        }
      } else {
        freeTokens.push(token);
      }
    } else {
      freeTokens.push(token);
    }
  }
  out.freeText = freeTokens.join(" ").trim();
  return out;
}

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const rawFolder = url.searchParams.get("folder") || "inbox";
  const mailbox = url.searchParams.get("mailbox") || "all";
  const labelFilter = (url.searchParams.get("label") || "").trim();
  const q = (url.searchParams.get("q") || "").trim();
  const unreadOnly = url.searchParams.get("unread") === "1";
  const hasAttachmentsOnly = url.searchParams.get("attachments") === "1";
  const limit = Math.min(200, Math.max(10, Number(url.searchParams.get("limit") || 100)));

  const parsedQ = q ? parseGmailSearchSyntax(q) : { freeText: "" };
  const folder = parsedQ.inFolder || rawFolder;

  let query = (supabaseAdmin as any)
    .from("mail_threads")
    .select("*")
    .order("last_message_at", { ascending: false })
    .limit(limit);

  if (folder === "all") {
    query = query.not("folder", "in", "(trash,spam)");
  } else if (folder === "starred") {
    query = query.eq("is_starred", true).not("folder", "in", "(trash,spam)");
  } else if (["inbox", "sent", "drafts", "archive", "spam", "trash"].includes(folder)) {
    query = query.eq("folder", folder);
  }

  if (mailbox && mailbox !== "all") {
    query = query.eq("mailbox_address", mailbox.toLowerCase());
  }

  if (labelFilter) {
    query = query.contains("labels", [labelFilter]);
  }
  if (parsedQ.label) {
    query = query.contains("labels", [parsedQ.label]);
  }

  if (unreadOnly || parsedQ.isUnread === true) {
    query = query.eq("is_unread", true);
  } else if (parsedQ.isUnread === false) {
    query = query.eq("is_unread", false);
  }

  if (parsedQ.isStarred) {
    query = query.eq("is_starred", true);
  }

  if (hasAttachmentsOnly || parsedQ.hasAttachment) {
    query = query.eq("has_attachments", true);
  }

  if (parsedQ.from) {
    const sf = parsedQ.from.replace(/[%_,()]/g, " ").trim();
    if (sf) {
      query = query.or(`participant_email.ilike.%${sf}%,participant_name.ilike.%${sf}%`);
    }
  }

  if (parsedQ.to) {
    const st = parsedQ.to.replace(/[%_,()]/g, " ").trim();
    if (st) {
      query = query.ilike("mailbox_address", `%${st}%`);
    }
  }

  if (parsedQ.subject) {
    const ss = parsedQ.subject.replace(/[%_,()]/g, " ").trim();
    if (ss) {
      query = query.ilike("subject", `%${ss}%`);
    }
  }

  if (parsedQ.freeText) {
    const safeQ = parsedQ.freeText.replace(/[%_,()]/g, " ").trim();
    if (safeQ) {
      query = query.or(
        `subject.ilike.%${safeQ}%,participant_email.ilike.%${safeQ}%,participant_name.ilike.%${safeQ}%,snippet.ilike.%${safeQ}%`
      );
    }
  }

  const { data, error } = await query;
  if (error) return adminJson({ error: error.message }, 500);

  return adminJson({ threads: data || [] });
}

const ThreadPatchSchema = z.object({
  threadIds: z.array(z.string().uuid()).min(1).max(100),
  isUnread: z.boolean().optional(),
  isStarred: z.boolean().optional(),
  folder: z.enum(["inbox", "sent", "drafts", "archive", "spam", "trash"]).optional(),
  labels: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
});

export async function PATCH(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const rawText = await req.text().catch(() => "");
  if (rawText.length > 64 * 1024) {
    return adminJson({ error: "Payload exceeds 64 KB limit" }, 413);
  }
  let raw: unknown = null;
  try {
    raw = rawText ? JSON.parse(rawText) : null;
  } catch {
    return adminJson({ error: "Malformed JSON body" }, 400);
  }
  const parsed = ThreadPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return adminJson({ error: "Invalid thread update payload" }, 400);
  }

  const { threadIds, isUnread, isStarred, folder, labels } = parsed.data;
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (isUnread !== undefined) patch.is_unread = isUnread;
  if (isStarred !== undefined) patch.is_starred = isStarred;
  if (folder !== undefined) patch.folder = folder;
  if (labels !== undefined) patch.labels = labels;

  const { error } = await (supabaseAdmin as any)
    .from("mail_threads")
    .update(patch)
    .in("id", threadIds);

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true, updatedCount: threadIds.length });
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const emptyFolder = url.searchParams.get("emptyFolder");
  if (emptyFolder === "trash" || emptyFolder === "spam") {
    const { error } = await (supabaseAdmin as any)
      .from("mail_threads")
      .delete()
      .eq("folder", emptyFolder);
    if (error) return adminJson({ error: error.message }, 500);
    return adminJson({ ok: true, emptiedFolder: emptyFolder });
  }

  const singleId = url.searchParams.get("id");
  const multiIds = (url.searchParams.get("ids") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const targetIds = singleId ? [singleId] : multiIds;

  if (targetIds.length === 0 || targetIds.length > 100) {
    return adminJson({ error: "Valid thread ID(s) required (max 100)" }, 400);
  }

  const uuidCheck = z.array(z.string().uuid()).safeParse(targetIds);
  if (!uuidCheck.success) {
    return adminJson({ error: "Invalid thread UUID format" }, 400);
  }

  const { error } = await (supabaseAdmin as any)
    .from("mail_threads")
    .delete()
    .in("id", uuidCheck.data);

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true, deletedCount: uuidCheck.data.length });
}
