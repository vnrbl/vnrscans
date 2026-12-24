"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Crown,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  Tags,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { adminHref } from "@/lib/admin-routing";

type QuickSeriesItem = {
  id: string;
  slug: string;
  title: string;
  type: string;
  chapterCount: number;
};

type CommandItem = {
  id: string;
  group: string;
  label: string;
  subtitle: string;
  href: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
};

const STATIC_COMMANDS: CommandItem[] = [
  {
    id: "overview",
    group: "Overview",
    label: "Operational Dashboard",
    subtitle: "KPIs, publishing health, moderation queue, and pipeline status",
    href: "/admin",
    keywords: "dashboard home overview kpi metrics health",
    icon: LayoutDashboard,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "series",
    group: "Content Studio",
    label: "Series Library",
    subtitle: "Search, filter, create, and open full 6-tab series workspaces",
    href: "/admin/series",
    keywords: "series catalog manga manhwa manhua library",
    icon: FolderKanban,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "chapters",
    group: "Content Studio",
    label: "Chapters & Volumes",
    subtitle: "Inspect chapter manifests, release stages, page ordering, and revisions",
    href: "/admin/chapters",
    keywords: "chapters volumes episodes pages manifest",
    icon: CheckSquare,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "upload",
    group: "Content Studio",
    label: "Upload & Publishing Studio",
    subtitle: "ZIP/CBZ/folder comic upload, Webtoon splitter, scheduling, and R2 staging",
    href: "/admin/upload",
    keywords: "upload chapter zip cbz r2 publish schedule",
    icon: UploadCloud,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "pipeline",
    group: "Content Studio",
    label: "Release Pipeline & Calendar",
    subtitle: "Track raw, translation, redraw, typesetting, QC, and scheduled drops",
    href: "/admin/pipeline",
    keywords: "pipeline workflow calendar schedule drafts qc",
    icon: CalendarClock,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "novels",
    group: "Content Studio",
    label: "Novels Studio",
    subtitle: "Dedicated light-novel prose editor, DOCX import, and volume chapters",
    href: "/admin/novels",
    keywords: "novels prose light novel docx markdown",
    icon: BookOpen,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "media",
    group: "Content Studio",
    label: "Media Library",
    subtitle: "Manage series covers, banners, R2 assets, and asset provenance",
    href: "/admin/media",
    keywords: "media covers images r2 storage banners",
    icon: ImageIcon,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "taxonomy",
    group: "Content Studio",
    label: "Genres, Tags & Creators",
    subtitle: "Curate canonical genres, themes/tags, authors, and artists",
    href: "/admin/taxonomy",
    keywords: "genres tags authors artists publishers taxonomy",
    icon: Tags,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "integrity",
    group: "Content Studio",
    label: "Content Integrity & QA",
    subtitle: "Verify asset hashes, sample vs verified manifests, and DB counters",
    href: "/admin/integrity",
    keywords: "integrity qa hash duplicates sample audit",
    icon: ShieldCheck,
    roles: ["admin", "moderator", "uploader"],
  },
  {
    id: "presentation",
    group: "Presentation / CMS",
    label: "Presentation, Hero & Themes",
    subtitle: "Homepage layout, hero spotlight, 19 theme scenes, branding, announcements, SEO",
    href: "/admin/presentation",
    keywords: "cms homepage hero themes branding announcements seo settings",
    icon: Palette,
    roles: ["admin"],
  },
  {
    id: "community",
    group: "Community",
    label: "Users, Staff Roles & Moderation",
    subtitle: "Staff role matrix, reader accounts, comment reports, and series requests",
    href: "/admin/community",
    keywords: "users staff roles permissions moderation comments reports bans",
    icon: Users,
    roles: ["admin", "moderator"],
  },
  {
    id: "progression",
    group: "Progression & Cosmetics",
    label: "Progression, Seasons & Cosmetics",
    subtitle: "Cultivation realms, seasonal leaderboards, collectible sets, and grants",
    href: "/admin/progression",
    keywords: "progression cosmetics frames badges realms leaderboard christmas doomsday",
    icon: Sparkles,
    roles: ["admin"],
  },
  {
    id: "commerce",
    group: "Commerce",
    label: "VIP Tiers & Subscriptions",
    subtitle: "VIP plans, entitlements, active subscribers, and sandbox gateways",
    href: "/admin/commerce",
    keywords: "vip commerce plans subscriptions billing payments",
    icon: Crown,
    roles: ["admin"],
  },
  {
    id: "operations",
    group: "Operations",
    label: "System Health, Cache, Recycle Bin & Audit Logs",
    subtitle: "DB/R2 status, ISR cache purge, tombstone restore, and versioned activity logs",
    href: "/admin/operations",
    keywords: "operations health cache purge recycle bin restore audit logs",
    icon: Activity,
    roles: ["admin"],
  },
];

