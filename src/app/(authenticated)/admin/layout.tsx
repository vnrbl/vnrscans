"use client";

import "@/styles/admin-studio.css";
import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  BookOpen,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  Crown,
  ExternalLink,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Tags,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoAdminSession } from "@/lib/demo-auth";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { BrandLogo } from "@/components/BrandLogo";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import { AdminApiError, adminApiFetch } from "@/lib/admin/api-client";
import {
  AdminThemeProvider,
  useAdminTheme,
  type AdminThemePreference,
} from "@/components/admin/enterprise/AdminThemeContext";
import { AdminCommandPalette } from "@/components/admin/enterprise/AdminCommandPalette";

type NavItem = {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  roles: string[];
};

type NavGroup = {
  id: string;
  title: string;
  items: NavItem[];
};

const WORK_GROUPS: NavGroup[] = [
  {
    id: "overview",
    title: "Overview",
    items: [
      {
        path: "/admin",
        label: "Operational Dashboard",
        icon: LayoutDashboard,
        exact: true,
        roles: ["admin", "moderator", "uploader"],
      },
    ],
  },
  {
    id: "content",
    title: "Content Studio",
    items: [
      {
        path: "/admin/series",
        label: "Series Library",
        icon: FolderKanban,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/chapters",
        label: "Chapters & Volumes",
        icon: CheckSquare,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/upload",
        label: "Upload Studio",
        icon: UploadCloud,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/pipeline",
        label: "Release Pipeline",
        icon: CalendarClock,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/novels",
        label: "Novels",
        icon: BookOpen,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/media",
        label: "Media Library",
        icon: ImageIcon,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/taxonomy",
        label: "Genres & Tags",
        icon: Tags,
        roles: ["admin", "moderator", "uploader"],
      },
      {
        path: "/admin/integrity",
        label: "Content Integrity",
        icon: ShieldCheck,
        roles: ["admin", "moderator", "uploader"],
      },
    ],
  },
  {
    id: "presentation",
    title: "Presentation / CMS",
    items: [
      {
        path: "/admin/presentation",
        label: "Branding, Hero & Themes",
        icon: Palette,
        roles: ["admin"],
      },
    ],
  },
  {
    id: "community",
    title: "Community",
    items: [
      {
        path: "/admin/community",
        label: "Users, Roles & Moderation",
        icon: Users,
        roles: ["admin", "moderator"],
      },
    ],
  },
  {
    id: "progression",
    title: "Progression & Cosmetics",
    items: [
      {
        path: "/admin/progression",
        label: "Realms, Seasons & Cosmetics",
        icon: Sparkles,
        roles: ["admin"],
      },
    ],
  },
  {
    id: "commerce",
    title: "Commerce",
    items: [
      {
        path: "/admin/commerce",
        label: "VIP Tiers & Subscriptions",
        icon: Crown,
        roles: ["admin"],
      },
    ],
  },
  {
    id: "operations",
    title: "Operations",
    items: [
      {
        path: "/admin/operations",
        label: "Health, Cache & Audit Logs",
        icon: Activity,
        roles: ["admin"],
      },
    ],
  },
];

function normalizeInternalAdminPath(pathname: string): string {
  if (pathname === "/" || pathname === "/admin") return "/admin";
  if (pathname.startsWith("/admin/")) return pathname;
  return `/admin${pathname.startsWith("/") ? "" : "/"}${pathname}`;
}

