"use server";

import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerEnv } from "@/lib/security";

function isAllowedResetRedirect(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const configured = (process.env.NEXT_PUBLIC_SITE_URL || "https://vnrscans.com").trim();
    const allowedOrigins = new Set<string>([
      "https://vnrscans.com",
      "https://www.vnrscans.com",
    ]);
    try {
      allowedOrigins.add(new URL(configured).origin);
    } catch {
      // Ignore malformed env
    }
    if (allowedOrigins.has(parsed.origin)) return true;
    if (
      process.env.NODE_ENV !== "production" &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getAdminSupabase() {
  const { url, serviceKey } = getSupabaseServerEnv();

  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on server");
  }

  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function verifyAdmin(requestUserToken: string) {
  const { url, anonKey } = getSupabaseServerEnv();

  if (!url || !anonKey) throw new Error("Missing Supabase env vars");

  const userClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser(requestUserToken);
  if (error || !user) throw new Error("Unauthorized: invalid token");

  const admin = getAdminSupabase();
  const { data: roles } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  const isAdmin = (roles ?? []).some((r: { role?: string }) => r.role === "admin");
  if (!isAdmin) throw new Error("Forbidden: admin role required");

  return user;
}

export async function $listUserEmails(args: {
  data: {
    targetUserIds: string[];
    accessToken: string;
  };
}) {
  const { data } = args;
  const validated = z
    .object({
      targetUserIds: z.array(z.string().uuid()).max(1000),
      accessToken: z.string().min(1),
    })
    .parse(data);

  // Only admins may read emails (PII).
  await verifyAdmin(validated.accessToken);

  const supabaseAdmin = getAdminSupabase();
  const wanted = new Set(validated.targetUserIds);
  const emailMap: Record<string, string> = {};

  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) return { success: false as const, error: "Failed to list users" };

    for (const u of list.users) {
      if (wanted.has(u.id) && u.email) emailMap[u.id] = u.email;
    }

    if (list.users.length < perPage) break;
    if (Object.keys(emailMap).length >= wanted.size) break;
  }

  return { success: true as const, emails: emailMap };
}

export async function $deleteUser(args: {
  data: {
    targetUserId: string;
    accessToken: string;
  };
}) {
  const { data } = args;
  const validated = z
    .object({
      targetUserId: z.string().uuid(),
      accessToken: z.string().min(1),
    })
    .parse(data);

  const admin = await verifyAdmin(validated.accessToken);

  if (admin.id === validated.targetUserId) {
    return { success: false, error: "You cannot delete your own account" };
  }

  const supabaseAdmin = getAdminSupabase();
  const { error } = await supabaseAdmin.auth.admin.deleteUser(validated.targetUserId);

  if (error) {
    return { success: false, error: "Failed to delete user" };
  }

  await supabaseAdmin.from("profiles").delete().eq("user_id", validated.targetUserId);
  await supabaseAdmin.from("user_roles").delete().eq("user_id", validated.targetUserId);

  return { success: true };
}

export async function $generateResetPasswordLink(args: {
  data: {
    targetEmail: string;
    redirectTo: string;
    accessToken: string;
  };
}) {
  const { data } = args;
  const validated = z
    .object({
      targetEmail: z.string().email().max(254),
      redirectTo: z.string().min(1).max(500),
      accessToken: z.string().min(1),
    })
    .parse(data);

  await verifyAdmin(validated.accessToken);

  if (!isAllowedResetRedirect(validated.redirectTo)) {
    return { success: false, error: "Redirect URL must belong to this site" };
  }

  const supabaseAdmin = getAdminSupabase();
  const { data: linkData, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "recovery",
    email: validated.targetEmail,
    options: {
      redirectTo: validated.redirectTo,
    },
  });

  if (error) {
    return { success: false, error: "Failed to generate recovery link" };
  }

  return {
    success: true,
    actionLink: linkData.properties.action_link,
  };
}

export async function $setUserBan(args: {
  data: {
    targetUserId: string;
    banned: boolean;
    reason?: string;
    accessToken: string;
  };
}) {
  const { data } = args;
  const validated = z
    .object({
      targetUserId: z.string().uuid(),
      banned: z.boolean(),
      reason: z.string().max(1000).optional(),
      accessToken: z.string().min(1),
    })
    .parse(data);

  const adminUser = await verifyAdmin(validated.accessToken);

  if (adminUser.id === validated.targetUserId && validated.banned) {
    return { success: false, error: "You cannot ban your own account" };
  }

  const supabaseAdmin = getAdminSupabase();
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({
      is_banned: validated.banned,
      ban_reason: validated.banned ? validated.reason || null : null,
      banned_at: validated.banned ? new Date().toISOString() : null,
    })
    .eq("user_id", validated.targetUserId);

  if (error) {
    return { success: false, error: "Failed to update ban status" };
  }

  // Also enforce ban at the Supabase Auth layer so existing sessions/refreshes are blocked
  await supabaseAdmin.auth.admin
    .updateUserById(validated.targetUserId, {
      ban_duration: validated.banned ? "876000h" : "none",
    })
    .catch((err) => {
      console.error("[admin.actions] auth ban sync failed:", err instanceof Error ? err.message : "unknown");
    });

  return { success: true };
}
