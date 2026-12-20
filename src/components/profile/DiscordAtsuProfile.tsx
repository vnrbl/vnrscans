"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Camera,
  Check,
  Circle,
  Clock,
  Eye,
  EyeOff,
  Heart,
  Layers,
  MinusCircle,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { uploadReaderAvatar } from "@/lib/avatar-upload";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import {
  BANNER_PRESETS,
  PRESENCE_META,
  PROFILE_SYNC_EVENT,
  loadLocalProfilePrefs,
  loadLocalRoles,
  saveLocalProfilePrefs,
  type LocalProfilePrefs,
  type PresenceStatus,
} from "@/lib/roles-store";
import { ReadingHeatmap } from "@/components/profile/ReadingHeatmap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type ProfileTab = "overview" | "bookmarks" | "history" | "lists" | "customize";
type BookmarkStatus = "all" | "reading" | "completed" | "plan_to_read" | "paused" | "dropped";

interface ReaderList {
  id: string;
  title: string;
  emoji: string;
  description: string;
  seriesSlugs: string[];
  views: number;
  likes: number;
}

const LISTS_STORAGE_KEY = "mommyscans_reader_lists_v1";

const DEFAULT_LISTS: ReaderList[] = [
  {
    id: "list-top-picks",
    title: "Peak Manhwa & Action",
    emoji: "🔥",
    description: "My highest-rated bingeable series on MommyScans.",
    seriesSlugs: DEMO_SERIES.slice(0, 5).map((s) => s.slug),
    views: 1240,
    likes: 86,
  },
  {
    id: "list-night-reads",
    title: "Late-Night Favorites",
    emoji: "🌙",
    description: "Atmospheric fantasy & regression reads.",
    seriesSlugs: DEMO_SERIES.slice(1, 5).concat(DEMO_SERIES.slice(0, 1)).map((s) => s.slug),
    views: 682,
    likes: 41,
  },
];

const READER_BADGES = [
  { label: "Verified", color: "#38bdf8", desc: "Confirmed reader account" },
  { label: "Early Reader", color: "#a855f7", desc: "Joined during Season 1" },
  { label: "Manhwa Devotee", color: "#ec4899", desc: "50+ chapters read" },
  { label: "Binge Master", color: "#f59e0b", desc: "7-day reading streak" },
];

const TYPE_COLORS: Record<string, string> = {
  manhwa: "#3b82f6",
  manhua: "#a855f7",
  manga: "#f97316",
  novel: "#10b981",
};

function PresenceDot({ status }: { status: PresenceStatus }) {
  if (status === "online") return <Circle className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />;
  if (status === "idle") return <Moon className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />;
  if (status === "dnd") return <MinusCircle className="h-3.5 w-3.5 text-rose-500" />;
  return <EyeOff className="h-3.5 w-3.5 text-neutral-400" />;
}

/**
 * atsu.moe-style diagonal-sliced multi-cover collage User List card.
 */
