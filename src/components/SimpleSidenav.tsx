"use client";

import {MemberName,MemberPortrait} from "@/components/cosmetics/Identity"
import React, { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Crown,
  Dice5,
  ExternalLink,
  Home,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Menu,
  Palette,
  Plus,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Tag,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { signOutDemoAdmin } from "@/lib/demo-auth";
import {
  TEMPLATE_CONFIG,
  getAllCuratedThemes,
  getAllKnitThemes,
  getAllLegacyThemes,
  getThemeDefinition,
  isKnitThemeKey,
  migrateThemeKey,
  type KnitTextureStrength,
  type SiteColorThemeKey,
} from "@/config/template";
import { getThemeTypographyProfile } from "@/config/typography";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { BrandLogo } from "@/components/BrandLogo";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import {
  DEFAULT_AVATAR_FRAME,
  loadLocalProfilePrefs,
  PROFILE_SYNC_EVENT,
  type AvatarShape,
  type MediaFraming,
  type PresenceStatus,
} from "@/lib/roles-store";
import { AvatarMedia } from "@/components/profile/AvatarMedia";
import {
  SidenavNotificationsPanel,
  useSidenavNotifications,
} from "@/components/notifications/SidenavNotificationsPopover";
import {
  ThemeIcon,
  type ThemeIconName,
} from "@/components/icons/ThemeIcons";
import {
  COOKIE_CONSENT_EVENT,
  cookiesAllowed,
  isCustomCursorActive,
  openCookieSettingsModal,
  readSitePrefsCookie,
  setCustomCursorCookiePreference,
  writeSitePrefsCookie,
} from "@/lib/cookie-settings";
import { cn } from "@/lib/utils";

const NavbarSearch = lazy(() =>
  import("@/components/NavbarSearch").then((m) => ({ default: m.NavbarSearch }))
);

const COLLAPSED_STORAGE_KEY = "template_sidenav_collapsed_v1";

// Tracks whether initial SSR hydration has already completed in this browser tab.
// Once true, subsequent client remounts (e.g. exiting a bare chapter reader back to /home or /title)
// initialize `collapsed` synchronously on the very first render with zero flash.
let hasHydratedSidenavOnce = false;

function readStoredSidenavCollapsed(): boolean {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-sidenav-collapsed");
    if (attr === "1") return true;
    if (attr === "0") return false;
  }
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
      if (stored === "1") return true;
      if (stored === "0") return false;
      const cookiePrefs = readSitePrefsCookie();
      if (typeof cookiePrefs?.snc === "boolean") return cookiePrefs.snc;
    } catch {
      // Storage unavailable
    }
  }
  return false;
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Untitled UI Simple Sidenav — adapted from dribbble.com/shots/24366431
 *
 * Dark obsidian dual-state side navigation:
 * - Collapsed slim icon rail (~68px) with floating right hover tooltips
 * - Expanded panel (~256px) with top profile header (avatar + name + menu bar toggle),
 *   primary links, hairline-bracketed expandable groups with tabular count badges,
 *   floating `+` pop-out quick-action menu, and bottom Color Theme, Support, Settings & Sign Out links.
 * - Below lg, a sticky mobile header + scrollable slide-out drawer is used instead.
 */
