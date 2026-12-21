"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  Crown,
  Inbox,
  Loader2,
  MessageSquare,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { claimVipGift, fetchMyUnclaimedVipGifts } from "@/lib/vip";
import { safeUrlOrNull } from "@/lib/safe-url";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SidenavNotification = {
  id: string;
  notification_type: string;
  title: string;
  message: string | null;
  link_url: string | null;
  icon: string | null;
  is_read: boolean | null;
  created_at: string | null;
};

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  chapter: BookOpen,
  achievement: Trophy,
  follow: Users,
  comment: MessageSquare,
  goal: Target,
  system: Sparkles,
};

export function useSidenavNotifications() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const instanceId = useId();

  const notificationsQ = useQuery({
    queryKey: ["notifications"],
    queryFn: async (): Promise<SidenavNotification[]> => {
      if (!user?.id || !isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("user_notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(40);
      if (error || !data) return [];
      return data as SidenavNotification[];
    },
    enabled: Boolean(user?.id) && isSupabaseConfigured(),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });

  const giftsQ = useQuery({
    queryKey: ["vip-unclaimed-gifts", user?.id],
    queryFn: () => fetchMyUnclaimedVipGifts(user!.id),
    enabled: Boolean(user?.id) && isSupabaseConfigured(),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!user?.id || !isSupabaseConfigured()) return;
    const safeId = instanceId.replace(/[^a-zA-Z0-9_-]/g, "");
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`sidenav-inbox-${user.id}-${safeId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "user_notifications",
            filter: `user_id=eq.${user.id}`,
          },
          () => {
            qc.invalidateQueries({ queryKey: ["notifications"] });
            qc.invalidateQueries({ queryKey: ["vip-unclaimed-gifts", user.id] });
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "vip_subscriptions",
            filter: `user_id=eq.${user.id}`,
          },
          () => {
            qc.invalidateQueries({ queryKey: ["vip-unclaimed-gifts", user.id] });
            qc.invalidateQueries({ queryKey: ["vip-my-status", user.id] });
            qc.invalidateQueries({ queryKey: ["my-vip-access", user.id] });
          }
        )
        .subscribe();
    } catch {}

    return () => {
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {}
    };
  }, [user?.id, qc, instanceId]);

  const notifications = notificationsQ.data || [];
  const unclaimedGifts = giftsQ.data || [];
  const unreadNotifs = notifications.filter((n) => !n.is_read).length;
  const unreadCount = unreadNotifs + unclaimedGifts.filter((g) => !notifications.some((n) => !n.is_read && (n.link_url || "").includes(g.id))).length;

  return {
    notifications,
    unclaimedGifts,
    unreadCount,
    unreadNotifs,
    isLoading: notificationsQ.isLoading,
  };
}

function formatRelativeSafe(value: string | null): string {
  if (!value) return "";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return formatDistanceToNow(d, { addSuffix: true });
  } catch {
    return "";
  }
}

export function SidenavNotificationsPanel({
  open,
  onClose,
  data,
  className,
}: {
  open: boolean;
  onClose: () => void;
  data: ReturnType<typeof useSidenavNotifications>;
  className?: string;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"all" | "unread" | "vip">("all");
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const { notifications, unclaimedGifts, unreadNotifs, isLoading } = data;

  const unclaimedIds = useMemo(
    () => new Set(unclaimedGifts.map((g) => g.id)),
    [unclaimedGifts]
  );

  const filtered = useMemo(() => {
    if (tab === "unread") return notifications.filter((n) => !n.is_read);
    if (tab === "vip") {
      return notifications.filter(
        (n) => n.icon === "vip_gift" || (n.link_url || "").includes("claim=")
      );
    }
    return notifications;
  }, [notifications, tab]);

  const markAllRead = useMutation({
    mutationFn: async () => {
      if (!user?.id) return;
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("All notifications marked as read");
    },
    onError: () => toast.error("Failed to mark notifications as read"),
  });

  const markOneRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const deleteOne = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("user_notifications")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const handleClaimGift = async (subscriptionId: string) => {
    setClaimingId(subscriptionId);
    try {
      const res = await claimVipGift(subscriptionId);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["vip-unclaimed-gifts", user?.id] }),
        qc.invalidateQueries({ queryKey: ["vip-my-status", user?.id] }),
        qc.invalidateQueries({ queryKey: ["my-vip-access", user?.id] }),
        qc.invalidateQueries({ queryKey: ["notifications"] }),
        qc.invalidateQueries({ queryKey: ["profile"] }),
      ]);
      toast.success(
        (res as any)?.stacked
          ? `Stacked ${res.plan_name || "VIP"} onto your active membership!`
          : `Claimed ${res.plan_name || "VIP"}! Your perks are now active.`
      );
    } catch (err: any) {
      toast.error(err?.message || "Could not claim VIP gift");
    } finally {
      setClaimingId(null);
    }
  };

  if (!open) return null;

  return (
    <div
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      onWheel={(e) => e.stopPropagation()}
      className={cn(
        "rounded-2xl border border-[var(--border-default)] bg-[var(--surface-1)] shadow-2xl overflow-hidden flex flex-col max-h-[min(32rem,calc(100dvh-5rem))]",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-2)]/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Bell className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
            Notifications &amp; Msgs
          </span>
          {unreadNotifs > 0 && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-mono font-bold leading-none tabular-nums"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--text-on-primary)",
              }}
            >
              {unreadNotifs > 99 ? "99+" : unreadNotifs}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {user && unreadNotifs > 0 && (
            <button
              type="button"
              onClick={() => markAllRead.mutate()}
              disabled={markAllRead.isPending}
              title="Mark all as read"
              className="grid h-7 w-7 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <CheckCheck className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="grid h-7 w-7 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!user ? (
        <div className="p-6 text-center space-y-3">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--surface-2)]">
            <Bell className="h-5 w-5 text-[var(--accent-primary)]" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Sign in for notifications &amp; messages
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Get real-time chapter drops, replies, and claim VIP gifts directly here.
            </p>
          </div>
          <Button asChild size="sm" className="h-8 text-xs w-full" onClick={onClose}>
            <Link href="/auth">Sign In</Link>
          </Button>
        </div>
      ) : (
        <>
          {/* Filter Tabs */}
          <div className="grid grid-cols-3 gap-1 p-2 border-b border-[var(--border-subtle)] bg-[var(--surface-1)] shrink-0">
            {(
              [
                { id: "all", label: "All" },
                { id: "unread", label: `Unread (${unreadNotifs})` },
                { id: "vip", label: `VIP (${unclaimedGifts.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "rounded-lg py-1 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer",
                  tab === t.id
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Scrollable Content */}
          <div
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
            className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[var(--border-subtle)] [scrollbar-width:thin]"
          >
            {/* Unclaimed VIP Gifts Highlight Banner */}
            {unclaimedGifts.length > 0 && (
              <div className="p-2.5 space-y-2 bg-[var(--surface-2)]/50">
                {unclaimedGifts.map((gift) => (
                  <div
                    key={gift.id}
                    className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                    style={{
                      borderColor: "color-mix(in srgb, var(--accent-highlight) 45%, var(--border-subtle))",
                      background:
                        "linear-gradient(135deg, color-mix(in srgb, var(--accent-highlight) 16%, var(--surface-1)), var(--surface-1))",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Crown
                        className="h-4 w-4 shrink-0"
                        style={{ color: "var(--accent-highlight)" }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                          {gift.plan?.name || gift.plan_id}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] capitalize">
                          {gift.billing_cycle} gift
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={claimingId === gift.id}
                      onClick={() => void handleClaimGift(gift.id)}
                      className="h-7 px-2.5 text-[10px] font-bold shrink-0 cursor-pointer"
                      style={{ backgroundColor: "var(--accent-highlight)", color: "#09090b" }}
                    >
                      {claimingId === gift.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        "Claim"
                      )}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {isLoading ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                Loading notifications...
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Inbox className="h-7 w-7 mx-auto text-[var(--text-muted)] opacity-70" />
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {tab === "unread"
                    ? "All caught up — zero unread!"
                    : tab === "vip"
                      ? "No VIP messages yet"
                      : "No notifications yet"}
                </p>
              </div>
            ) : (
              filtered.map((n) => {
                const isVipGift =
                  n.icon === "vip_gift" || (n.link_url || "").includes("claim=");
                const claimMatch = (n.link_url || "").match(/claim=([0-9a-f-]+)/i);
                const claimSubId = claimMatch?.[1] || null;
                const canClaim = Boolean(claimSubId && unclaimedIds.has(claimSubId));
                const Icon = isVipGift
                  ? Crown
                  : ICON_MAP[n.notification_type] || Sparkles;
                const safeHref = n.link_url ? safeUrlOrNull(n.link_url) : null;

                return (
                  <div
                    key={n.id}
                    className={cn(
                      "group flex items-start gap-2.5 p-3 transition-colors hover:bg-[var(--surface-2)]/70",
                      !n.is_read && "bg-[var(--surface-2)]/40"
                    )}
                  >
                    <div
                      className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full"
                      style={
                        isVipGift
                          ? {
                              backgroundColor:
                                "color-mix(in srgb, var(--accent-highlight) 20%, transparent)",
                              color: "var(--accent-highlight)",
                            }
                          : {
                              backgroundColor:
                                "color-mix(in srgb, var(--accent-primary) 16%, transparent)",
                              color: "var(--accent-primary)",
                            }
                      }
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-1.5">
                        {safeHref ? (
                          <Link
                            href={safeHref}
                            onClick={() => {
                              if (!n.is_read) markOneRead.mutate(n.id);
                              onClose();
                            }}
                            className={cn(
                              "text-xs leading-snug hover:underline line-clamp-2",
                              !n.is_read
                                ? "font-bold text-[var(--text-primary)]"
                                : "font-medium text-[var(--text-secondary)]"
                            )}
                          >
                            {n.title}
                          </Link>
                        ) : (
                          <p
                            className={cn(
                              "text-xs leading-snug line-clamp-2",
                              !n.is_read
                                ? "font-bold text-[var(--text-primary)]"
                                : "font-medium text-[var(--text-secondary)]"
                            )}
                          >
                            {n.title}
                          </p>
                        )}
                        {!n.is_read && (
                          <span
                            className="mt-1 h-2 w-2 shrink-0 rounded-full animate-pulse"
                            style={{ backgroundColor: "var(--accent-primary)" }}
                          />
                        )}
                      </div>

                      {n.message && (
                        <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">
                          {n.message}
                        </p>
                      )}

                      {isVipGift && claimSubId && canClaim && (
                        <div className="pt-1">
                          <Button
                            type="button"
                            size="sm"
                            disabled={claimingId === claimSubId}
                            onClick={() => void handleClaimGift(claimSubId)}
                            className="h-6 px-2.5 text-[10px] font-bold gap-1 cursor-pointer"
                            style={{
                              backgroundColor: "var(--accent-highlight)",
                              color: "#09090b",
                            }}
                          >
                            {claimingId === claimSubId ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <Crown className="h-2.5 w-2.5" />
                            )}
                            Claim VIP
                          </Button>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {formatRelativeSafe(n.created_at)}
                        </span>
                        <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          {!n.is_read && (
                            <button
                              type="button"
                              onClick={() => markOneRead.mutate(n.id)}
                              title="Mark read"
                              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteOne.mutate(n.id)}
                            title="Delete"
                            className="p-1 rounded text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <Link
            href="/notifications"
            onClick={onClose}
            className="block border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/50 px-3 py-2.5 text-center text-[11px] font-bold text-[var(--accent-primary)] hover:brightness-110 transition-all shrink-0"
          >
            Open Full Inbox &amp; Messages →
          </Link>
        </>
      )}
    </div>
  );
}
