import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const folder = url.searchParams.get("folder") || "inbox";
  const mailbox = url.searchParams.get("mailbox") || "all";
  const q = (url.searchParams.get("q") || "").trim();
  const unreadOnly = url.searchParams.get("unread") === "1";
  const hasAttachmentsOnly = url.searchParams.get("attachments") === "1";
  const limit = Math.min(200, Math.max(10, Number(url.searchParams.get("limit") || 100)));

  let query = (supabaseAdmin as any)
    .from("mail_threads")
    .select("*")
    .order("last_message_at", { ascending: false })
    .limit(limit);

  if (folder === "starred") {
    query = query.eq("is_starred", true).not("folder", "in", "(trash,spam)");
  } else if (["inbox", "sent", "drafts", "archive", "spam", "trash"].includes(folder)) {
    query = query.eq("folder", folder);
  }

  if (mailbox && mailbox !== "all") {
    query = query.eq("mailbox_address", mailbox.toLowerCase());
  }

  if (unreadOnly) {
    query = query.eq("is_unread", true);
  }

  if (hasAttachmentsOnly) {
    query = query.eq("has_attachments", true);
  }

  if (q) {
    const safeQ = q.replace(/[%_,()]/g, " ").trim();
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

  const raw = await req.json().catch(() => null);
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
  const id = url.searchParams.get("id");
  if (!id) return adminJson({ error: "Thread ID is required" }, 400);

  const { error } = await (supabaseAdmin as any)
    .from("mail_threads")
    .delete()
    .eq("id", id);

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true });
}
