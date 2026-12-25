import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  adminJson,
  archiveToRecycleBin,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();

  const [
    profilesRes,
    userRolesRes,
    rolePermsRes,
    reportsRes,
    commentsRes,
    requestsRes,
  ] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select(
        "id, user_id, username, display_name, avatar_url, level, xp, is_vip, is_banned, ban_reason, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(150),
    supabaseAdmin.from("user_roles").select("id, user_id, role, created_at"),
    supabaseAdmin
      .from("role_permissions")
      .select("*")
      .order("role_name")
      .order("resource_type"),
    supabaseAdmin
      .from("reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("comments")
      .select(
        "id, user_id, content, is_hidden, is_pinned, is_spoiler, series_id, chapter_id, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("series_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const rolesByUser = new Map<string, string[]>();
  for (const r of userRolesRes.data || []) {
    const arr = rolesByUser.get(r.user_id) || [];
    arr.push(r.role);
    rolesByUser.set(r.user_id, arr);
  }

  let users = ((profilesRes.data || []) as any[]).map((p) => ({
    id: p.id,
    userId: p.user_id,
    username: p.username || "",
    displayName: p.display_name || p.username || "Reader",
    avatarUrl: p.avatar_url || "",
    level: Number(p.level || 1),
    xp: Number(p.xp || 0),
    isVip: Boolean(p.is_vip),
    isBanned: Boolean(p.is_banned),
    banReason: p.ban_reason || "",
    roles: rolesByUser.get(p.user_id) || ["user"],
    createdAt: p.created_at,
  }));

  if (q) {
    users = users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q)
    );
  }

  const profileNameByUser = new Map(
    users.map((u) => [u.userId, u.displayName || u.username || "Reader"])
  );

  return adminJson({
    users,
    rolePermissions: rolePermsRes.data || [],
    reports: (reportsRes.data || []).map((rep) => ({
      ...rep,
      reporterName: profileNameByUser.get(rep.user_id) || "Reader",
    })),
    recentComments: (commentsRes.data || []).map((c) => ({
      ...c,
      authorName: profileNameByUser.get(c.user_id) || "Reader",
    })),
    seriesRequests: requestsRes.data || [],
  });
}

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator"]);
  if (!guard.ok) return guard.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  const action = String(body?.action || "");
  const isAdmin = guard.auth.roles.includes("admin");

  // Role assignments strictly require full 'admin' role (prevents privilege escalation)
  if (action === "set_role") {
    if (!isAdmin) {
      return adminJson(
        { error: "Only full administrators may grant or revoke staff roles." },
        403
      );
    }
    const targetUserId = String(body?.userId || "").trim();
    const role = String(body?.role || "") as Database["public"]["Enums"]["app_role"];
    const enable = Boolean(body?.enable);
    if (!targetUserId || !["admin", "moderator", "uploader"].includes(role)) {
      return adminJson({ error: "Invalid target user or staff role." }, 400);
    }

    // Prevent an admin from removing their own last admin role accidentally
    if (!enable && role === "admin" && targetUserId === guard.auth.userId) {
      return adminJson(
        { error: "You cannot revoke your own administrator role." },
        400
      );
    }

    if (enable) {
      const { data: existing } = await supabaseAdmin
        .from("user_roles")
        .select("id")
        .eq("user_id", targetUserId)
        .eq("role", role)
        .maybeSingle();
      if (!existing) {
        const { error } = await supabaseAdmin
          .from("user_roles")
          .insert({ user_id: targetUserId, role });
        if (error) return adminJson({ error: error.message }, 500);
      }
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", targetUserId)
        .eq("role", role);
      if (error) return adminJson({ error: error.message }, 500);
    }

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: enable ? "staff.role_granted" : "staff.role_revoked",
      resourceType: "user_role",
      resourceId: targetUserId,
      reason: body?.reason || null,
      next: { targetUserId, role, enable },
    });

    return adminJson({ ok: true, userId: targetUserId, role, enable });
  }

  // Ban / Unban user account with audit reason
  if (action === "set_ban") {
    const targetUserId = String(body?.userId || "").trim();
    const banned = Boolean(body?.banned);
    const reason = String(body?.reason || "").trim();
    if (!targetUserId) {
      return adminJson({ error: "Missing userId." }, 400);
    }
    if (banned && reason.length < 3) {
      return adminJson(
        { error: "A moderation reason is required when suspending an account." },
        400
      );
    }
    if (targetUserId === guard.auth.userId) {
      return adminJson({ error: "You cannot suspend your own account." }, 400);
    }

    // Prevent moderators from banning an admin
    const { data: targetRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", targetUserId);
    if ((targetRoles || []).some((r) => r.role === "admin") && !isAdmin) {
      return adminJson(
        { error: "Moderators cannot suspend administrator accounts." },
        403
      );
    }

    const { error } = await (supabaseAdmin.from("profiles") as any)
      .update({
        is_banned: banned,
        ban_reason: banned ? reason : null,
      })
      .eq("user_id", targetUserId);

    if (error) return adminJson({ error: error.message }, 500);

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: banned ? "user.suspended" : "user.reinstated",
      resourceType: "profile",
      resourceId: targetUserId,
      reason,
      next: { banned },
    });
    revalidatePublicReaderCache();

    return adminJson({ ok: true, userId: targetUserId, banned });
  }

  // Resolve or dismiss moderation report
  if (action === "resolve_report") {
    const reportId = String(body?.reportId || "").trim();
    const nextStatus =
      body?.status === "dismissed" ? "dismissed" : "resolved";
    if (!reportId) return adminJson({ error: "Missing reportId." }, 400);

    const { error } = await supabaseAdmin
      .from("reports")
      .update({ status: nextStatus })
      .eq("id", reportId);
    if (error) return adminJson({ error: error.message }, 500);

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: `moderation.report_${nextStatus}`,
      resourceType: "report",
      resourceId: reportId,
      reason: body?.reason || null,
    });

    return adminJson({ ok: true, reportId, status: nextStatus });
  }

  // Hide / Restore / Archive comment
  if (action === "moderate_comment") {
    const commentId = String(body?.commentId || "").trim();
    const mode = String(body?.mode || "hide");
    if (!commentId) return adminJson({ error: "Missing commentId." }, 400);

    if (mode === "delete") {
      const { data: existing } = await supabaseAdmin
        .from("comments")
        .select("*")
        .eq("id", commentId)
        .maybeSingle();
      if (existing) {
        await archiveToRecycleBin({
          req,
          auth: guard.auth,
          itemId: commentId,
          itemType: "comment",
          originalTable: "comments",
          title: `Comment: ${existing.content.slice(0, 48)}`,
          reason: body?.reason || "Removed by moderator",
          snapshot: { comment: existing },
        });
        await supabaseAdmin.from("comments").delete().eq("id", commentId);
      }
    } else {
      const hide = mode === "hide";
      const { error } = await supabaseAdmin
        .from("comments")
        .update({ is_hidden: hide })
        .eq("id", commentId);
      if (error) return adminJson({ error: error.message }, 500);
    }

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: `moderation.comment_${mode}`,
      resourceType: "comment",
      resourceId: commentId,
      reason: body?.reason || null,
    });
    revalidatePublicReaderCache();

    return adminJson({ ok: true, commentId, mode });
  }

  // Update series request status
  if (action === "review_request") {
    const requestId = String(body?.requestId || "").trim();
    const status = String(body?.status || "reviewed");
    if (!requestId) return adminJson({ error: "Missing requestId." }, 400);

    const { error } = await supabaseAdmin
      .from("series_requests")
      .update({
        status,
        staff_notes: body?.staffNotes ? String(body.staffNotes).trim() : null,
        reviewed_by: guard.auth.userId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    if (error) return adminJson({ error: error.message }, 500);

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "community.series_request_updated",
      resourceType: "series_request",
      resourceId: requestId,
      next: { status },
    });

    return adminJson({ ok: true, requestId, status });
  }

  return adminJson({ error: `Unsupported community action: ${action}` }, 400);
}