function CollageListCard({
  list,
  authorName,
  onDelete,
}: {
  list: ReaderList;
  authorName: string;
  onDelete?: () => void;
}) {
  const covers = list.seriesSlugs
    .map((slug) => DEMO_SERIES.find((s) => s.slug === slug)?.cover_url)
    .filter(Boolean) as string[];
  const displayCovers = (covers.length > 0 ? covers : DEMO_SERIES.map((s) => s.cover_url)).slice(0, 5);

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#141419] hover:border-white/25 transition-all">
      <div className="relative h-40 w-full overflow-hidden bg-black flex">
        {displayCovers.map((url, idx) => (
          <div
            key={`${list.id}-${idx}`}
            className="relative flex-1 overflow-hidden -mx-1.5"
            style={{
              transform: "skewX(-8deg)",
              borderLeft: idx > 0 ? "2px solid #0b0b10" : undefined,
            }}
          >
            <img
              src={url}
              alt=""
              className="h-full w-[135%] max-w-none -ml-[17%] object-cover object-top transition-transform duration-300 group-hover:scale-105"
              style={{ transform: "skewX(8deg)" }}
            />
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b10] via-[#0b0b10]/35 to-transparent" />
        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-base font-bold text-white drop-shadow">
              {list.title} <span className="ml-0.5">{list.emoji}</span>
            </div>
            <div className="text-[11px] text-neutral-300 line-clamp-1">{list.description}</div>
          </div>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black/70 text-neutral-400 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Delete list"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between px-3.5 py-2.5 text-[11px] text-neutral-400">
        <div className="flex items-center gap-3 font-mono">
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3 w-3" /> {list.views.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1">
            <Heart className="h-3 w-3" /> {list.likes}
          </span>
          <span className="inline-flex items-center gap-1">
            <Layers className="h-3 w-3" /> {list.seriesSlugs.length}
          </span>
        </div>
        <span className="rounded-full bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[10px] font-medium text-neutral-200">
          {authorName}
        </span>
      </div>
    </div>
  );
}

/**
 * Clean SVG Donut Chart for Series Types (Manhwa / Manhua / Manga / Novel).
 */
function SeriesTypeDonut() {
  const data = [
    { key: "manhwa", label: "Manhwa", pct: 64, color: TYPE_COLORS.manhwa },
    { key: "manhua", label: "Manhua", pct: 20, color: TYPE_COLORS.manhua },
    { key: "manga", label: "Manga", pct: 12, color: TYPE_COLORS.manga },
    { key: "novel", label: "Novel", pct: 4, color: TYPE_COLORS.novel },
  ];

  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          {data.map((seg) => {
            const len = (seg.pct / 100) * c;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={seg.key}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth="12"
                strokeDasharray={`${len} ${c}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-black text-white">100%</span>
          <span className="text-[9px] font-mono uppercase text-neutral-400">Types</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 flex-1 min-w-[180px]">
        {data.map((d) => (
          <div key={d.key} className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: d.color }}
              />
              {d.label}
            </span>
            <span className="font-mono font-semibold text-white">{d.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiscordAtsuProfile() {
  const { user, loading: authLoading } = useAuth();
  const { settings } = useReaderSettings();

  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [bmFilter, setBmFilter] = useState<BookmarkStatus>("all");
  const [prefs, setPrefs] = useState<LocalProfilePrefs>(() => loadLocalProfilePrefs());
  const [lists, setLists] = useState<ReaderList[]>(DEFAULT_LISTS);
  const [createOpen, setCreateOpen] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");
  const [newListEmoji, setNewListEmoji] = useState("✨");
  const [newListDesc, setNewListDesc] = useState("");
  const [newListSlugs, setNewListSlugs] = useState<string[]>(
    DEMO_SERIES.slice(0, 3).map((s) => s.slug)
  );
  const [historyItems, setHistoryItems] = useState(() =>
    DEMO_SERIES.slice(0, 5).map((s, idx) => ({
      slug: s.slug,
      title: s.title,
      cover_url: s.cover_url,
      type: s.type,
      chapter: Math.max(1, (s.chapters?.length || 5) - idx),
      updated: `${idx + 1}h ago`,
    }))
  );

  const [accentHex, setAccentHex] = useState("#a855f7");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarSelected = async (file?: File | null) => {
    if (!file) return;
    setAvatarUploading(true);
    try {
      const url = await uploadReaderAvatar(file, user?.id);
      const next = { ...prefs, avatarUrl: url };
      setPrefs(next);
      saveLocalProfilePrefs(next);
      toast.success("Profile picture updated!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload profile picture");
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = () => {
    const next = { ...prefs, avatarUrl: "" };
    setPrefs(next);
    saveLocalProfilePrefs(next);
    toast.success("Profile picture removed");
  };
  useEffect(() => {
    setPrefs(loadLocalProfilePrefs());
    try {
      const saved = window.localStorage.getItem(LISTS_STORAGE_KEY);
      if (saved) setLists(JSON.parse(saved));
    } catch {}
    const sync = () => setPrefs(loadLocalProfilePrefs());
    window.addEventListener(PROFILE_SYNC_EVENT, sync);
    return () => window.removeEventListener(PROFILE_SYNC_EVENT, sync);
  }, []);

  useEffect(() => {
    if (settings.customAccentHex && /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex)) {
      setAccentHex(settings.customAccentHex);
    } else {
      setAccentHex("#a855f7");
    }
  }, [settings.customAccentHex]);

  const username = useMemo(() => {
    return String(user?.user_metadata?.username || user?.email?.split("@")[0] || "reader");
  }, [user]);

  const displayName = prefs.displayName || username;
  const initials = displayName.slice(0, 2).toUpperCase();
  const topRoles = useMemo(() => {
    if (typeof window === "undefined") return [];
    return loadLocalRoles().slice(0, 2);
  }, []);

  const persistLists = (next: ReaderList[]) => {
    setLists(next);
    try {
      window.localStorage.setItem(LISTS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const handleCreateList = () => {
    if (!newListTitle.trim()) {
      toast.error("Give your list a title");
      return;
    }
    const created: ReaderList = {
      id: `list-${Date.now()}`,
      title: newListTitle.trim(),
      emoji: newListEmoji.trim() || "📚",
      description: newListDesc.trim() || "Curated reading collection.",
      seriesSlugs: newListSlugs.length > 0 ? newListSlugs : [DEMO_SERIES[0]?.slug || "solo-leveling"],
      views: 1,
      likes: 0,
    };
    persistLists([created, ...lists]);
    setCreateOpen(false);
    setNewListTitle("");
    setNewListDesc("");
    toast.success(`Created list "${created.title}"`);
  };

  const handleSaveCustomize = () => {
    saveLocalProfilePrefs(prefs);
    toast.success("Reader profile updated");
  };

  if (authLoading) {
    return (
      <div className="flex h-[55vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const bannerIsGradient = prefs.bannerUrl.startsWith("linear-gradient");

  return (
    <div className="min-h-screen pb-24">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* atsu.moe-Style Public Reader Profile Hero */}
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d14]/95 shadow-2xl">
          <div className="relative h-36 sm:h-52 w-full overflow-hidden bg-black">
            {bannerIsGradient ? (
              <div className="h-full w-full" style={{ backgroundImage: prefs.bannerUrl }} />
            ) : (
              <img
                src={prefs.bannerUrl || "/brand/mommyscans-hero.jpg?v=2k"}
                alt=""
                className="h-full w-full object-cover object-top"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d14] via-[#0d0d14]/35 to-transparent" />
            <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 backdrop-blur-md px-2.5 py-1 text-[11px] font-mono text-neutral-200">
                <Eye className="h-3 w-3" /> 14.2K views
              </span>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/65 hover:bg-white/15 backdrop-blur-md px-3 py-1 text-xs font-medium text-white transition-colors"
              >
                <Settings className="h-3.5 w-3.5" />
                User Settings
              </Link>
            </div>
          </div>

          <div className="relative px-5 sm:px-8 pb-6 -mt-12 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                {/* atsu.moe Rounded-Square Overlapping Avatar with Photo Upload */}
                <div className="relative group">
                  <div
                    className="grid h-20 w-20 sm:h-28 sm:w-28 place-items-center overflow-hidden rounded-2xl border-4 border-[#0d0d14] text-2xl sm:text-3xl font-black text-white shadow-xl"
                    style={{
                      background: `linear-gradient(135deg, ${accentHex}, #13131f)`,
                    }}
                  >
                    {prefs.avatarUrl ? (
                      <img
                        src={prefs.avatarUrl}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={avatarUploading}
                    aria-label="Upload profile picture"
                    title="Upload profile picture"
                    className="absolute inset-1 flex items-center justify-center rounded-xl bg-black/60 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Camera className="h-5 w-5 sm:h-6 sm:w-6" />
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleAvatarSelected(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <span
                    className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-[#0d0d14] bg-[#14141d]"
                    title={PRESENCE_META[prefs.presence].label}
                  >
                    <PresenceDot status={prefs.presence} />
                  </span>
                </div>

                <div className="pb-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                      {displayName}
                    </h1>
                    <ShieldCheck className="h-5 w-5 text-sky-400" />
                  </div>
                  <div className="text-xs text-neutral-400 font-mono">
                    @{username} • <span className="text-neutral-200">128 followers</span> •{" "}
                    <span className="text-neutral-200">42 following</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Horizontal atsu.moe Badge Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {READER_BADGES.map((b) => (
                <span
                  key={b.label}
                  title={b.desc}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-neutral-100"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: b.color }}
                  />
                  {b.label}
                </span>
              ))}
              {topRoles.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] font-medium"
                  style={{ color: r.color }}
                >
                  ● {r.name}
                </span>
              ))}
            </div>

            {prefs.bio && (
              <p className="text-sm text-neutral-300 max-w-2xl leading-relaxed">
                {prefs.bio}
              </p>
            )}
          </div>
        </div>

        {/* 6-KPI Summary Row (atsu.moe style) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: "Series Read", value: "24" },
            { label: "Chapters", value: "412" },
            { label: "Bookmarks", value: String(DEMO_SERIES.length) },
            { label: "Read Time", value: "38h" },
            { label: "My Lists", value: String(lists.length) },
            { label: "Days Active", value: "19" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-white/10 bg-[#0d0d14]/90 px-4 py-3 text-center"
            >
              <div className="text-xl font-black text-white tabular-nums">{kpi.value}</div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mt-0.5">
                {kpi.label}
              </div>
            </div>
          ))}
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-white/10 bg-[#0d0d14]/90 p-1.5">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "bookmarks", label: "Bookmarks" },
              { id: "history", label: "History" },
              { id: "lists", label: `My Lists (${lists.length})` },
              { id: "customize", label: "Customize" },
            ] as Array<{ id: ProfileTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                activeTab === t.id
                  ? "bg-white/12 text-white"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6 min-w-0">
            <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr] items-stretch">
              <div className="rounded-2xl border border-white/10 bg-[#0d0d14]/90 p-5 space-y-4 min-w-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                    Series Types
                  </h2>
                  <Sparkles className="h-4 w-4 text-purple-400" />
                </div>
                <SeriesTypeDonut />
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0d0d14]/90 p-5 space-y-3 min-w-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                    Featured User Lists
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("lists")}
                    className="text-xs font-medium text-purple-300 hover:text-purple-200 cursor-pointer"
                  >
                    View all →
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {lists.slice(0, 2).map((l) => (
                    <CollageListCard key={l.id} list={l} authorName={displayName} />
                  ))}
                </div>
              </div>
            </div>

            {/* Full-Width Responsive Reading Activity Section */}
            <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d0d14]/90 p-4 sm:p-6">
              <ReadingHeatmap />
            </div>
          </div>
        )}

        {/* TAB 2: BOOKMARKS */}
        {activeTab === "bookmarks" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "reading", "completed", "plan_to_read", "paused", "dropped"] as BookmarkStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setBmFilter(st)}
                  className={`rounded-full border px-3 py-1 text-xs capitalize cursor-pointer transition-colors ${
                    bmFilter === st
                      ? "border-purple-500 bg-purple-500/20 text-white"
                      : "border-white/10 bg-[#0d0d14] text-neutral-400 hover:text-white"
                  }`}
                >
                  {st.replace("_", " ")}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {DEMO_SERIES.map((s) => (
                <Link
                  key={s.slug}
                  href={`/title/${s.slug}`}
                  className="group space-y-2"
                >
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-black">
                    <img
                      src={s.cover_url}
                      alt={s.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent p-2.5 flex items-center justify-between text-[10px]">
                      <span
                        className="rounded px-1.5 py-0.5 font-mono font-bold uppercase text-white"
                        style={{ backgroundColor: TYPE_COLORS[s.type] || "#a855f7" }}
                      >
                        {s.type}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-amber-300 font-semibold">
                        <Star className="h-2.5 w-2.5 fill-amber-300" />
                        {Number(s.rating_average || 4.8).toFixed(1)}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-white line-clamp-1 group-hover:text-purple-300 transition-colors">
                    {s.title}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: HISTORY */}
        {activeTab === "history" && (
          <div className="rounded-2xl border border-white/10 bg-[#0d0d14]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-purple-400" />
                Recent Reading History
              </h2>
              {historyItems.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setHistoryItems([]);
                    toast.success("Reading history cleared");
                  }}
                  className="border-white/15 text-xs"
                >
                  Clear History
                </Button>
              )}
            </div>

            {historyItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-500">
                No reading history yet. Start reading any chapter to track progress here.
              </div>
            ) : (
              <div className="space-y-2">
                {historyItems.map((h) => (
                  <Link
                    key={h.slug}
                    href={`/title/${h.slug}`}
                    className="flex items-center gap-3.5 rounded-xl border border-white/[0.08] bg-black/35 hover:border-purple-500/40 p-2.5 transition-colors"
                  >
                    <img
                      src={h.cover_url}
                      alt={h.title}
                      className="h-16 w-11 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">{h.title}</div>
                      <div className="text-xs text-neutral-400">
                        Chapter {h.chapter} • {h.updated}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-purple-600/20 border border-purple-500/30 px-2.5 py-1 text-xs font-semibold text-purple-200">
                      <BookOpen className="h-3 w-3" />
                      Continue
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MY LISTS (atsu.moe Diagonal Collage Lists) */}
        {activeTab === "lists" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Custom User Lists</h2>
              <Button
                size="sm"
                onClick={() => setCreateOpen(true)}
                className="bg-purple-600 hover:bg-purple-500 text-xs"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Create List
              </Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {lists.map((l) => (
                <CollageListCard
                  key={l.id}
                  list={l}
                  authorName={displayName}
                  onDelete={() => {
                    persistLists(lists.filter((x) => x.id !== l.id));
                    toast.success("List deleted");
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: CUSTOMIZE */}
        {activeTab === "customize" && (
          <div className="rounded-2xl border border-white/10 bg-[#0d0d14]/90 p-5 sm:p-6 space-y-5">
            {/* Profile Picture Upload Card */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-white/10 bg-black/35 p-4">
              <div
                className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/15 text-xl font-black text-white"
                style={{
                  background: `linear-gradient(135deg, ${accentHex}, #13131f)`,
                }}
              >
                {prefs.avatarUrl ? (
                  <img
                    src={prefs.avatarUrl}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <div className="text-sm font-bold text-white">Profile Picture</div>
                  <div className="text-xs text-neutral-400">
                    JPG, PNG, WebP, or GIF (auto-cropped square &amp; optimized to 256×256 WebP).
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={avatarUploading}
                    className="bg-purple-600 hover:bg-purple-500 text-xs"
                  >
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                    {avatarUploading ? "Uploading..." : "Upload Photo"}
                  </Button>
                  {prefs.avatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleRemoveAvatar}
                      className="border-rose-500/30 text-rose-300 text-xs"
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  )}
                </div>
                <Input
                  value={prefs.avatarUrl || ""}
                  onChange={(e) => setPrefs({ ...prefs, avatarUrl: e.target.value })}
                  placeholder="Or paste an image URL (https://...)"
                  className="h-8 bg-black/50 border-white/15 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Display Name</Label>
                <Input
                  value={prefs.displayName}
                  onChange={(e) => setPrefs({ ...prefs, displayName: e.target.value })}
                  className="bg-black/50 border-white/15"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Online Status</Label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["online", "idle", "dnd", "invisible"] as PresenceStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPrefs({ ...prefs, presence: st })}
                      className={`rounded-lg border py-2 text-[11px] capitalize cursor-pointer ${
                        prefs.presence === st
                          ? "border-purple-500 bg-purple-500/20 text-white"
                          : "border-white/10 bg-black/40 text-neutral-400"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Bio</Label>
              <Textarea
                value={prefs.bio}
                onChange={(e) => setPrefs({ ...prefs, bio: e.target.value })}
                rows={3}
                className="bg-black/50 border-white/15 text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-neutral-300">Profile Banner Preset</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {BANNER_PRESETS.slice(0, 4).map((b) => {
                  const active = prefs.bannerUrl === b.url;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setPrefs({ ...prefs, bannerUrl: b.url })}
                      className={`relative h-14 overflow-hidden rounded-xl border cursor-pointer ${
                        active ? "border-purple-400 ring-2 ring-purple-500/40" : "border-white/10"
                      }`}
                    >
                      <img src={b.url} alt={b.label} className="h-full w-full object-cover" />
                      {active && (
                        <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-purple-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button onClick={handleSaveCustomize} className="bg-purple-600 hover:bg-purple-500 text-xs">
              Save Reader Profile
            </Button>
          </div>
        )}
      </div>

      {/* Create List Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0e0e16] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create User List</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-[1fr_72px] gap-2">
              <Input
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
                placeholder="List title"
                className="bg-black/50 border-white/15"
              />
              <Input
                value={newListEmoji}
                onChange={(e) => setNewListEmoji(e.target.value)}
                placeholder="🔥"
                className="bg-black/50 border-white/15 text-center"
              />
            </div>
            <Input
              value={newListDesc}
              onChange={(e) => setNewListDesc(e.target.value)}
              placeholder="Short description..."
              className="bg-black/50 border-white/15 text-xs"
            />
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Select Series for Collage</Label>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_SERIES.map((s) => {
                  const picked = newListSlugs.includes(s.slug);
                  return (
                    <button
                      key={s.slug}
                      type="button"
                      onClick={() =>
                        setNewListSlugs((prev) =>
                          picked ? prev.filter((x) => x !== s.slug) : [...prev, s.slug]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                        picked
                          ? "border-purple-500 bg-purple-500/20 text-white"
                          : "border-white/10 text-neutral-400"
                      }`}
                    >
                      {s.title}
                    </button>
                  );
                })}
              </div>
            </div>
            <Button onClick={handleCreateList} className="w-full bg-purple-600 hover:bg-purple-500 text-xs">
              Create Collage List
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