function AdminStudioShell({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const rawPathname = usePathname() || "/admin";
  const pathname = normalizeInternalAdminPath(rawPathname);
  const liveSettings = useLiveSiteSettings();
  const { preference, setPreference } = useAdminTheme();

  const [hostname, setHostname] = useState<string | null>(null);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [staffIdentity, setStaffIdentity] = useState<{
    name: string;
    roleLabel: string;
  }>({ name: "Staff", roleLabel: "Studio Operator" });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const isDemoMode = !isSupabaseConfigured();

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHostname(window.location.hostname);
      try {
        setCollapsed(
          localStorage.getItem("mommyscans_admin_sidebar_collapsed_v1") === "1"
        );
      } catch {
        // ignore storage
      }
    }
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [rawPathname]);

  useEffect(() => {
    if (authLoading) return;
    if (isDemoMode) {
      if (isDemoAdminSession()) {
        setUserRoles(["admin", "moderator", "uploader"]);
        setStaffIdentity({ name: "Demo Admin", roleLabel: "Administrator" });
        setRolesLoading(false);
      } else {
        router.push(`/auth?redirect=${encodeURIComponent(rawPathname)}`);
      }
      return;
    }

    if (!user) {
      router.push(`/auth?redirect=${encodeURIComponent(rawPathname)}`);
      return;
    }

    let cancelled = false;
    adminApiFetch<{
      userId: string;
      email: string | null;
      roles: string[];
      displayName: string;
      username: string;
    }>("/api/admin/me")
      .then((me) => {
        if (cancelled) return;
        const roles = me.roles || [];
        const allowed = roles.some(
          (r) => r === "admin" || r === "moderator" || r === "uploader"
        );
        if (!allowed) {
          router.push(publicReaderHref("/home", hostname));
          return;
        }

        const isAdmin = roles.includes("admin");
        const isModerator = roles.includes("moderator");

        const adminOnlyPrefixes = [
          "/admin/presentation",
          "/admin/settings",
          "/admin/progression",
          "/admin/cosmetics",
          "/admin/commerce",
          "/admin/vip",
          "/admin/operations",
        ];
        if (!isAdmin && adminOnlyPrefixes.some((p) => pathname.startsWith(p))) {
          router.push(adminHref("/admin", hostname));
          return;
        }
        if (
          !isAdmin &&
          !isModerator &&
          (pathname.startsWith("/admin/community") ||
            pathname.startsWith("/admin/team"))
        ) {
          router.push(adminHref("/admin", hostname));
          return;
        }

        const roleLabel = isAdmin
          ? "Administrator"
          : isModerator
            ? "Moderator"
            : "Uploader";

        setStaffIdentity({ name: me.displayName || "Staff", roleLabel });
        setUserRoles(roles);
        setRolesLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof AdminApiError && err.status === 401) {
          router.push(`/auth?redirect=${encodeURIComponent(rawPathname)}`);
        } else {
          router.push(publicReaderHref("/home", hostname));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, isDemoMode, pathname, router, hostname]);

  const visibleGroups = useMemo(() => {
    return WORK_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.roles.some((r) => userRoles.includes(r))
      ),
    })).filter((g) => g.items.length > 0);
  }, [userRoles]);

  const breadcrumbs = useMemo(() => {
    const flat = WORK_GROUPS.flatMap((g) =>
      g.items.map((it) => ({ ...it, groupTitle: g.title }))
    );
    const matched =
      flat.find((it) =>
        it.exact
          ? pathname === it.path
          : pathname === it.path || pathname.startsWith(`${it.path}/`)
      ) || flat[0];

    const crumbs: Array<{ label: string; href?: string }> = [
      { label: matched.groupTitle },
      { label: matched.label, href: adminHref(matched.path, hostname) },
    ];
    if (pathname.startsWith("/admin/series/") && pathname !== "/admin/series") {
      crumbs.push({ label: "Series Workspace" });
    }
    return crumbs;
  }, [pathname, hostname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(
          "mommyscans_admin_sidebar_collapsed_v1",
          next ? "1" : "0"
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (authLoading || rolesLoading || userRoles.length === 0) {
    return (
      <div className="adm-shell min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-3 text-[14px] text-[var(--adm-text-secondary)]">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--adm-accent)] border-t-transparent" />
          <span>Verifying Studio permissions…</span>
        </div>
      </div>
    );
  }

  const isItemActive = (item: NavItem) => {
    if (item.exact) return pathname === item.path;
    return pathname === item.path || pathname.startsWith(`${item.path}/`);
  };

  const cycleTheme = () => {
    const order: AdminThemePreference[] = ["dark", "light", "system"];
    const next = order[(order.indexOf(preference) + 1) % order.length];
    setPreference(next);
  };

  const renderSidebarContent = (isMobile = false) => {
    const compact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Studio Brand Header */}
        <div className="h-[56px] px-3.5 border-b border-[var(--adm-border-subtle)] flex items-center justify-between gap-2 shrink-0">
          <Link
            href={adminHref("/admin", hostname)}
            className="flex items-center gap-2.5 min-w-0"
            title={`${liveSettings.siteName} Admin Studio`}
          >
            <BrandLogo size="sm" />
            {!compact ? (
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--adm-text-primary)] truncate leading-tight">
                  {liveSettings.siteName} Studio
                </div>
                <div className="text-[12px] text-[var(--adm-text-muted)] adm-mono truncate leading-tight">
                  admin.vnrscans.com
                </div>
              </div>
            ) : null}
          </Link>
          {isMobile ? (
            <button
              type="button"
              aria-label="Close navigation drawer"
              onClick={() => setMobileDrawerOpen(false)}
              className="adm-btn adm-btn-ghost adm-btn-sm"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
              title={compact ? "Expand sidebar" : "Collapse sidebar"}
              onClick={toggleCollapsed}
              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
            >
              {compact ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Admin Studio navigation"
          className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4"
        >
          {visibleGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              {!compact ? (
                <div className="px-2.5 pb-0.5 text-[12px] font-semibold text-[var(--adm-text-muted)]">
                  {group.title}
                </div>
              ) : null}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item);
                  return (
                    <Link
                      key={item.path}
                      href={adminHref(item.path, hostname)}
                      title={item.label}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center ${
                        compact ? "justify-center px-2" : "gap-2.5 px-2.5"
                      } py-2 rounded-lg text-[14px] font-medium transition-colors ${
                        active
                          ? "bg-[var(--adm-bg-selected)] text-[var(--adm-accent)] border border-[var(--adm-accent-border)]"
                          : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] border border-transparent"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!compact ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Staff Account Footer */}
        <div className="border-t border-[var(--adm-border-subtle)] p-2.5 shrink-0">
          <div
            className={`flex items-center ${
              compact ? "justify-center" : "justify-between gap-2"
            } rounded-lg bg-[var(--adm-bg-elevated)] border border-[var(--adm-border-subtle)] px-2.5 py-2`}
          >
            {!compact ? (
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--adm-text-primary)] truncate">
                  {staffIdentity.name}
                </div>
                <div className="text-[12px] text-[var(--adm-text-muted)] truncate">
                  {staffIdentity.roleLabel}
                </div>
              </div>
            ) : null}
            <button
              type="button"
              aria-label="Sign out of Admin Studio"
              title="Sign out"
              onClick={async () => {
                await supabase.auth.signOut();
                router.push("/auth");
              }}
              className="adm-btn adm-btn-ghost adm-btn-sm px-2"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="adm-shell min-h-screen flex bg-[var(--adm-bg-canvas)] text-[var(--adm-text-primary)]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        style={{ width: collapsed ? "64px" : "248px" }}
        className="hidden lg:flex shrink-0 flex-col sticky top-0 h-screen border-r border-[var(--adm-border-subtle)] bg-[var(--adm-bg-sidebar)] transition-[width] duration-150"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileDrawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
          className="fixed inset-0 z-50 lg:hidden flex bg-black/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <div className="w-[268px] max-w-[85vw] h-full bg-[var(--adm-bg-sidebar)] border-r border-[var(--adm-border-default)]">
            {renderSidebarContent(true)}
          </div>
        </div>
      ) : null}

      {/* Main Studio Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Operational Bar */}
        <header className="sticky top-0 z-30 h-[56px] border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden adm-btn adm-btn-secondary adm-btn-sm px-2"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-[13.5px] min-w-0 overflow-hidden"
            >
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 ? (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--adm-text-muted)] shrink-0" />
                    ) : null}
                    {crumb.href && !isLast ? (
                      <Link
                        href={crumb.href}
                        className="text-[var(--adm-text-secondary)] hover:text-[var(--adm-text-primary)] truncate"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className={
                          isLast
                            ? "font-semibold text-[var(--adm-text-primary)] truncate"
                            : "text-[var(--adm-text-muted)] hidden sm:inline truncate"
                        }
                      >
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette (Ctrl+K)"
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              <Search className="h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
              <span className="hidden md:inline text-[var(--adm-text-secondary)]">
                Jump or search…
              </span>
              <kbd className="hidden sm:inline adm-mono text-[12px] text-[var(--adm-text-muted)] px-1 rounded border border-[var(--adm-border-subtle)]">
                Ctrl+K
              </kbd>
            </button>

            <span
              title={
                isDemoMode
                  ? "Local demo environment"
                  : "Connected to authoritative Supabase database"
              }
              className={`hidden sm:inline-flex adm-badge adm-mono ${
                isDemoMode ? "adm-badge-warning" : "adm-badge-success"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {isDemoMode ? "DEMO" : "LIVE DB"}
            </span>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Admin color mode: ${preference}. Click to switch`}
              title={`Admin color mode: ${preference.toUpperCase()} (independent of reader theme)`}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              {preference === "light" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : preference === "dark" ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Monitor className="h-3.5 w-3.5" />
              )}
              <span className="hidden xl:inline capitalize">{preference}</span>
            </button>

            <a
              href={
                hostname && hostname.endsWith("vnrscans.com")
                  ? "https://mail.vnrscans.com"
                  : "/mail"
              }
              className="adm-btn adm-btn-secondary adm-btn-sm"
              title="Open Domain Mail Studio (mail.vnrscans.com)"
            >
              <Mail className="h-3.5 w-3.5 text-[var(--adm-accent)]" />
              <span className="hidden sm:inline">Mail</span>
            </a>

            <Link
              href={adminHref("/admin/upload", hostname)}
              className="adm-btn adm-btn-primary adm-btn-sm"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Upload</span>
            </Link>

            <a
              href={publicReaderHref("/home", hostname)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open public reader site in a new tab"
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              <span className="hidden md:inline">Reader</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </header>

        {/* Workspace Page Body */}
        <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 py-5 sm:py-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      <AdminCommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        userRoles={userRoles}
        hostname={hostname}
      />
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminThemeProvider>
      <AdminStudioShell>{children}</AdminStudioShell>
    </AdminThemeProvider>
  );
}
