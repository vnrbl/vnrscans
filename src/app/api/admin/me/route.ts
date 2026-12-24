import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, [
    "admin",
    "moderator",
    "uploader",
  ]);
  if (!guard.ok) return guard.response;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("display_name, username, avatar_url")
    .eq("user_id", guard.auth.userId)
    .maybeSingle();

  return adminJson({
    userId: guard.auth.userId,
    email: guard.auth.email,
    roles: guard.auth.roles,
    displayName:
      profile?.display_name ||
      profile?.username ||
      guard.auth.email?.split("@")[0] ||
      "Staff",
    username: profile?.username || "",
    avatarUrl: profile?.avatar_url || "",
  });
}
