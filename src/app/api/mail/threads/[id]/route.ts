import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const url = new URL(req.url);
  const markRead = url.searchParams.get("markRead") !== "0";

  const [{ data: thread, error: tErr }, { data: messages, error: mErr }] =
    await Promise.all([
      (supabaseAdmin as any)
        .from("mail_threads")
        .select("*")
        .eq("id", id)
        .maybeSingle(),
      (supabaseAdmin as any)
        .from("mail_messages")
        .select("*")
        .eq("thread_id", id)
        .order("created_at", { ascending: true }),
    ]);

  if (tErr) return adminJson({ error: tErr.message }, 500);
  if (!thread) return adminJson({ error: "Thread not found" }, 404);
  if (mErr) return adminJson({ error: mErr.message }, 500);

  if (markRead && thread.is_unread) {
    await (supabaseAdmin as any)
      .from("mail_threads")
      .update({ is_unread: false, updated_at: new Date().toISOString() })
      .eq("id", id);
    thread.is_unread = false;
  }

  return adminJson({
    thread,
    messages: messages || [],
  });
}