export function AdminCommandPalette({
  open,
  onOpenChange,
  userRoles,
  hostname,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  userRoles: string[];
  hostname?: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [seriesResults, setSeriesResults] = useState<QuickSeriesItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSeriesResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/admin/series?q=${encodeURIComponent(trimmed)}&pageSize=6`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { items?: QuickSeriesItem[] };
        setSeriesResults(Array.isArray(json.items) ? json.items : []);
      } catch {
        // aborted or network error
      }
    }, 150);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const filteredCommands = useMemo(() => {
    const allowed = STATIC_COMMANDS.filter((item) =>
      item.roles.some((r) => userRoles.includes(r))
    );
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query, userRoles]);

  const combinedEntries = useMemo(() => {
    const navEntries = filteredCommands.map((cmd) => ({
      id: `cmd:${cmd.id}`,
      group: cmd.group,
      label: cmd.label,
      subtitle: cmd.subtitle,
      href: adminHref(cmd.href, hostname),
      icon: cmd.icon,
    }));
    const seriesEntries = seriesResults.map((s) => ({
      id: `series:${s.id}`,
      group: "Series Workspace",
      label: s.title,
      subtitle: `${s.type.toUpperCase()} · ${s.chapterCount} chapters · /${s.slug}`,
      href: adminHref(`/admin/series/${s.id}`, hostname),
      icon: FileText,
    }));
    return [...seriesEntries, ...navEntries];
  }, [filteredCommands, seriesResults, hostname]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [combinedEntries.length]);

  if (!open) return null;

  const triggerSelect = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Admin Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[10vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <div className="adm-card-elevated w-full max-w-xl overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--adm-border-subtle)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--adm-text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  combinedEntries.length ? (prev + 1) % combinedEntries.length : 0
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  combinedEntries.length
                    ? (prev - 1 + combinedEntries.length) % combinedEntries.length
                    : 0
                );
              } else if (e.key === "Enter" && combinedEntries[selectedIndex]) {
                e.preventDefault();
                triggerSelect(combinedEntries[selectedIndex].href);
              }
            }}
            placeholder="Jump to work group, search series by title/slug, or open Upload Studio…"
            className="w-full bg-transparent text-[14px] text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none py-1"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={() => onOpenChange(false)}
            className="adm-btn adm-btn-ghost adm-btn-sm"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          {combinedEntries.length === 0 ? (
            <div className="py-8 text-center text-[13.5px] text-[var(--adm-text-secondary)]">
              No matching admin tools or series found for “{query}”.
            </div>
          ) : (
            combinedEntries.map((entry, idx) => {
              const Icon = entry.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => triggerSelect(entry.href)}
                  className={`w-full text-left flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                    active
                      ? "bg-[var(--adm-bg-selected)] text-[var(--adm-text-primary)]"
                      : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] text-[var(--adm-text-primary)]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-medium text-[var(--adm-text-primary)] truncate">
                          {entry.label}
                        </span>
                        <span className="text-[12px] text-[var(--adm-text-muted)]">
                          {entry.group}
                        </span>
                      </div>
                      <div className="text-[12.5px] text-[var(--adm-text-secondary)] truncate">
                        {entry.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--adm-text-muted)]" />
                </button>
              );
            })
          )}
        </div>

        <div className="border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3.5 py-2 flex items-center justify-between text-[12px] text-[var(--adm-text-muted)]">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="adm-mono">admin.vnrscans.com</span>
        </div>
      </div>
    </div>
  );
}
