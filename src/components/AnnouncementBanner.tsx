import { useState, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { X, Crown, Megaphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";

const Announcement4 = dynamic(() => import("@/components/watermelon-ui/announcement-4"), { ssr: false });
const Announcement2 = dynamic(() => import("@/components/watermelon-ui/announcement-2"), { ssr: false });
const Announcement5 = dynamic(() => import("@/components/watermelon-ui/announcement-5"), { ssr: false });
const Announcement9 = dynamic(() => import("@/components/watermelon-ui/announcement-9"), { ssr: false });

type Announcement = {
  id: string;
  title: string;
  content: string;
  type: string;
  priority: number;
  show_banner: boolean;
  banner_color: string | null;
  icon: string | null;
  target_audience: string;
};

function parseDesign(bannerColor?: string | null, type?: string | null): string {
  if (bannerColor?.startsWith("announcement-")) {
    return bannerColor.split("|")[0];
  }
  if (type?.startsWith("announcement-")) {
    return type;
  }
  return "default";
}

export function AnnouncementBanner() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const profile = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("is_vip, created_at")
        .eq("user_id", user!.id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const announcements = useQuery({
    queryKey: ["announcements", "active", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("announcements")
        .select("*")
        .eq("is_active", true)
        .eq("show_banner", true)
        .order("priority", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Announcement[];
    },
  });

  const readIds = useQuery({
    queryKey: ["announcements", "read", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_announcements")
        .select("announcement_id")
        .eq("user_id", user!.id);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.announcement_id));
    },
  });

  const dismiss = useMutation({
    mutationFn: async (announcementId: string) => {
      if (user) {
        await supabase.from("user_announcements").upsert(
          { user_id: user.id, announcement_id: announcementId },
          { onConflict: "user_id,announcement_id" }
        );
      }
      sessionStorage.setItem(`announcement_dismissed_${announcementId}`, "1");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["announcements"] }),
  });

  const loading = announcements.isLoading || (!!user && readIds.isLoading);

  if (!mounted || loading || !announcements.data?.length) return null;

  const visible = announcements.data.filter((a) => {
    if (typeof window !== "undefined" && sessionStorage.getItem(`announcement_dismissed_${a.id}`)) return false;
    if (user && readIds.data?.has(a.id)) return false;
    if (a.target_audience === "vip" && !profile.data?.is_vip) return false;
    if (a.target_audience === "new_users") {
      const created = profile.data?.created_at ? new Date(profile.data.created_at) : null;
      if (!created || Date.now() - created.getTime() > 7 * 24 * 60 * 60 * 1000) return false;
    }
    return true;
  });

  const top = visible[0];

  if (!top) return null;

  const design = parseDesign(top.banner_color, top.type);

  if (design === "announcement-4") {
    return (
      <Announcement4
        title={top.title}
        content={top.content}
        buttonText="View Details"
        onDismiss={() => dismiss.mutate(top.id)}
      />
    );
  }

  if (design === "announcement-2") {
    return (
      <Announcement2
        title={top.title}
        content={top.content}
        buttonText="View Details"
        onDismiss={() => dismiss.mutate(top.id)}
      />
    );
  }

  if (design === "announcement-5") {
    return (
      <Announcement5
        title={top.title}
        content={top.content}
        buttonText="View Details"
        onDismiss={() => dismiss.mutate(top.id)}
      />
    );
  }

  if (design === "announcement-9") {
    return (
      <Announcement9
        title={top.title}
        content={top.content}
        buttonText="View Details"
        onDismiss={() => dismiss.mutate(top.id)}
      />
    );
  }

  const showVipCta =
    top.target_audience === "vip" ||
    top.type?.toLowerCase().includes("vip") ||
    top.title?.toLowerCase().includes("vip");

  return (
    <div className="relative border-b border-[var(--border)] bg-[var(--surface-1)] text-foreground">
      <div className="container mx-auto px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-primary">
              {top.icon ? (
                <span className="text-lg leading-none">{top.icon}</span>
              ) : showVipCta ? (
                <Crown className="h-4 w-4" />
              ) : (
                <Megaphone className="h-4 w-4" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">{top.title}</p>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{top.content}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {showVipCta ? (
              <Button asChild size="sm" className="bg-primary font-semibold text-primary-foreground hover:opacity-95">
                <Link href="/vip" onClick={() => dismiss.mutate(top.id)}>
                  View Membership
                </Link>
              </Button>
            ) : null}

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-[var(--muted-foreground)] hover:bg-[var(--surface-2)] hover:text-foreground"
              onClick={() => dismiss.mutate(top.id)}
              aria-label="Dismiss announcement"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