export function SimpleSidenav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { isAdmin, isMod, isUploader } = useIsAdmin();
  const { settings, updateSettings } = useReaderSettings();
  const liveSettings = useLiveSiteSettings();
  const showAdmin = isAdmin || isMod || isUploader;

  const [collapsed, setCollapsed] = useState<boolean>(() =>
    hasHydratedSidenavOnce ? readStoredSidenavCollapsed() : false
  );
  const [hydrated, setHydrated] = useState<boolean>(() => hasHydratedSidenavOnce);
  const [animatingToggle, setAnimatingToggle] = useState(false);
  const toggleAnimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [catalogExpanded, setCatalogExpanded] = useState(true);
  const [communityExpanded, setCommunityExpanded] = useState(false);
  const [communityMenuOpen, setCommunityMenuOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [customCursorOn, setCustomCursorOn] = useState(false);
  const [displayName, setDisplayName] = useState<string>(liveSettings.siteName);
  const [username, setUsername] = useState<string>("reader");
  const [presence, setPresence] = useState<PresenceStatus>("online");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [avatarFrame, setAvatarFrame] = useState<MediaFraming>(DEFAULT_AVATAR_FRAME);
  const [avatarShape, setAvatarShape] = useState<AvatarShape>("rounded");
  const themePopoverRef = useRef<HTMLDivElement | null>(null);
  const notifPopoverRef = useRef<HTMLDivElement | null>(null);
  const communityPopoverRef = useRef<HTMLDivElement | null>(null);
  const notifState = useSidenavNotifications();
  const { unreadCount } = notifState;

  // Synchronously align collapsed state before browser paint on initial hydration & remounts
  useIsoLayoutEffect(() => {
    const initialCollapsed = readStoredSidenavCollapsed();
    hasHydratedSidenavOnce = true;
    setCollapsed(initialCollapsed);
    setHydrated(true);
    document.documentElement.setAttribute(
      "data-sidenav-collapsed",
      initialCollapsed ? "1" : "0"
    );
  }, []);

  useEffect(() => {
    const syncCursor = () => setCustomCursorOn(isCustomCursorActive());
    syncCursor();
    window.addEventListener(COOKIE_CONSENT_EVENT, syncCursor);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, syncCursor);
      if (toggleAnimTimerRef.current) clearTimeout(toggleAnimTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const syncProfile = () => {
      const prefs = loadLocalProfilePrefs(user?.id);
      setAvatarUrl(prefs.avatarUrl || "");
      setAvatarFrame(prefs.avatarFrame || DEFAULT_AVATAR_FRAME);
      setAvatarShape(prefs.avatarShape || "rounded");
      setPresence(prefs.presence || "online");
      if (user) {
        const uName = String(
          user.user_metadata?.username || user.email?.split("@")[0] || "reader"
        );
        setUsername(uName);
        setDisplayName(prefs.displayName || user.user_metadata?.display_name || uName);
      } else {
        setUsername("guest");
        setDisplayName("Reader");
      }
    };
    syncProfile();
    window.addEventListener(PROFILE_SYNC_EVENT, syncProfile);
    return () => window.removeEventListener(PROFILE_SYNC_EVENT, syncProfile);
  }, [user, liveSettings.siteName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key.toLowerCase() === "b" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggleCollapsed();
      }
      if (e.key === "Escape") {
        setQuickMenuOpen(false);
        setCommunityMenuOpen(false);
        setThemePopoverOpen(false);
        setNotifPopoverOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setQuickMenuOpen(false);
    setCommunityMenuOpen(false);
  }, [pathname]);

  // Lock the page behind the mobile drawer so touch/wheel scrolling only
  // moves the drawer itself.
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!themePopoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        themePopoverRef.current &&
        !themePopoverRef.current.contains(e.target as Node)
      ) {
        setThemePopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [themePopoverOpen]);

  useEffect(() => {
    if (!notifPopoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        notifPopoverRef.current &&
        !notifPopoverRef.current.contains(e.target as Node)
      ) {
        setNotifPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [notifPopoverOpen]);

  useEffect(() => {
    if (!communityMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        communityPopoverRef.current &&
        !communityPopoverRef.current.contains(e.target as Node)
      ) {
        setCommunityMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [communityMenuOpen]);

  const toggleCollapsed = () => {
    setAnimatingToggle(true);
    if (toggleAnimTimerRef.current) clearTimeout(toggleAnimTimerRef.current);
    toggleAnimTimerRef.current = setTimeout(() => {
      setAnimatingToggle(false);
    }, 240);

    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Storage unavailable
      }
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute(
          "data-sidenav-collapsed",
          next ? "1" : "0"
        );
      }
      if (cookiesAllowed()) {
        writeSitePrefsCookie({ snc: next });
      }
      setQuickMenuOpen(false);
      setCommunityMenuOpen(false);
      return next;
    });
  };

  const handleSignOut = async () => {
    if (!isSupabaseConfigured()) {
      signOutDemoAdmin();
      router.push("/");
      return;
    }
    await supabase.auth.signOut();
    router.push("/");
  };

  const handleRandom = () => {
    window.dispatchEvent(new Event("open-dice-roll"));
  };

  const isActive = (href: string, exact = false) => {
    if (exact) return pathname === href;
    if (href === "/home") return pathname === "/home" || pathname === "/";
    return pathname.startsWith(href);
  };

  const initials = (displayName || TEMPLATE_CONFIG.shortName)
    .slice(0, 2)
    .toUpperCase();

  const activeTheme = getThemeDefinition(settings.colorTheme);
  const activeAccentHex = /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex)
    ? settings.customAccentHex
    : activeTheme.accentHex;
  const curatedThemes = getAllCuratedThemes();
  const knitThemes = getAllKnitThemes();
  const legacyThemes = getAllLegacyThemes();
  const effectiveThemeKey = migrateThemeKey(settings.colorTheme);
  const isKnitNav =
    settings.themeMode !== "system" && isKnitThemeKey(effectiveThemeKey);
  const isChristmasNav =
    settings.themeMode !== "system" && effectiveThemeKey.startsWith("christmas-");

  const renderRailTooltip = (label: string, isSlim: boolean) => {
    if (!isSlim) return null;
    return (
      <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg border border-white/15 bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
        {label}
      </span>
    );
  };

  const renderSidenavBody = (isSlim: boolean) => (
    <div className="flex min-h-full flex-col px-2.5 py-3.5 text-neutral-300 select-none">
      {/* ─── Top Official Brand Header (Site Logo ALWAYS above Home) ─── */}
      <div
        className={cn(
          "mb-4 flex items-center gap-2.5",
          isSlim ? "justify-center" : "justify-between px-1.5"
        )}
      >
        <Link
          href="/home"
          className={cn(
            "group relative flex items-center gap-2.5 min-w-0 overflow-visible pt-1",
            isSlim && "justify-center"
          )}
          title={liveSettings.siteName}
        >
          <BrandLogo
            size="sm"
            imgClassName="ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-105"
          />
          {!isSlim && (
            <span className="truncate text-sm font-black tracking-tight text-foreground">
              {liveSettings.siteName}
            </span>
          )}
          {renderRailTooltip(liveSettings.siteName, isSlim)}
        </Link>

        {!isSlim && (
          <div className="hidden lg:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Shrink sidebar"
              title="Shrink sidebar (Ctrl+B)"
              className="grid h-7 w-7 place-items-center rounded-md text-neutral-400 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
            >
              <Menu className="h-4 w-4 stroke-[1.7]" />
            </button>
          </div>
        )}
      </div>

      {/* Slim rail expand button */}
      {isSlim && (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label="Expand sidebar"
          title="Expand sidebar (Ctrl+B)"
          className="group relative mx-auto mb-2 grid h-9 w-9 place-items-center rounded-lg text-neutral-400 hover:bg-[var(--surface-2)] hover:text-white transition-colors cursor-pointer"
        >
          <Menu className="h-[18px] w-[18px] stroke-[1.7]" />
          {renderRailTooltip("Expand", isSlim)}
        </button>
      )}

      {/* ─── Primary Top Items ─── */}
      <nav className="space-y-0.5" aria-label="Primary">
        {[
          { label: "Home", href: "/home", themeIcon: "home" as ThemeIconName },
          { label: "Browse", href: "/browse", themeIcon: "browse" as ThemeIconName, ext: true },
          {
            label: "Rankings",
            href: "/rankings",
            themeIcon: "rankings" as ThemeIconName,
          },
          {
            label: "Leaderboard",
            href: "/leaderboard",
            themeIcon: "leaderboard" as ThemeIconName,
          },
          {
            label: "Cultivation",
            href: "/cultivation",
            themeIcon: "profile" as ThemeIconName,
          },
          {
            label: "Winter Event",
            href: "/christmas",
            themeIcon: "event" as ThemeIconName,
          },
        ].map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
                data-knit-nav-active={active ? "true" : undefined}
                className={cn(
                  "group relative flex items-center rounded-lg transition-colors",
                  isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 type-control",
                  active
                    ? "bg-[var(--surface-2)] text-foreground font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-1)] hover:text-foreground"
                )}
            >
              <ThemeIcon name={item.themeIcon} className="h-[18px] w-[18px] shrink-0" />
              {!isSlim && (
                <>
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.ext && (
                    <ExternalLink className="h-3.5 w-3.5 text-neutral-500" />
                  )}
                </>
              )}
              {renderRailTooltip(item.label, isSlim)}
            </Link>
          );
        })}
      </nav>

      {/* ─── Hairline-Bracketed Expandable Groups (Posts / Pages style) ─── */}
      <div className="my-3 border-y border-white/[0.08] py-3 space-y-1">
        {/* Catalog Group (with + Floating Pop-Out Quick Action Menu) */}
        <div className="relative">
          <div
            className={cn(
              "group relative flex items-center rounded-lg transition-colors",
              isSlim ? "mx-auto h-10 w-10 justify-center" : "px-2.5 py-2",
              catalogExpanded && !isSlim
                ? "bg-[var(--surface-2)] text-white"
                : "text-neutral-400 hover:bg-[var(--surface-1)] hover:text-white"
            )}
          >
            <button
              type="button"
              onClick={() => (isSlim ? setQuickMenuOpen((v) => !v) : setCatalogExpanded((v) => !v))}
              className={cn(
                "flex items-center gap-2.5 flex-1 min-w-0 text-left type-control cursor-pointer",
                isSlim && "justify-center"
              )}
            >
              <ThemeIcon name="catalog" className="h-[18px] w-[18px] shrink-0" />
              {!isSlim && <span className="truncate">Catalog</span>}
            </button>

            {!isSlim && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setQuickMenuOpen((v) => !v);
                }}
                aria-label="Quick actions"
                className="grid h-6 w-6 place-items-center rounded text-neutral-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2]" />
              </button>
            )}
            {renderRailTooltip("Catalog", isSlim)}
          </div>

          {/* Signature Untitled UI Floating Pop-Out Menu */}
          {quickMenuOpen && (
            <div className="absolute left-full top-0 ml-2.5 z-50 w-48 rounded-xl border border-white/12 bg-[var(--surface-1)] p-1.5 shadow-2xl">
              <button
                type="button"
                onClick={handleRandom}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-200 hover:bg-[var(--surface-2)] hover:text-white transition-colors cursor-pointer"
              >
                <Dice5 className="h-3.5 w-3.5 text-neutral-400" />
                Random Series
              </button>
              <Link
                href="/request-series"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-200 hover:bg-[var(--surface-2)] hover:text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5 text-neutral-400" />
                Request Series
              </Link>
              {showAdmin && (
                <Link
                  href="/admin/upload"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-200 hover:bg-[var(--surface-2)] hover:text-white transition-colors"
                >
                  <Plus className="h-3.5 w-3.5 text-purple-400" />
                  Upload Chapter
                </Link>
              )}
              {showAdmin && (
                <Link
                  href="/admin/catalog"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-200 hover:bg-[var(--surface-2)] hover:text-white transition-colors"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-purple-400" />
                  Manage Catalog
                </Link>
              )}
              {isAdmin && (
                <Link
                  href="/admin/cosmetics"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-200 hover:bg-[var(--surface-2)] hover:text-white transition-colors"
                >
                  <Palette className="h-3.5 w-3.5 text-purple-400" />
                  Cosmetics Studio
                </Link>
              )}
              {isAdmin && (
                <Link
                  href="/admin/team"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-200 hover:bg-[var(--surface-2)] hover:text-white transition-colors"
                >
                  <Shield className="h-3.5 w-3.5 text-purple-400" />
                  Team &amp; Roles
                </Link>
              )}
            </div>
          )}

          {/* Indented Sub-items (no fake hardcoded demo counts) */}
          {!isSlim && catalogExpanded && (
            <div className="mt-1 space-y-0.5 pl-9 pr-1">
              {[
                { label: "Manhwa", href: "/browse?type=manhwa" },
                { label: "Manga", href: "/browse?type=manga" },
                { label: "Manhua", href: "/browse?type=manhua" },
                { label: "Novels", href: "/novels" },
                { label: "Library", href: "/library" },
              ].map((sub) => (
                <Link
                  key={sub.label}
                  href={sub.href}
                  className="flex items-center justify-between rounded-md px-2 py-1.5 type-control text-[var(--muted-foreground)] hover:bg-[var(--surface-1)] hover:text-foreground transition-colors"
                >
                  <span className="truncate">{sub.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Community Group (works both expanded inline AND minimized via floating pop-out menu) */}
        <div ref={communityPopoverRef} className="relative">
          <button
            type="button"
            onClick={() => {
              if (isSlim) {
                setQuickMenuOpen(false);
                setThemePopoverOpen(false);
                setNotifPopoverOpen(false);
                setCommunityMenuOpen((v) => !v);
              } else {
                setCommunityExpanded((v) => !v);
              }
            }}
            aria-expanded={isSlim ? communityMenuOpen : communityExpanded}
            className={cn(
              "group relative flex w-full items-center rounded-lg transition-colors cursor-pointer",
              isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 text-[13px] font-medium",
              (isSlim ? communityMenuOpen : communityExpanded)
                ? "bg-[var(--surface-2)] text-white"
                : "text-neutral-400 hover:bg-[var(--surface-1)] hover:text-white"
            )}
          >
            <ThemeIcon name="community" className="h-[18px] w-[18px] shrink-0" />
            {!isSlim && (
              <>
                <span className="flex-1 text-left truncate">Community</span>
                <Plus
                  className={cn(
                    "h-3.5 w-3.5 text-neutral-500 transition-transform",
                    communityExpanded && "rotate-45"
                  )}
                />
              </>
            )}
            {renderRailTooltip("Community", isSlim)}
          </button>

          {/* Floating Community Pop-Out Menu when sidebar is minimized/shrunk */}
          {isSlim && communityMenuOpen && (
            <div className="absolute left-full top-0 ml-2.5 z-50 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5 shadow-2xl space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Community
              </div>
              {[
                { label: "Leaderboards", href: "/leaderboard" },
                { label: "Winter & 2027 Event", href: "/christmas" },
                { label: "Seasonal Collections", href: "/collections" },
                { label: "VIP Membership", href: "/vip" },
                { label: "For You", href: "/recommendations" },
                { label: "Articles & Guides", href: "/articles" },
              ].map((sub) => (
                <Link
                  key={sub.href}
                  href={sub.href}
                  onClick={() => setCommunityMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors",
                    isActive(sub.href)
                      ? "bg-[var(--surface-2)] text-foreground font-semibold"
                      : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
                  )}
                >
                  <span className="truncate">{sub.label}</span>
                </Link>
              ))}
            </div>
          )}

          {!isSlim && communityExpanded && (
            <div className="mt-1 space-y-0.5 pl-9 pr-1">
              {[
                { label: "Leaderboards", href: "/leaderboard" },
                { label: "Winter & 2027 Event", href: "/christmas" },
                { label: "Seasonal Collections", href: "/collections" },
                { label: "For You", href: "/recommendations" },
                { label: "Articles", href: "/articles" },
              ].map((sub) => (
                <Link
                  key={sub.href}
                  href={sub.href}
                  className="flex items-center justify-between rounded-md px-2 py-1.5 text-[13px] text-neutral-400 hover:bg-[var(--surface-1)] hover:text-white transition-colors"
                >
                  <span className="truncate">{sub.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ─── Lower Primary Links ─── */}
      <div className="space-y-0.5">
        {[
          { label: "Tags", href: "/tags", icon: Tag },
          ...(showAdmin
            ? [{ label: "Admin", href: "/admin", icon: Shield }]
            : []),
          ...(isAdmin
            ? [{ label: "Site Control", href: "/admin/settings", icon: SlidersHorizontal }]
            : []),
        ].map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
                data-knit-nav-active={active ? "true" : undefined}
                className={cn(
                  "group relative flex items-center rounded-lg transition-colors",
                  isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 type-control",
                  active
                    ? "bg-[var(--surface-2)] text-foreground font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-1)] hover:text-foreground"
                )}
            >
              {item.href === "/tags" ? (
                <ThemeIcon name="tags" className="h-[18px] w-[18px] shrink-0" />
              ) : (
                <item.icon className="h-[18px] w-[18px] shrink-0 stroke-[1.65]" />
              )}
              {!isSlim && <span className="truncate">{item.label}</span>}
              {renderRailTooltip(item.label, isSlim)}
            </Link>
          );
        })}
      </div>

      {/* ─── Bottom Utility Links (Notifications + Color Theme + Support & Settings) ─── */}
      <div className="mt-auto pt-4 space-y-0.5 relative">
        {/* Notifications & Messages Bell (live DB-synced) */}
        <div ref={notifPopoverRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setThemePopoverOpen(false);
              setQuickMenuOpen(false);
              setNotifPopoverOpen((v) => !v);
            }}
            className={cn(
              "group relative flex w-full items-center rounded-lg transition-colors cursor-pointer",
              isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 text-[13px] font-medium",
              notifPopoverOpen
                ? "bg-[var(--surface-2)] text-white"
                : "text-neutral-400 hover:bg-[var(--surface-1)] hover:text-white"
            )}
            aria-label="Notifications and messages"
          >
            <span className="relative inline-flex shrink-0">
              <ThemeIcon name="notifications" className="h-[18px] w-[18px]" />
              {isSlim && unreadCount > 0 && (
                <span
                  className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-mono font-bold leading-none tabular-nums"
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--primary-foreground)",
                  }}
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </span>
            {!isSlim && (
              <>
                <span className="flex-1 text-left truncate">Notifications</span>
                {unreadCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-mono font-bold leading-none tabular-nums shrink-0"
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--primary-foreground)",
                    }}
                  >
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </>
            )}
            {renderRailTooltip(
              unreadCount > 0 ? `Notifications (${unreadCount})` : "Notifications",
              isSlim
            )}
          </button>

          {notifPopoverOpen && (
            <SidenavNotificationsPanel
              open={notifPopoverOpen}
              onClose={() => setNotifPopoverOpen(false)}
              data={notifState}
              className="absolute bottom-full left-0 mb-2 lg:bottom-0 lg:left-full lg:mb-0 lg:ml-2.5 z-50 w-[min(22rem,calc(100vw-2rem))]"
            />
          )}
        </div>

        <div ref={themePopoverRef} className="relative">
          <button
            type="button"
            onClick={() => setThemePopoverOpen((v) => !v)}
            className={cn(
              "group relative flex w-full items-center rounded-lg transition-colors cursor-pointer",
              isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 text-[13px] font-medium",
              themePopoverOpen
                ? "bg-[var(--surface-2)] text-white"
                : "text-neutral-400 hover:bg-[var(--surface-1)] hover:text-white"
            )}
            aria-label="Color Theme"
          >
            <ThemeIcon name="theme" className="h-[18px] w-[18px] shrink-0" />
            {!isSlim && (
              <>
                <span className="flex-1 text-left truncate">Color Theme</span>
                <span
                  className="h-3 w-3 rounded-full border border-white/25 shrink-0"
                  style={{ backgroundColor: activeAccentHex }}
                />
              </>
            )}
            {renderRailTooltip("Color Theme", isSlim)}
          </button>

          {themePopoverOpen && (
            <div
              data-lenis-prevent
              data-lenis-prevent-wheel
              data-lenis-prevent-touch
              onWheel={(e) => e.stopPropagation()}
              className="absolute bottom-full left-0 mb-2 lg:bottom-0 lg:left-full lg:mb-0 lg:ml-2.5 z-50 w-full max-w-[16rem] lg:w-[min(17.5rem,calc(100vw-2.5rem))] lg:max-w-none rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Appearance
                </span>
                <button
                  type="button"
                  onClick={() => setThemePopoverOpen(false)}
                  className="text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
                  aria-label="Close theme picker"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* System / Auto Mode Toggle */}
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1">
                <button
                  type="button"
                  onClick={() => updateSettings({ themeMode: "system" })}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    settings.themeMode === "system"
                      ? "bg-primary text-primary-foreground"
                      : "text-[var(--muted-foreground)] hover:text-foreground"
                  )}
                >
                  System Auto
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ themeMode: "custom" })}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    settings.themeMode !== "system"
                      ? "bg-primary text-primary-foreground"
                      : "text-[var(--muted-foreground)] hover:text-foreground"
                  )}
                >
                  Selected
                </button>
              </div>

              <div
                data-lenis-prevent
                data-lenis-prevent-wheel
                data-lenis-prevent-touch
                onWheel={(e) => e.stopPropagation()}
                className="space-y-2.5 max-h-60 overflow-y-auto overscroll-contain pr-1"
              >
                {[
                  { title: "Winter Knit (5)", list: knitThemes },
                  { title: "Curated (10)", list: curatedThemes },
                  { title: "Classic (9)", list: legacyThemes },
                ].map((group) => (
                  <div key={group.title} className="space-y-1">
                    <div className="px-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
                      {group.title}
                    </div>
                    {group.list.map((t) => {
                      const active =
                        settings.themeMode !== "system" && effectiveThemeKey === t.key;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => {
                            updateSettings({
                              themeMode: "custom",
                              colorTheme: t.key as SiteColorThemeKey,
                              customAccentHex: "",
                              customSecondaryHex: "",
                              customHighlightHex: "",
                            });
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                            active
                              ? "bg-[var(--accent-soft)] text-foreground font-semibold"
                              : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="flex items-center gap-0.5 rounded px-1 py-0.5 border shrink-0"
                              style={{
                                backgroundColor: t.knitPreview?.baseWool || t.bg,
                                borderColor: t.knitPreview?.seamHex || "var(--border)",
                                borderStyle: t.knitPreview ? "dashed" : "solid",
                              }}
                              aria-hidden="true"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-sm"
                                style={{ backgroundColor: t.knitPreview?.patchHex || t.surfaceElevated }}
                              />
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: t.knitPreview?.dotHex || t.accentHex }}
                              />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-xs font-medium text-[var(--muted-foreground)] max-w-[7.5rem] truncate">
                              {getThemeTypographyProfile(t.key).displayLabel}
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              {isKnitNav && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
                    Knit Texture Strength
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "full", label: "Full" },
                        { id: "subtle", label: "Subtle" },
                        { id: "minimal", label: "Minimal" },
                      ] as Array<{ id: KnitTextureStrength; label: string }>
                    ).map((opt) => {
                      const activeOpt =
                        (settings.knitTextureStrength || "full") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={activeOpt}
                          onClick={() =>
                            updateSettings({ knitTextureStrength: opt.id })
                          }
                          className={cn(
                            "rounded-md px-1.5 py-1 text-[11px] font-medium cursor-pointer transition-colors",
                            activeOpt
                              ? "bg-primary text-primary-foreground"
                              : "text-[var(--muted-foreground)] hover:text-foreground"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {effectiveThemeKey.startsWith("christmas-") && settings.themeMode !== "system" && (
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ snowfallEnabled: settings.snowfallEnabled === false })
                  }
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-2.5 py-2 text-[11px] font-medium text-foreground cursor-pointer transition-colors"
                >
                  <span>Snowfall Effect</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                      settings.snowfallEnabled !== false
                        ? "bg-primary text-primary-foreground"
                        : "bg-[var(--surface-3)] text-[var(--muted-foreground)]"
                    )}
                  >
                    {settings.snowfallEnabled !== false ? "On" : "Off"}
                  </span>
                </button>
              )}

              <div className="pt-2 border-t border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
                    Custom Accents
                  </span>
                  {(settings.customAccentHex ||
                    settings.customSecondaryHex ||
                    settings.customHighlightHex) && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          customAccentHex: "",
                          customSecondaryHex: "",
                          customHighlightHex: "",
                        })
                      }
                      className="text-[10px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="flex flex-col items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={activeAccentHex}
                      onChange={(e) => updateSettings({ customAccentHex: e.target.value })}
                      className="h-5 w-8 rounded border-0 bg-transparent cursor-pointer"
                      aria-label="Primary accent color"
                    />
                    <span className="text-[9px] font-mono text-[var(--muted-foreground)]">Primary</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-fA-F]{6}$/.test(settings.customSecondaryHex)
                          ? settings.customSecondaryHex
                          : activeTheme.secondaryHex
                      }
                      onChange={(e) => updateSettings({ customSecondaryHex: e.target.value })}
                      className="h-5 w-8 rounded border-0 bg-transparent cursor-pointer"
                      aria-label="Secondary accent color"
                    />
                    <span className="text-[9px] font-mono text-[var(--muted-foreground)]">Second</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-fA-F]{6}$/.test(settings.customHighlightHex)
                          ? settings.customHighlightHex
                          : activeTheme.highlightHex
                      }
                      onChange={(e) => updateSettings({ customHighlightHex: e.target.value })}
                      className="h-5 w-8 rounded border-0 bg-transparent cursor-pointer"
                      aria-label="Highlight accent color"
                    />
                    <span className="text-[9px] font-mono text-[var(--muted-foreground)]">Accent</span>
                  </label>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomCursorCookiePreference(!customCursorOn)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-2.5 py-2 text-[11px] font-medium text-foreground cursor-pointer transition-colors"
              >
                <span>Theme Custom Cursor</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                    customCursorOn
                      ? "bg-primary text-primary-foreground"
                      : "bg-[var(--surface-3)] text-[var(--muted-foreground)]"
                  )}
                >
                  {customCursorOn ? "On" : "Off"}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <Link
                  href="/settings"
                  onClick={() => setThemePopoverOpen(false)}
                  className="block rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-center text-[11px] font-medium text-foreground hover:bg-[var(--surface-3)] transition-colors"
                >
                  Appearance
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setThemePopoverOpen(false);
                    openCookieSettingsModal();
                  }}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-center text-[11px] font-medium text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-3)] transition-colors cursor-pointer"
                >
                  Cookies
                </button>
              </div>
            </div>
          )}
        </div>

        {[
          {
            label: "VIP",
            href: "/vip",
            themeIcon: "vip" as ThemeIconName,
          },
          { label: "Support", href: "/contact", themeIcon: "support" as ThemeIconName },
          { label: "Settings", href: "/settings", themeIcon: "settings" as ThemeIconName },
        ].map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
                data-knit-nav-active={active ? "true" : undefined}
                className={cn(
                  "group relative flex items-center rounded-lg transition-colors",
                  isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 type-control",
                  active
                    ? "bg-[var(--surface-2)] text-foreground font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-1)] hover:text-foreground"
                )}
            >
              <ThemeIcon name={item.themeIcon} className="h-[18px] w-[18px] shrink-0" />
              {!isSlim && <span className="truncate">{item.label}</span>}
              {renderRailTooltip(item.label, isSlim)}
            </Link>
          );
        })}

        {user && (
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign Out"
            className={cn(
              "group relative flex w-full items-center rounded-lg text-neutral-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer",
              isSlim ? "mx-auto h-10 w-10 justify-center" : "gap-2.5 px-2.5 py-2 text-[13px] font-medium"
            )}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0 stroke-[1.65]" />
            {!isSlim && <span className="truncate">Sign Out</span>}
            {renderRailTooltip("Sign Out", isSlim)}
          </button>
        )}

        {/* ─── Polished Bottom Profile Dock Card ─── */}
        <div className="mt-2 border-t border-white/[0.08] pt-2.5">
          {user ? (
            <Link
              href="/profile"
              title={`${displayName} (@${username})`}
              className={cn(
                "group relative flex items-center transition-all duration-200",
                isSlim
                  ? "mx-auto h-10 w-10 justify-center rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/[0.1]"
                  : "gap-2.5 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-white/[0.06] to-white/[0.02] hover:from-white/[0.1] p-2 shadow-sm"
              )}
            >
              <div className="relative h-9 w-9 shrink-0">
                <div
                  className={cn(
                    "grid h-9 w-9 place-items-center overflow-visible border border-white/15 text-xs font-black text-white shadow",
                    avatarShape === "circle" ? "rounded-full" : "rounded-xl"
                  )}
                  style={{
                    background: `linear-gradient(135deg, ${activeAccentHex}, var(--surface-2))`,
                  }}
                >
                  <MemberPortrait personal id={user?.id} size={36} avatarUrl={avatarUrl} displayName={displayName} framing={avatarFrame}/>
                </div>
                <span
                  className={cn(
                    "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--sidebar)]",
                    presence === "online"
                      ? "bg-emerald-500"
                      : presence === "idle"
                        ? "bg-amber-400"
                        : presence === "dnd"
                          ? "bg-rose-500"
                          : "bg-neutral-500"
                  )}
                />
              </div>

              {!isSlim && (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white leading-tight group-hover:text-white">
                      {displayName}
                    </div>
                    <div className="truncate text-[10px] font-mono text-neutral-400 leading-tight mt-0.5">
                      @{username}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-neutral-500 transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
                </>
              )}

              {renderRailTooltip(`${displayName} — Profile`, isSlim)}
            </Link>
          ) : (
            <Link
              href="/auth"
              className={cn(
                "group relative flex items-center justify-center transition-all duration-200",
                isSlim
                  ? "mx-auto h-10 w-10 rounded-xl border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.14]"
                  : "gap-2 rounded-2xl border border-white/15 bg-gradient-to-r from-white/[0.08] to-white/[0.04] hover:from-white/[0.14] px-3 py-2.5 text-xs font-bold text-white"
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              {!isSlim && <span>Sign In / Profile</span>}
              {renderRailTooltip("Sign In", isSlim)}
            </Link>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Viewport-Pinned Sidenav + Matching Layout Spacer (Immune to body scroll-lock from dropdowns/dialogs) */}
      <div
        aria-hidden="true"
        data-sidenav-spacer=""
        data-sidenav-ready={hydrated ? "1" : "0"}
        className={cn(
          "hidden lg:block shrink-0",
          animatingToggle && "transition-[width] duration-200",
          collapsed ? "w-[68px]" : "w-[256px]"
        )}
      />
      <aside
        data-lenis-prevent
        data-sidenav-aside=""
        data-knit-sidenav="true"
        data-knit-sidenav-rail="true"
        data-sidenav-ready={hydrated ? "1" : "0"}
        className={cn(
          "hidden lg:flex fixed inset-y-0 left-0 h-[100dvh] shrink-0 flex-col overflow-visible border-r border-[var(--border)] bg-[var(--sidebar)] z-40",
          animatingToggle && "transition-[width] duration-200",
          collapsed ? "w-[68px]" : "w-[256px]"
        )}
      >
        {hydrated ? (
          renderSidenavBody(collapsed)
        ) : (
          <>
            <div data-sidenav-pre-slim="" className="hidden h-full flex-col">
              {renderSidenavBody(true)}
            </div>
            <div data-sidenav-pre-full="" className="flex h-full flex-col">
              {renderSidenavBody(false)}
            </div>
          </>
        )}
      </aside>

      {/* Mobile Compact Header + Slide-Out Sidenav Drawer */}
      <header
        data-knit-sidenav="true"
        className="lg:hidden sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--sidebar)] px-4"
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="grid h-10 w-10 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/home" className="flex items-center">
            <BrandLogo size="sm" withWordmark />
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            className="grid h-10 w-10 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
          >
            <ThemeIcon name="search" className="h-4.5 w-4.5" />
          </button>
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="relative grid h-10 w-10 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
          >
            <ThemeIcon name="notifications" className="h-4.5 w-4.5" />
            {unreadCount > 0 && (
              <span
                className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-mono font-bold leading-none tabular-nums"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--primary-foreground)",
                }}
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Link>
          <Link
            href={user ? "/profile" : "/auth"}
            className="grid h-9 w-9 place-items-center overflow-visible rounded-full border border-[var(--border)] bg-primary text-[11px] font-bold text-primary-foreground"
          >
            {avatarUrl ? (
              <MemberPortrait personal id={user?.id} size={36} avatarUrl={avatarUrl} displayName={displayName} framing={avatarFrame}/>
            ) : (
              initials
            )}
          </Link>
        </div>
      </header>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          data-lenis-prevent
        >
          <div
            className="sidenav-backdrop-in fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            data-lenis-prevent
            data-knit-sidenav="true"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="sidenav-drawer-in relative z-10 flex h-[100dvh] max-h-[100dvh] w-[min(280px,86vw)] max-w-[86vw] flex-col overflow-y-auto overflow-x-hidden overscroll-contain border-r border-white/10 bg-[var(--sidebar)] shadow-2xl no-scrollbar"
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-2.5 top-3.5 z-20 grid h-7 w-7 place-items-center rounded-md bg-white/[0.06] text-neutral-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidenavBody(false)}
          </aside>
        </div>
      )}

      {/* Search Modal (Ctrl+K / ⌘K) */}
      {searchOpen && (
        <Suspense fallback={null}>
          <NavbarSearch open={searchOpen} onOpenChange={setSearchOpen} />
        </Suspense>
      )}
    </>
  );
}
