"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { adminApiFetch } from "@/lib/admin/api-client";
import {
  AdminPageHeader,
  ConfirmDangerDialog,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type CommunityPayload = {
  users: Array<{
    id: string;
    userId: string;
    username: string;
    displayName: string;
    level: number;
    xp: number;
    isVip: boolean;
    isBanned: boolean;
    banReason: string;
    roles: string[];
    createdAt: string;
  }>;
  reports: Array<{
    id: string;
    target_type: string;
    target_id: string;
    reason: string;
    status: "pending" | "resolved" | "dismissed";
    reporterName: string;
    created_at: string;
  }>;
  recentComments: Array<{
    id: string;
    user_id: string;
    authorName: string;
    content: string;
    is_hidden: boolean;
    created_at: string;
  }>;
  seriesRequests: Array<{
    id: string;
    title: string;
    type: string | null;
    notes: string | null;
    status: string;
    created_at: string;
  }>;
};

export default function AdminCommunityModerationPage() {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<
    "users" | "reports" | "comments" | "requests"
  >("users");
  const [data, setData] = useState<CommunityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [banTarget, setBanTarget] = useState<{
    userId: string;
    name: string;
    currentlyBanned: boolean;
  } | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    void supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .then(({ data: rows }) => {
        setIsAdmin((rows || []).some((r) => r.role === "admin"));
      });
  }, [user?.id]);

  const loadCommunity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = query.trim()
        ? `?q=${encodeURIComponent(query.trim())}`
        : "";
      const res = await adminApiFetch<CommunityPayload>(
        `/api/admin/community${params}`
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load community workspace."
      );
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCommunity();
    }, 200);
    return () => window.clearTimeout(t);
  }, [loadCommunity]);

  const toggleStaffRole = async (
    targetUserId: string,
    role: "admin" | "moderator" | "uploader",
    enable: boolean
  ) => {
    setBusy(true);
    setError(null);
    try {
      await adminApiFetch("/api/admin/community", {
        method: "POST",
        body: JSON.stringify({
          action: "set_role",
          userId: targetUserId,
          role,
          enable,
        }),
      });
      setNotice(
        `${enable ? "Granted" : "Revoked"} role "${role.toUpperCase()}" and recorded audit entry.`
      );
      await loadCommunity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Role update failed.");
    } finally {
      setBusy(false);
    }
  };

  const confirmBanToggle = async (reason: string) => {
    if (!banTarget) return;
    setBusy(true);
    setError(null);
    try {
      await adminApiFetch("/api/admin/community", {
        method: "POST",
        body: JSON.stringify({
          action: "set_ban",
          userId: banTarget.userId,
          banned: !banTarget.currentlyBanned,
          reason,
        }),
      });
      setNotice(
        `${banTarget.currentlyBanned ? "Reinstated" : "Suspended"} account "${banTarget.name}".`
      );
      setBanTarget(null);
      await loadCommunity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account action failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleReport = async (
    reportId: string,
    status: "resolved" | "dismissed"
  ) => {
    setBusy(true);
    try {
      await adminApiFetch("/api/admin/community", {
        method: "POST",
        body: JSON.stringify({ action: "resolve_report", reportId, status }),
      });
      setNotice(`Marked report as ${status}.`);
      await loadCommunity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report update failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleComment = async (
    commentId: string,
    mode: "hide" | "unhide" | "delete"
  ) => {
    setBusy(true);
    try {
      await adminApiFetch("/api/admin/community", {
        method: "POST",
        body: JSON.stringify({ action: "moderate_comment", commentId, mode }),
      });
      setNotice(
        mode === "delete"
          ? "Archived comment to Recycle Bin."
          : `Comment ${mode === "hide" ? "hidden" : "restored"}.`
      );
      await loadCommunity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment action failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSeriesRequest = async (requestId: string, status: string) => {
    setBusy(true);
    try {
      await adminApiFetch("/api/admin/community", {
        method: "POST",
        body: JSON.stringify({ action: "review_request", requestId, status }),
      });
      setNotice(`Updated series request to ${status}.`);
      await loadCommunity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request update failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Community · Access Control & Content Moderation"
        title="Users, Staff Roles & Moderation"
        description="Manage reader accounts, enforce least-privilege staff roles (Admin, Moderator, Uploader), review reported content, and process reader series requests."
        badges={
          data ? (
            <>
              <StatusBadge tone="accent" mono>
                {data.users.length} accounts
              </StatusBadge>
              <StatusBadge
                tone={
                  data.reports.some((r) => r.status === "pending")
                    ? "danger"
                    : "success"
                }
                mono
              >
                {data.reports.filter((r) => r.status === "pending").length} open
                reports
              </StatusBadge>
            </>
          ) : null
        }
        actions={
          <button
            type="button"
            onClick={() => void loadCommunity()}
            className="adm-btn adm-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadCommunity()} />
      ) : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--adm-border-subtle)] pb-3">
        {[
          { id: "users", label: "Users & Staff Permissions" },
          {
            id: "reports",
            label: `Moderation Queue (${data?.reports.filter((r) => r.status === "pending").length ?? 0})`,
          },
          { id: "comments", label: "Recent Comments" },
          {
            id: "requests",
            label: `Series Requests (${data?.seriesRequests.filter((r) => r.status === "pending").length ?? 0})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`adm-btn ${
              tab === t.id ? "adm-btn-primary" : "adm-btn-secondary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "users" ? (
        <div className="space-y-4">
          <div className="adm-card p-3.5 relative max-w-md">
            <Search className="h-4 w-4 text-[var(--adm-text-muted)] absolute left-6 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search username, display name, or user UUID…"
              aria-label="Search user accounts"
              className="adm-input pl-9"
            />
          </div>

          {loading && !data ? (
            <div className="adm-card p-10 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading accounts…</span>
            </div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Progression</th>
                    <th>Staff Roles</th>
                    <th>Status</th>
                    <th className="text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.users || []).map((u) => (
                    <tr key={u.userId}>
                      <td>
                        <div className="font-semibold">{u.displayName}</div>
                        <div className="adm-meta adm-mono">
                          @{u.username || u.userId.slice(0, 8)}
                        </div>
                      </td>
                      <td className="adm-tabular adm-meta">
                        Lv. {u.level} · {u.xp.toLocaleString()} Qi
                        {u.isVip ? (
                          <span className="ml-2">
                            <StatusBadge tone="accent">VIP</StatusBadge>
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(["admin", "moderator", "uploader"] as const).map(
                            (role) => {
                              const hasRole = u.roles.includes(role);
                              return (
                                <button
                                  key={role}
                                  type="button"
                                  disabled={!isAdmin || busy}
                                  title={
                                    isAdmin
                                      ? `Click to ${hasRole ? "revoke" : "grant"} ${role}`
                                      : "Only full Administrators can modify staff roles"
                                  }
                                  onClick={() =>
                                    void toggleStaffRole(
                                      u.userId,
                                      role,
                                      !hasRole
                                    )
                                  }
                                  className={`adm-btn adm-btn-sm capitalize ${
                                    hasRole
                                      ? "adm-btn-primary"
                                      : "adm-btn-secondary opacity-65"
                                  }`}
                                >
                                  <Shield className="h-3 w-3" />
                                  {role}
                                </button>
                              );
                            }
                          )}
                        </div>
                      </td>
                      <td>
                        {u.isBanned ? (
                          <StatusBadge tone="danger" title={u.banReason}>
                            Suspended
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="success">Active</StatusBadge>
                        )}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          disabled={busy || u.userId === user?.id}
                          onClick={() =>
                            setBanTarget({
                              userId: u.userId,
                              name: u.displayName,
                              currentlyBanned: u.isBanned,
                            })
                          }
                          className={`adm-btn adm-btn-sm ${
                            u.isBanned
                              ? "adm-btn-secondary"
                              : "adm-btn-danger"
                          }`}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          {u.isBanned ? "Reinstate" : "Suspend"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === "reports" ? (
        !data || data.reports.length === 0 ? (
          <EmptyWorkspaceState
            icon={<CheckCircle2 className="h-5 w-5" />}
            title="Moderation report queue is clear"
            description="No reader reports have been filed."
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Reason</th>
                  <th>Reporter</th>
                  <th>Status</th>
                  <th className="text-right">Decision</th>
                </tr>
              </thead>
              <tbody>
                {data.reports.map((rep) => (
                  <tr key={rep.id}>
                    <td className="adm-mono text-[12.5px]">
                      {rep.target_type}:{rep.target_id.slice(0, 8)}
                    </td>
                    <td>{rep.reason}</td>
                    <td className="adm-meta">{rep.reporterName}</td>
                    <td>
                      <StatusBadge
                        tone={
                          rep.status === "pending"
                            ? "warning"
                            : rep.status === "resolved"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {rep.status}
                      </StatusBadge>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReport(rep.id, "resolved")}
                          className="adm-btn adm-btn-primary adm-btn-sm"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReport(rep.id, "dismissed")}
                          className="adm-btn adm-btn-secondary adm-btn-sm"
                        >
                          Dismiss
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === "comments" ? (
        !data || data.recentComments.length === 0 ? (
          <EmptyWorkspaceState
            title="No comments posted yet"
            description="Recent reader comments across series and chapters will appear here for moderation."
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Author</th>
                  <th>Comment</th>
                  <th>Visibility</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.recentComments.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.authorName}</td>
                    <td className="max-w-md truncate">{c.content}</td>
                    <td>
                      {c.is_hidden ? (
                        <StatusBadge tone="warning">Hidden</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">Visible</StatusBadge>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleComment(
                              c.id,
                              c.is_hidden ? "unhide" : "hide"
                            )
                          }
                          className="adm-btn adm-btn-secondary adm-btn-sm"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                          {c.is_hidden ? "Restore" : "Hide"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label="Archive comment to Recycle Bin"
                          onClick={() => void handleComment(c.id, "delete")}
                          className="adm-btn adm-btn-ghost adm-btn-sm text-[var(--adm-danger)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === "requests" ? (
        !data || data.seriesRequests.length === 0 ? (
          <EmptyWorkspaceState
            title="No pending series requests"
            description="Reader-submitted series suggestions appear here."
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Requested Title</th>
                  <th>Notes</th>
                  <th>Status</th>
                  <th className="text-right">Review</th>
                </tr>
              </thead>
              <tbody>
                {data.seriesRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="font-medium">{req.title}</td>
                    <td className="adm-meta max-w-sm truncate">
                      {req.notes || "—"}
                    </td>
                    <td>
                      <StatusBadge tone="info">{req.status}</StatusBadge>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleSeriesRequest(req.id, "approved")
                          }
                          className="adm-btn adm-btn-primary adm-btn-sm"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleSeriesRequest(req.id, "declined")
                          }
                          className="adm-btn adm-btn-secondary adm-btn-sm"
                        >
                          Decline
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      <ConfirmDangerDialog
        open={Boolean(banTarget)}
        title={
          banTarget?.currentlyBanned
            ? `Reinstate ${banTarget.name}`
            : `Suspend ${banTarget?.name || "Account"}`
        }
        description={
          banTarget?.currentlyBanned
            ? `Restore normal community and comment permissions for "${banTarget.name}"?`
            : `Suspend "${banTarget?.name}" from posting comments and community actions?`
        }
        requireReason={!banTarget?.currentlyBanned}
        confirmLabel={
          banTarget?.currentlyBanned ? "Reinstate Account" : "Suspend Account"
        }
        loading={busy}
        onClose={() => setBanTarget(null)}
        onConfirm={(reason) => void confirmBanToggle(reason)}
      />
    </div>
  );
}
