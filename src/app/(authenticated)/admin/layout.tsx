"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ExternalLink,
  LayoutDashboard,
  Library,
  SlidersHorizontal,
  UploadCloud,
  UserCog,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoAdminSession } from "@/lib/demo-auth";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { saveAdminProfile, useAdminProfile } from "@/lib/admin-profile-store";
import { PROFILE_SYNC_EVENT, loadLocalProfilePrefs } from "@/lib/roles-store";
import { BrandLogo } from "@/components/BrandLogo";

type NavEntry = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  roles: string[];
};

const NAV_GROUPS: Array<{ title: string; items: NavEntry[] }> = [
  {
    title: "Studio",
    items: [
      { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true, roles: ["admin", "moderator", "uploader"] },
      { to: "/admin/upload", label: "Upload Studio", icon: UploadCloud, roles: ["admin", "moderator", "uploader"] },
    ],
  },
  {
    title: "Library",
    items: [
      { to: "/admin/catalog", label: "Catalog & Chapters", icon: Library, roles: ["admin", "moderator", "uploader"] },
    ],
  },
  {
    title: "Community",
    items: [
      { to: "/admin/team", label: "Team, Roles & Mod", icon: Users, roles: ["admin", "moderator"] },
    ],
  },
  {
    title: "Administration",
    items: [
      { to: "/admin/settings", label: "Site Settings", icon: SlidersHorizontal, roles: ["admin"] },
      { to: "/admin/profile", label: "Admin Profile", icon: UserCog, roles: ["admin", "moderator", "uploader"] },
    ],
  },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const liveSettings = useLiveSiteSettings();
  const adminProfile = useAdminProfile();
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);

  useEffect(() => {
    const syncLocal = () => {
      const lp = loadLocalProfilePrefs();
      if (lp.displayName || lp.avatarUrl) {
        saveAdminProfile({
          ...(lp.displayName ? { staffAlias: lp.displayName } : {}),
          ...(lp.avatarUrl !== undefined ? { avatarUrl: lp.avatarUrl || "" } : {}),
          ...(lp.accentHex ? { accentColor: lp.accentHex } : {}),
        });
      }
    };
    window.addEventListener(PROFILE_SYNC_EVENT, syncLocal);
    if (isSupabaseConfigured() && user?.id) {
      void supabase
        .from("profiles")
        .select("display_name, username, avatar_url, accent_color, staff_profile")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (!data) return;
          const sp = (data.staff_profile && typeof data.staff_profile === "object"
            ? data.staff_profile
            : {}) as Record<string, any>;
          saveAdminProfile({
            staffAlias: data.display_name || sp.staffAlias || data.username || "Group Lead",
            avatarUrl: data.avatar_url || "",
            accentColor: data.accent_color || sp.accentColor || "#a855f7",
            ...(sp.staffTitle ? { staffTitle: sp.staffTitle } : {}),
          });
        });
    }
    return () => window.removeEventListener(PROFILE_SYNC_EVENT, syncLocal);
  }, [user?.id]);

  const isDemoMode = !isSupabaseConfigured();

  useEffect(() => {
    if (authLoading) return;
    if (isDemoMode) {
      if (isDemoAdminSession()) {
        setUserRoles(["admin", "moderator", "uploader"]);
        setRolesLoading(false);
      } else {
        router.push("/auth");
      }
      return;
    }
    if (!user) {
      router.push("/auth");
      return;
    }

    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .then(({ data, error }) => {
        if (error) {
          console.error("Error fetching admin roles:", error);
          router.push("/");
          return;
        }
        const roles = (data ?? []).map((r) => r.role);
        setUserRoles(roles);
        setRolesLoading(false);

        const ok = roles.some((role) => role === "admin" || role === "moderator" || role === "uploader");
        if (!ok) {
          router.push("/");
          return;
        }

        const isAdmin = roles.includes("admin");
        const isModerator = roles.includes("moderator");
        if (pathname.startsWith("/admin/settings") && !isAdmin) {
          router.push("/admin");
        }
        if (pathname.startsWith("/admin/team") && !isAdmin && !isModerator) {
          router.push("/admin");
        }
      });
  }, [user, authLoading, pathname, router, isDemoMode]);

  if (authLoading || rolesLoading || userRoles.length === 0) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const allFlat = NAV_GROUPS.flatMap((g) => g.items);
  const currentEntry =
    allFlat.find((it) => (it.exact ? pathname === it.to : pathname.startsWith(it.to))) ||
    allFlat[0];

  const isActive = (entry: NavEntry) =>
    entry.exact ? pathname === entry.to : pathname.startsWith(entry.to);

  return (
    <div className="min-h-screen bg-[var(--background)]/85">
      <div className="container mx-auto grid gap-5 px-3 sm:px-6 md:grid-cols-[244px_1fr] md:gap-6 md:px-8 py-4 sm:py-6 lg:px-10 pb-24 sm:pb-12">
        {/* Clean 6-Page MommyScans Studio Sidebar */}
        <aside
          data-lenis-prevent
          className="min-w-0 md:sticky md:top-20 md:max-h-[calc(100vh-6rem)] md:self-start md:overflow-y-auto rounded-2xl border border-white/10 bg-[var(--sidebar)]/95 backdrop-blur-md p-3 space-y-4 flex flex-col"
        >
          <div className="px-2.5 pt-1 pb-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-purple-300/80 truncate">
                  {liveSettings.siteName}
                </div>
                <div className="text-sm font-bold text-white tracking-tight">
                  Studio Admin
                </div>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold ${
                isDemoMode
                  ? "border-amber-500/35 bg-amber-950/30 text-amber-300"
                  : "border-emerald-500/35 bg-emerald-950/30 text-emerald-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isDemoMode ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              {isDemoMode ? "Demo" : "Live"}
            </span>
          </div>

          <nav className="flex md:flex-col gap-3 overflow-x-auto no-scrollbar md:overflow-visible">
            {NAV_GROUPS.map((group) => {
              const visible = group.items.filter((item) =>
                item.roles.some((r) => userRoles.includes(r))
              );
              if (visible.length === 0) return null;
              return (
                <div key={group.title} className="space-y-1 shrink-0 md:shrink">
                  <div className="px-2.5 pb-1 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-neutral-500">
                    {group.title}
                  </div>
                  <div className="flex md:flex-col gap-1">
                    {visible.map((it) => {
                      const active = isActive(it);
                      return (
                        <Link
                          key={it.to}
                          href={it.to}
                          className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-[13px] font-medium transition-all ${
                            active
                              ? "bg-purple-500/15 text-white border border-purple-500/40 shadow-sm"
                              : "text-neutral-400 hover:bg-white/[0.04] hover:text-white border border-transparent"
                          }`}
                        >
                          <it.icon className={`h-4 w-4 shrink-0 ${active ? "text-purple-300" : ""}`} />
                          <span>{it.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>

          {/* Compact Staff Identity Card (separate from Reader /profile) */}
          <Link
            href="/admin/profile"
            className="hidden md:flex mt-auto items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] hover:border-purple-500/40 p-2.5 transition-colors"
          >
            <div
              className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/15 text-xs font-bold text-white"
              style={{
                background: `linear-gradient(135deg, ${adminProfile.accentColor}, #14141d)`,
              }}
            >
              {adminProfile.avatarUrl ? (
                <img
                  src={adminProfile.avatarUrl}
                  alt={adminProfile.staffAlias}
                  className="h-full w-full object-cover"
                />
              ) : (
                adminProfile.staffAlias.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">
                {adminProfile.staffAlias}
              </div>
              <div className="truncate text-[11px] text-neutral-400">
                {adminProfile.staffTitle}
              </div>
            </div>
          </Link>
        </aside>

        {/* Main Studio Workspace */}
        <div className="min-w-0 space-y-5">
          <header className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 backdrop-blur-md px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <currentEntry.icon className="h-4 w-4 text-purple-400 shrink-0" />
              <span className="text-sm font-semibold text-white truncate">
                {currentEntry.label}
              </span>
              <span className="hidden sm:inline text-neutral-600">/</span>
              <span className="hidden sm:inline text-xs font-mono text-neutral-400">
                {isDemoMode ? "Studio Local Mode" : "Connected to Supabase"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/admin/upload"
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 px-3 py-1.5 text-xs font-semibold text-white shadow transition-colors"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Upload Chapter
              </Link>
              <Link
                href="/home"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 hover:border-white/30 px-3 py-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
              >
                Live Site
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </header>

          <main className="min-w-0">{children}</main>
        </div>
      </div>
    </div>
  );
}
