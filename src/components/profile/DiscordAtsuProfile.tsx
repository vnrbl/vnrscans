"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  Bookmark,
  BookOpen,
  Camera,
  History,
  LayoutDashboard,
  List,
  Check,
  Circle,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Film,
  Flame,
  Heart,
  Layers,
  MinusCircle,
  Moon,
  Move,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
  X,
  BarChart3,
  MessageSquare,
  Plug,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useVipAccess } from "@/hooks/useVipAccess";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import {
  SocialLinksDisplay,
  SocialLinksEditor,
  type SocialLinksData,
  type SocialPlatformKey,
} from "@/components/profile/SocialLinks";
import {
  clearStoredAvatarBlob,
  uploadReaderAvatar,
} from "@/lib/avatar-upload";
import { AvatarMedia } from "@/components/profile/AvatarMedia";
import { MediaAdjustModal } from "@/components/profile/MediaAdjustModal";
import {
  clearStoredBannerBlob,
  resolveProfileBannerMedia,
  uploadProfileBanner,
} from "@/lib/banner-storage";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import {
  BANNER_PRESETS,
  DEFAULT_AVATAR_FRAME,
  DEFAULT_BANNER_FRAME,
  PRESENCE_META,
  PROFILE_SYNC_EVENT,
  READER_TITLE_PRESETS,
  loadLocalProfilePrefs,
  loadLocalRoles,
  saveLocalProfilePrefs,
  type AvatarShape,
  type LocalProfilePrefs,
  type MediaFraming,
  type PresenceStatus,
} from "@/lib/roles-store";
import { ReadingHeatmap } from "@/components/profile/ReadingHeatmap";
import {
  AtsuBadgePill,
  AtsuBadgesView,
  BadgeDetailModal,
} from "@/components/profile/AtsuBadgesView";
import {
  BADGE_CATALOG,
  BADGE_CATEGORIES,
  BADGE_CATEGORY_LABELS,
  BADGES_SYNC_EVENT,
  MAX_EQUIPPED_BADGES,
  getEquippedBadges,
  loadEquippedBadgeIds,
  persistEquippedBadgeIds,
  saveEquippedBadgeIds,
  toggleEquippedBadge,
  type BadgeItem,
} from "@/lib/badges-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveAdminProfile } from "@/lib/admin-profile-store";
import { ProfileMomentsContent } from "@/components/moments/ProfileMomentsContent";

type ProfileTab = "overview" | "bookmarks" | "history" | "activity" | "lists" | "badges" | "moments" | "customize";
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

const GENRE_AFFINITY = [
  { label: "Action", pct: 88, color: "var(--accent-primary)" },
  { label: "Fantasy", pct: 76, color: "var(--accent-secondary)" },
  { label: "Regression", pct: 64, color: "var(--accent-highlight)" },
  { label: "Adventure", pct: 52, color: "var(--accent-secondary)" },
  { label: "Comedy", pct: 39, color: "var(--accent-primary)" },
];

const WEEK_DAYS = [
  { label: "M", active: true },
  { label: "T", active: true },
  { label: "W", active: true },
  { label: "T", active: true },
  { label: "F", active: true },
  { label: "S", active: true },
  { label: "S", active: true },
];

const ACTIVITY_FEED = [
  { id: "act-1", action: "Finished reading", target: "Solo Leveling — Chapter 5", href: "/title/solo-leveling/chapter-5", time: "2h ago", badge: "Read" },
  { id: "act-2", action: "Rated 10 / 10", target: "Omniscient Reader", href: "/title/omniscient-reader", time: "5h ago", badge: "Rating" },
  { id: "act-3", action: "Bookmarked to Reading", target: "The Greatest Estate Developer", href: "/title/the-greatest-estate-developer", time: "1d ago", badge: "Library" },
  { id: "act-4", action: "Unlocked badge", target: "Night Owl • Tier II", href: "/profile/badges", time: "2d ago", badge: "Badge" },
  { id: "act-5", action: "Finished reading", target: "Return of the Blossoming Blade — Chapter 5", href: "/title/return-of-the-blossoming-blade/chapter-5", time: "3d ago", badge: "Read" },
];

const TYPE_COLORS: Record<string, string> = {
  manhwa: "var(--accent-secondary)",
  manhua: "var(--accent-primary)",
  manga: "var(--accent-highlight)",
  novel: "var(--accent-secondary)",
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
    <div className="editorial-card group relative overflow-hidden rounded-2xl border border-white/10 bg-[var(--surface-1)] transition-all">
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
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-1)] via-[var(--surface-1)]/35 to-transparent" />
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

export function DiscordAtsuProfile({ initialTab = "overview" }: { initialTab?: ProfileTab } = {}) {
  const { user, loading: authLoading } = useAuth();
  const { isVip } = useVipAccess();
  const { settings, updateSettings } = useReaderSettings();

  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [bmFilter, setBmFilter] = useState<BookmarkStatus>("all");
  const [prefs, setPrefs] = useState<LocalProfilePrefs>(() => loadLocalProfilePrefs());
  const [dbUsername, setDbUsername] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [usernameChangedAt, setUsernameChangedAt] = useState<string | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);
  const [profileVisibility, setProfileVisibility] = useState<"public" | "followers" | "private">("public");
  const [showReadingHistory, setShowReadingHistory] = useState(true);
  const [showAchievements, setShowAchievements] = useState(true);
  const [showStatistics, setShowStatistics] = useState(true);
  const [notifSettings, setNotifSettings] = useState({
    newChapters: true,
    commentReplies: true,
    momentLikes: true,
    announcements: true,
  });
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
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

  const [accentHex, setAccentHex] = useState("var(--accent-primary)");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [resolvedBanner, setResolvedBanner] = useState<{
    src: string;
    isVideo: boolean;
    isGif: boolean;
  }>({ src: "", isVideo: false, isGif: false });
  const [equippedBadgeIds, setEquippedBadgeIds] = useState<string[]>([]);
  const [badgeDrawerOpen, setBadgeDrawerOpen] = useState(false);
  const [activeBadgeDetail, setActiveBadgeDetail] = useState<BadgeItem | null>(null);
  const [adjustModal, setAdjustModal] = useState<"avatar" | "cover" | null>(null);
  const [editingFavorites, setEditingFavorites] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [publicPreview, setPublicPreview] = useState(false);
  const [previewFollowed, setPreviewFollowed] = useState(false);

  const togglePublicPreview = () => {
    setPublicPreview((prev) => {
      const next = !prev;
      if (next && activeTab === "customize") {
        setActiveTab("overview");
      }
      if (next) {
        setEditingFavorites(false);
      }
      return next;
    });
  };

  const socialLinks: SocialLinksData = useMemo(
    () => ({
      social_discord: prefs.discordHandle || "",
      social_instagram: prefs.instagramHandle || "",
      social_twitter: prefs.twitterHandle || "",
      social_mal: prefs.malUsername || "",
      social_anilist: prefs.anilistUsername || "",
      social_website: prefs.websiteUrl || "",
    }),
    [prefs]
  );

  const handleSocialLinkChange = (key: SocialPlatformKey, value: string) => {
    setPrefs((prev) => {
      switch (key) {
        case "social_discord":
          return { ...prev, discordHandle: value };
        case "social_instagram":
          return { ...prev, instagramHandle: value };
        case "social_twitter":
          return { ...prev, twitterHandle: value };
        case "social_mal":
          return { ...prev, malUsername: value };
        case "social_anilist":
          return { ...prev, anilistUsername: value };
        case "social_website":
          return { ...prev, websiteUrl: value };
        default:
          return prev;
      }
    });
  };

  // Hydrate full profile prefs, media framing, favorites, equipped badges & socials from Supabase.
  const [liveCatalog, setLiveCatalog] = useState<Array<{ id: string; slug: string; title: string; cover_url: string; type?: string; chapter_count?: number; rating_average?: number | null }>>([]);
  const [liveBookmarkCount, setLiveBookmarkCount] = useState<number | null>(null);
  const { customRoles } = useAuth();

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void (async () => {
      const { data: sRows } = await supabase
        .from("series")
        .select("id, slug, title, cover_url, type, chapter_count, rating_average")
        .eq("is_hidden", false)
        .order("updated_at", { ascending: false })
        .limit(40);
      if (!cancelled && sRows && sRows.length > 0) {
        setLiveCatalog(
          sRows.map((r) => ({
            id: r.id,
            slug: r.slug,
            title: r.title,
            cover_url: r.cover_url || "",
            type: r.type,
            chapter_count: r.chapter_count ?? 0,
            rating_average: r.rating_average,
          }))
        );
      }

      if (!user?.id) return;
      const [{ data, error }, { count: libCount }] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "username, display_name, username_changed_at, bio, avatar_url, banner_url, accent_color, avatar_framing, cover_framing, avatar_shape, pronouns, reader_title, presence, profile_visibility, show_reading_history, show_achievements, show_statistics, notification_settings, favorite_series_ids, equipped_badge_ids, social_discord, social_instagram, social_twitter, social_mal, social_anilist, social_website"
          )
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("user_library")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
      ]);
      if (cancelled) return;
      if (typeof libCount === "number") setLiveBookmarkCount(libCount);
      if (error || !data) return;

      if (data.username) {
        setDbUsername(data.username);
        setUsernameInput(data.username);
      }
      setUsernameChangedAt(data.username_changed_at || null);
      if (
        data.profile_visibility === "public" ||
        data.profile_visibility === "followers" ||
        data.profile_visibility === "private"
      ) {
        setProfileVisibility(data.profile_visibility);
      }
      if (typeof data.show_reading_history === "boolean") setShowReadingHistory(data.show_reading_history);
      if (typeof data.show_achievements === "boolean") setShowAchievements(data.show_achievements);
      if (typeof data.show_statistics === "boolean") setShowStatistics(data.show_statistics);
      if (data.notification_settings && typeof data.notification_settings === "object") {
        const ns = data.notification_settings as Record<string, unknown>;
        setNotifSettings((prev) => ({
          newChapters: typeof ns.newChapters === "boolean" ? ns.newChapters : prev.newChapters,
          commentReplies: typeof ns.commentReplies === "boolean" ? ns.commentReplies : prev.commentReplies,
          momentLikes: typeof ns.momentLikes === "boolean" ? ns.momentLikes : prev.momentLikes,
          announcements: typeof ns.announcements === "boolean" ? ns.announcements : prev.announcements,
        }));
      }

      const favIds = Array.isArray(data.favorite_series_ids) ? data.favorite_series_ids : [];
      const favSlugs =
        favIds.length > 0 && sRows
          ? favIds
              .map((id) => sRows.find((r) => r.id === id)?.slug)
              .filter((slug): slug is string => Boolean(slug))
          : [];

      if (Array.isArray(data.equipped_badge_ids) && data.equipped_badge_ids.length > 0) {
        const syncedBadges = saveEquippedBadgeIds(data.equipped_badge_ids);
        setEquippedBadgeIds(syncedBadges);
      }

      setPrefs((prev) => {
        const next: LocalProfilePrefs = {
          ...prev,
          displayName: data.display_name || prev.displayName,
          bio: data.bio ?? prev.bio,
          avatarUrl: data.avatar_url ?? prev.avatarUrl,
          bannerUrl: data.banner_url ?? prev.bannerUrl,
          accentHex: data.accent_color || prev.accentHex,
          avatarFrame:
            data.avatar_framing && typeof data.avatar_framing === "object"
              ? { ...DEFAULT_AVATAR_FRAME, ...(data.avatar_framing as Partial<MediaFraming>) }
              : prev.avatarFrame,
          bannerFrame:
            data.cover_framing && typeof data.cover_framing === "object"
              ? { ...DEFAULT_BANNER_FRAME, ...(data.cover_framing as Partial<MediaFraming>) }
              : prev.bannerFrame,
          avatarShape: data.avatar_shape === "circle" ? "circle" : data.avatar_shape === "rounded" ? "rounded" : prev.avatarShape,
          pronouns: data.pronouns ?? prev.pronouns,
          readerTitle: data.reader_title || prev.readerTitle,
          presence:
            data.presence === "idle" || data.presence === "dnd" || data.presence === "invisible" || data.presence === "online"
              ? data.presence
              : prev.presence,
          pinnedSeriesSlugs: favSlugs.length > 0 ? favSlugs : prev.pinnedSeriesSlugs,
          discordHandle: data.social_discord || "",
          instagramHandle: data.social_instagram || "",
          twitterHandle: data.social_twitter || "",
          malUsername: data.social_mal || "",
          anilistUsername: data.social_anilist || "",
          websiteUrl: data.social_website || "",
        };
        saveLocalProfilePrefs(next);
        return next;
      });
      // Mirror live Reader Profile into Admin Staff Profile cache
      saveAdminProfile({
        staffAlias: data.display_name || data.username || "Group Lead",
        avatarUrl: data.avatar_url || "",
        staffBio: data.bio || "",
        discordHandle: data.social_discord || "",
        accentColor: data.accent_color || "#a855f7",
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const persistProfilePatch = async (patch: Record<string, unknown>) => {
    if (!isSupabaseConfigured() || !user?.id || user.id.startsWith("demo")) return;
    try {
      const { error } = await supabase
        .from("profiles")
        .update(patch as any)
        .eq("user_id", user.id);
      if (error) console.warn("[DiscordAtsuProfile] sync skipped:", error.message);
    } catch {}
  };

  const avatarFrame: MediaFraming = prefs.avatarFrame || DEFAULT_AVATAR_FRAME;
  const bannerFrame: MediaFraming = prefs.bannerFrame || DEFAULT_BANNER_FRAME;
  const avatarShape: AvatarShape = prefs.avatarShape === "circle" ? "circle" : "rounded";

  const bannerMediaStyle: React.CSSProperties = {
    objectPosition: `${bannerFrame.x}% ${bannerFrame.y}%`,
    transform: bannerFrame.zoom !== 1 ? `scale(${bannerFrame.zoom})` : undefined,
    transformOrigin: `${bannerFrame.x}% ${bannerFrame.y}%`,
  };

  const handleApplyAdjustment = (nextFrame: MediaFraming, nextShape?: AvatarShape) => {
    if (adjustModal === "avatar") {
      const shape = nextShape || avatarShape;
      const next: LocalProfilePrefs = {
        ...prefs,
        avatarFrame: nextFrame,
        avatarShape: shape,
      };
      setPrefs(next);
      saveLocalProfilePrefs(next);
      void persistProfilePatch({ avatar_framing: nextFrame, avatar_shape: shape });
      toast.success("Profile picture framing updated!");
    } else if (adjustModal === "cover") {
      const next: LocalProfilePrefs = {
        ...prefs,
        bannerFrame: nextFrame,
      };
      setPrefs(next);
      saveLocalProfilePrefs(next);
      void persistProfilePatch({ cover_framing: nextFrame });
      toast.success("Cover banner framing updated!");
    }
    setAdjustModal(null);
  };

  const handleShareProfile = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Profile link copied to clipboard!");
    } catch {
      toast.error("Could not copy profile link");
    }
  };

  const toggleFavoriteSeries = (slug: string) => {
    const current = prefs.pinnedSeriesSlugs || [];
    const exists = current.includes(slug);
    const nextSlugs = exists
      ? current.filter((s) => s !== slug)
      : [...current, slug].slice(0, 5);
    const next = { ...prefs, pinnedSeriesSlugs: nextSlugs };
    setPrefs(next);
    saveLocalProfilePrefs(next);
    if (liveCatalog.length > 0) {
      const favIds = nextSlugs
        .map((sl) => liveCatalog.find((s) => s.slug === sl)?.id)
        .filter((id): id is string => Boolean(id));
      void persistProfilePatch({ favorite_series_ids: favIds });
    }
  };

  useEffect(() => {
    let cancelled = false;
    let revokeFn: (() => void) | undefined;
    resolveProfileBannerMedia(prefs.bannerUrl).then((res) => {
      if (cancelled) {
        res.revoke?.();
        return;
      }
      revokeFn = res.revoke;
      setResolvedBanner({ src: res.src, isVideo: res.isVideo, isGif: res.isGif });
    });
    return () => {
      cancelled = true;
      revokeFn?.();
    };
  }, [prefs.bannerUrl]);

  const isAnimatedMediaFile = (file: File) =>
    file.type === "image/gif" ||
    file.type.startsWith("video/") ||
    /\.(gif|mp4|webm|mov)$/i.test(file.name);

  const handleBannerSelected = async (file?: File | null) => {
    if (!file) return;
    if (isAnimatedMediaFile(file) && !isVip) {
      toast.error("Animated GIF & video covers require VIP", {
        description: "Static images are free. Upgrade from $1/mo for animated banners.",
        action: {
          label: "Unlock VIP",
          onClick: () => {
            window.location.href = "/vip";
          },
        },
      });
      return;
    }
    setBannerUploading(true);
    try {
      const result = await uploadProfileBanner(file, user?.id);
      const next = { ...prefs, bannerUrl: result.url };
      setPrefs(next);
      saveLocalProfilePrefs(next);
      toast.success(
        result.mediaType === "video"
          ? "Mini-video profile cover updated!"
          : result.mediaType === "gif"
            ? "Animated GIF profile cover updated!"
            : "Profile cover updated!"
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload cover media");
    } finally {
      setBannerUploading(false);
    }
  };

  const handleResetBanner = async () => {
    await clearStoredBannerBlob();
    const fallback = BANNER_PRESETS[0]?.url || "/brand/mommyscans-hero.jpg?v=manhwa2k";
    const next = { ...prefs, bannerUrl: fallback };
    setPrefs(next);
    saveLocalProfilePrefs(next);
    toast.success("Profile cover reset");
  };

  const handleAvatarSelected = async (file?: File | null) => {
    if (!file) return;
    if (isAnimatedMediaFile(file) && !isVip) {
      toast.error("Animated GIF & video avatars require VIP", {
        description: "Static images are free. Upgrade from $1/mo for animated avatars.",
        action: {
          label: "Unlock VIP",
          onClick: () => {
            window.location.href = "/vip";
          },
        },
      });
      return;
    }
    setAvatarUploading(true);
    try {
      const url = await uploadReaderAvatar(file, user?.id);
      const next = { ...prefs, avatarUrl: url };
      setPrefs(next);
      saveLocalProfilePrefs(next);
      saveAdminProfile({ avatarUrl: url });
      void persistProfilePatch({ avatar_url: url });
      toast.success("Profile picture updated!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload profile picture");
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = () => {
    clearStoredAvatarBlob();
    const next = { ...prefs, avatarUrl: "" };
    setPrefs(next);
    saveLocalProfilePrefs(next);
    saveAdminProfile({ avatarUrl: "" });
    void persistProfilePatch({ avatar_url: null });
    toast.success("Profile picture removed");
  };
  useEffect(() => {
    setPrefs(loadLocalProfilePrefs());
    setEquippedBadgeIds(loadEquippedBadgeIds());
    try {
      const saved = window.localStorage.getItem(LISTS_STORAGE_KEY);
      if (saved) setLists(JSON.parse(saved));
    } catch {}
    const sync = () => setPrefs(loadLocalProfilePrefs());
    const syncBadges = () => setEquippedBadgeIds(loadEquippedBadgeIds());
    window.addEventListener(PROFILE_SYNC_EVENT, sync);
    window.addEventListener(BADGES_SYNC_EVENT, syncBadges);
    return () => {
      window.removeEventListener(PROFILE_SYNC_EVENT, sync);
      window.removeEventListener(BADGES_SYNC_EVENT, syncBadges);
    };
  }, []);

  useEffect(() => {
    if (settings.customAccentHex && /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex)) {
      setAccentHex(settings.customAccentHex);
    } else {
      setAccentHex("var(--accent-primary)");
    }
  }, [settings.customAccentHex]);

  const username = useMemo(() => {
    return dbUsername || String(user?.user_metadata?.username || user?.email?.split("@")[0] || "reader");
  }, [dbUsername, user]);

  const usernameCooldown = useMemo(() => {
    if (!usernameChangedAt) return { locked: false, daysLeft: 0, nextDateLabel: "" };
    const changedMs = new Date(usernameChangedAt).getTime();
    const cooldownMs = 30 * 24 * 60 * 60 * 1000;
    const nextMs = changedMs + cooldownMs;
    const remaining = nextMs - Date.now();
    if (remaining <= 0) return { locked: false, daysLeft: 0, nextDateLabel: "" };
    return {
      locked: true,
      daysLeft: Math.ceil(remaining / (24 * 60 * 60 * 1000)),
      nextDateLabel: new Date(nextMs).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    };
  }, [usernameChangedAt]);

  const handleSaveUsername = async () => {
    const clean = usernameInput.trim();
    if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(clean)) {
      toast.error("Username must be 3–24 characters (letters, numbers, _, ., -).");
      return;
    }
    if (clean === dbUsername) {
      toast.info("Username is unchanged.");
      return;
    }
    if (usernameCooldown.locked) {
      toast.error(`You can change your username again on ${usernameCooldown.nextDateLabel}.`);
      return;
    }
    if (!isSupabaseConfigured() || !user?.id) {
      setDbUsername(clean);
      setUsernameChangedAt(new Date().toISOString());
      toast.success("Username updated (cooldown: 30 days).");
      return;
    }
    setSavingUsername(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ username: clean })
        .eq("user_id", user.id);
      if (error) throw error;
      setDbUsername(clean);
      setUsernameInput(clean);
      setUsernameChangedAt(new Date().toISOString());
      toast.success(`Username changed to @${clean}. Next change allowed in 30 days.`);
    } catch (err: any) {
      toast.error(err?.message || "Could not update username");
    } finally {
      setSavingUsername(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (!isSupabaseConfigured() || !user?.id) {
      toast.success("Password update requires live Supabase Auth.");
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully!");
    } catch (err: any) {
      toast.error(err?.message || "Could not update password");
    } finally {
      setUpdatingPassword(false);
    }
  };

  const displayName = prefs.displayName || username;
  const initials = displayName.slice(0, 2).toUpperCase();
  const topRoles = useMemo(() => {
    if (customRoles.length > 0) return customRoles.slice(0, 2);
    if (isSupabaseConfigured()) return [];
    if (typeof window === "undefined") return [];
    return loadLocalRoles().slice(0, 2);
  }, [customRoles]);

  const equippedBadges = useMemo(() => getEquippedBadges(equippedBadgeIds), [equippedBadgeIds]);
  const hiddenBadgeCount = Math.max(0, BADGE_CATALOG.length - equippedBadges.length);

  const handleToggleBadgeEquip = (badge: BadgeItem) => {
    const res = toggleEquippedBadge(badge.id);
    if (res.limitReached) {
      toast.error(`You can pin up to ${MAX_EQUIPPED_BADGES} badges on your profile bar.`);
      return;
    }
    setEquippedBadgeIds(res.ids);
    void persistEquippedBadgeIds(user?.id, res.ids);
    toast.success(
      res.equipped
        ? `Pinned "${badge.title}" to your profile bar`
        : `Unpinned "${badge.title}"`
    );
  };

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

  const handleSaveCustomize = async () => {
    saveLocalProfilePrefs(prefs);

    if (!isSupabaseConfigured() || !user?.id) {
      toast.success("Reader profile updated");
      return;
    }

    setSavingProfile(true);
    try {
      const favIds = (prefs.pinnedSeriesSlugs || [])
        .map((sl) => liveCatalog.find((s) => s.slug === sl)?.id)
        .filter((id): id is string => Boolean(id));
      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: prefs.displayName.trim() || null,
          bio: prefs.bio.trim() || null,
          avatar_url: prefs.avatarUrl || null,
          banner_url: prefs.bannerUrl || null,
          accent_color: prefs.accentHex || "#a855f7",
          avatar_framing: prefs.avatarFrame || DEFAULT_AVATAR_FRAME,
          cover_framing: prefs.bannerFrame || DEFAULT_BANNER_FRAME,
          avatar_shape: prefs.avatarShape || "rounded",
          pronouns: prefs.pronouns || "",
          reader_title: prefs.readerTitle || "",
          presence: prefs.presence || "online",
          profile_visibility: profileVisibility,
          show_reading_history: showReadingHistory,
          show_achievements: showAchievements,
          show_statistics: showStatistics,
          notification_settings: notifSettings,
          favorite_series_ids: favIds,
          equipped_badge_ids: equippedBadgeIds,
          social_discord: prefs.discordHandle.trim() || null,
          social_instagram: (prefs.instagramHandle || "").trim() || null,
          social_twitter: prefs.twitterHandle.trim() || null,
          social_mal: (prefs.malUsername || "").trim() || null,
          social_anilist: (prefs.anilistUsername || "").trim() || null,
          social_website: prefs.websiteUrl.trim() || null,
        } as any)
        .eq("user_id", user.id);
      if (error) throw error;
      saveAdminProfile({
        staffAlias: prefs.displayName.trim() || username,
        avatarUrl: prefs.avatarUrl || "",
        staffBio: prefs.bio.trim(),
        discordHandle: prefs.discordHandle.trim(),
        accentColor: prefs.accentHex || "#a855f7",
      });
      toast.success("Profile saved and synced to your account & admin profile!");
    } catch (err: any) {
      toast.error(err?.message || "Could not save profile changes");
    } finally {
      setSavingProfile(false);
    }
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
        {/* Hidden cover file input — triggered from Customize section */}
        <input
          ref={bannerInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
          className="hidden"
          onChange={(e) => {
            handleBannerSelected(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        {/* atsu.moe-Style Public Preview Banner */}
        {publicPreview && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[var(--surface-2)] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 text-foreground">
                <Eye className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-foreground">
                  Public Preview Mode
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Viewing your profile as other readers see it. Owner edit controls are hidden.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleShareProfile}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Copy Link</span>
              </button>
              <button
                type="button"
                onClick={togglePublicPreview}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>Exit Preview</span>
              </button>
            </div>
          </div>
        )}

        {/* atsu.moe-Style Public Reader Profile Hero */}
        <div className="editorial-card overflow-hidden rounded-3xl border border-white/10 bg-[var(--surface-1)]/95">
          <div className="group/banner relative h-40 sm:h-60 w-full overflow-hidden bg-black">
            {bannerIsGradient ? (
              <div className="h-full w-full" style={{ backgroundImage: prefs.bannerUrl }} />
            ) : resolvedBanner.isVideo && resolvedBanner.src ? (
              <video
                key={resolvedBanner.src}
                src={resolvedBanner.src}
                autoPlay
                loop
                muted
                playsInline
                className="h-full w-full object-cover"
                style={bannerMediaStyle}
              />
            ) : (
              <img
                src={resolvedBanner.src || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
                alt=""
                className="h-full w-full object-cover"
                style={bannerMediaStyle}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: `rgba(0, 0, 0, ${(bannerFrame.dim ?? 22) / 100})` }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-1)] via-[var(--surface-1)]/35 to-transparent" />

            {/* Top-right profile actions (clean, no overlapping cover edit buttons or live video tag) */}
            <div className="absolute top-3 right-3 sm:top-3.5 sm:right-3.5 flex items-center gap-1.5 sm:gap-2">
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 backdrop-blur-md px-2.5 py-1 text-[11px] font-mono text-neutral-200">
                <Eye className="h-3 w-3" /> 14.2K views
              </span>
              {publicPreview ? (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewFollowed((v) => !v);
                    toast.info(previewFollowed ? "Unfollowed (preview)" : "Followed (preview)");
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-md transition-colors cursor-pointer ${
                    previewFollowed
                      ? "border-white/25 bg-white/15 text-white"
                      : "border-primary/60 bg-primary text-primary-foreground hover:opacity-90"
                  }`}
                >
                  {previewFollowed ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Follow</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={togglePublicPreview}
                  aria-label="Preview public profile"
                  title="Preview how your profile looks to public visitors"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/65 hover:bg-white/15 backdrop-blur-md px-2.5 sm:px-3 py-1 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleShareProfile}
                aria-label="Share profile link"
                className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/65 hover:bg-white/15 backdrop-blur-md px-2.5 py-1 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
              {!publicPreview && (
                <Link
                  href="/settings"
                  aria-label="Profile settings"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/65 hover:bg-white/15 backdrop-blur-md px-2.5 sm:px-3 py-1 text-xs font-medium text-white transition-colors"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Settings</span>
                </Link>
              )}
            </div>
          </div>

          <div className="relative px-4 sm:px-8 pb-6 -mt-10 sm:-mt-12 space-y-4">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
                {/* Overlapping Avatar with Upload + Adjust Controls */}
                <div className="relative group w-fit">
                  <div
                    className={`grid h-20 w-20 sm:h-28 sm:w-28 place-items-center overflow-hidden border-4 border-[var(--surface-1)] text-2xl sm:text-3xl font-black text-white ${
                      avatarShape === "circle" ? "rounded-full" : "rounded-2xl"
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${accentHex}, var(--surface-2))`,
                    }}
                  >
                    {prefs.avatarUrl ? (
                      <AvatarMedia
                        src={prefs.avatarUrl}
                        alt={displayName}
                        fallback={initials}
                        framing={avatarFrame}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                  {!publicPreview && (
                    <div
                      className={`absolute inset-1 flex items-center justify-center gap-1.5 bg-black/60 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
                        avatarShape === "circle" ? "rounded-full" : "rounded-xl"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={avatarUploading}
                        aria-label="Upload profile picture"
                        title="Upload image, GIF, or short video"
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full bg-white/15 hover:bg-primary text-white transition-colors cursor-pointer"
                      >
                        <Camera className="h-4 w-4" />
                      </button>
                      {prefs.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAdjustModal("avatar")}
                          aria-label="Adjust profile picture framing"
                          title="Adjust crop, zoom & shape"
                          className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full bg-white/15 hover:bg-primary text-white transition-colors cursor-pointer"
                        >
                          <Move className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) => {
                      handleAvatarSelected(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <span
                    className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-[var(--surface-1)] bg-[var(--surface-2)]"
                    title={PRESENCE_META[prefs.presence].label}
                  >
                    <PresenceDot status={prefs.presence} />
                  </span>
                </div>

                <div className="pb-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                      {displayName}
                    </h1>
                    <ShieldCheck className="h-5 w-5 text-[var(--accent-secondary)]" />
                    {prefs.readerTitle && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-highlight-border)] bg-[var(--accent-highlight-soft)] px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-highlight)]">
                        <Crown className="h-3 w-3" />
                        {prefs.readerTitle}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground font-mono">
                    <span>@{username}</span>
                    {prefs.pronouns && (
                      <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] text-foreground">
                        {prefs.pronouns}
                      </span>
                    )}
                    <span>•</span>
                    <span className="text-foreground">128 followers</span>
                    <span>•</span>
                    <span className="text-foreground">42 following</span>
                  </div>
                </div>
              </div>

              {/* Social Links Cluster */}
              <SocialLinksDisplay values={socialLinks} accentColor={accentHex} />
            </div>

            {/* Horizontal atsu.moe Badge Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {equippedBadges.map((b) => (
                <AtsuBadgePill
                  key={b.id}
                  badge={b}
                  size="sm"
                  onClick={() => setActiveBadgeDetail(b)}
                />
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
              {hiddenBadgeCount > 0 && (
                <button
                  type="button"
                  onClick={() => setBadgeDrawerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1 text-[11px] font-semibold text-neutral-200 cursor-pointer transition-colors"
                >
                  +{hiddenBadgeCount} more
                </button>
              )}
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
            { label: "Bookmarks", value: String(liveBookmarkCount ?? DEMO_SERIES.length) },
            { label: "Read Time", value: "38h" },
            { label: "My Lists", value: String(lists.length) },
            { label: "Days Active", value: "19" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 px-4 py-3 text-center"
            >
              <div className="text-xl font-black text-white tabular-nums">{kpi.value}</div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mt-0.5">
                {kpi.label}
              </div>
            </div>
          ))}
        </div>

        {/* Profile feature quick links: moments, statistics, my comments, integrations */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            {
              href: "/profile/statistics",
              label: "Statistics",
              hint: "Ratings & reading patterns",
              icon: BarChart3,
              tint: "text-sky-300",
            },
            {
              href: "/profile/moments",
              label: "Moments",
              hint: "Captured panels",
              icon: Sparkles,
              tint: "text-purple-300",
            },
            {
              href: "/profile/comments",
              label: "My Comments",
              hint: "Replies & reactions",
              icon: MessageSquare,
              tint: "text-emerald-300",
            },
            {
              href: "/profile/integrations",
              label: "Integrations",
              hint: "Discord, AniList & more",
              icon: Plug,
              tint: "text-amber-300",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              title={`${item.label} — ${item.hint}`}
              className="group flex items-center justify-center rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 px-3.5 py-3.5 transition-colors hover:bg-white/[0.05]"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.05] transition-colors group-hover:bg-purple-500/10">
                <item.icon className={`h-5 w-5 ${item.tint}`} />
              </span>
              <span className="sr-only">{item.label}</span>
            </Link>
          ))}
        </div>

        {/* Tab Bar — Balanced Full-Width Distribution */}
        <div className="grid grid-cols-4 sm:flex sm:w-full sm:items-center sm:justify-between gap-2 sm:gap-2.5 rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-2">
          {(
            [
              { id: "overview", label: "Overview", icon: LayoutDashboard },
              { id: "bookmarks", label: "Bookmarks", icon: Bookmark },
              { id: "history", label: "History", icon: History },
              { id: "activity", label: "Activity", icon: Activity },
              { id: "lists", label: "My Lists", count: lists.length, icon: List },
              { id: "moments", label: "Moments", icon: Sparkles },
              { id: "badges", label: "Badges", count: BADGE_CATALOG.length, icon: Award },
              ...(!publicPreview
                ? [{ id: "customize" as ProfileTab, label: "Profile Settings", icon: SlidersHorizontal }]
                : []),
            ] as Array<{
              id: ProfileTab;
              label: string;
              count?: number;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((t) => {
            const Icon = t.icon;
            const ariaLabel = t.count != null ? `${t.label} (${t.count})` : t.label;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                aria-label={ariaLabel}
                title={ariaLabel}
                aria-pressed={activeTab === t.id}
                className={`relative flex h-10 sm:flex-1 items-center justify-center rounded-xl cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? "bg-white/12 text-white shadow-sm"
                    : "text-neutral-400 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {t.count != null && (
                  <span className="absolute right-1.5 top-1 min-w-[16px] rounded-full bg-primary px-1 text-center text-[9px] font-bold leading-[16px] text-primary-foreground tabular-nums">
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW (atsu.moe × KaynScans Hybrid Showcase) */}
        {activeTab === "overview" && (
          <div className="space-y-6 min-w-0">
            {/* KaynScans-Inspired Reader Rank & Reading Streak Strip */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary/35 bg-primary/15 text-primary">
                      <Trophy className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Reader Rank &amp; Level
                      </div>
                      <div className="text-lg font-black text-foreground leading-tight">
                        Level 24 • <span className="text-primary">{prefs.readerTitle || "Shadow Monarch"}</span>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full border border-[var(--accent-highlight-border)] bg-[var(--accent-highlight-soft)] px-2.5 py-0.5 text-[10px] font-mono font-bold text-[var(--accent-highlight)]">
                    Top 4%
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-muted-foreground">Progress to Level 25</span>
                    <span className="font-semibold text-foreground tabular-nums">2,480 / 3,000 XP</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: "82%",
                        background: "linear-gradient(90deg, var(--accent-primary), var(--accent-highlight))",
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
                      <Flame className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Reading Streak
                      </div>
                      <div className="text-lg font-black text-foreground leading-tight tabular-nums">
                        19-Day Streak
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full border border-[var(--border-theme)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-mono font-semibold text-muted-foreground tabular-nums">
                    Best: 31d
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEK_DAYS.map((day, idx) => (
                    <div
                      key={`${day.label}-${idx}`}
                      className={`flex flex-col items-center justify-center rounded-lg border py-1.5 text-[10px] font-mono font-bold ${
                        day.active
                          ? "border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                          : "border-[var(--border-theme)] bg-[var(--surface-2)] text-muted-foreground"
                      }`}
                    >
                      {day.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* atsu.moe-Inspired Top 5 Favorite Series Showcase */}
            <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-foreground uppercase tracking-wider font-mono">
                    Top Favorite Series
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Pinned up to 5 showcase titles on your public profile.
                  </p>
                </div>
                {!publicPreview && (
                  <button
                    type="button"
                    onClick={() => setEditingFavorites((v) => !v)}
                    className="rounded-full border border-[var(--border-theme)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer"
                  >
                    {editingFavorites ? "Done Editing" : "Edit Favorites"}
                  </button>
                )}
              </div>

              {!publicPreview && editingFavorites && (
                <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-theme)] bg-[var(--surface-2)]/60 p-3">
                  {(liveCatalog.length > 0 ? liveCatalog : DEMO_SERIES).map((s) => {
                    const active = (prefs.pinnedSeriesSlugs || []).includes(s.slug);
                    return (
                      <button
                        key={s.slug}
                        type="button"
                        onClick={() => toggleFavoriteSeries(s.slug)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-[var(--border-theme)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {s.title}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {(() => {
                  const pool = liveCatalog.length > 0 ? liveCatalog : DEMO_SERIES;
                  const slugs = prefs.pinnedSeriesSlugs?.length
                    ? prefs.pinnedSeriesSlugs
                    : pool.map((s) => s.slug);
                  return slugs
                    .map((slug) => pool.find((s) => s.slug === slug))
                    .filter((item): item is (typeof pool)[number] => Boolean(item))
                    .slice(0, 5);
                })().map((s, idx) => (
                  <Link
                    key={s.slug}
                    href={`/title/${s.slug}`}
                    className="group space-y-1.5 min-w-0"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-[var(--border-theme)] bg-black">
                      <img
                        src={s.cover_url}
                        alt={s.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="absolute left-2 top-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[var(--accent-highlight)] backdrop-blur-sm">
                        #{idx + 1}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent p-2 flex items-center justify-end">
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[var(--accent-highlight)]">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          {Number(s.rating_average || 4.8).toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="truncate text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                      {s.title}
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Series Types + Genre Affinity + Featured Lists */}
            <div className="grid gap-5 lg:grid-cols-2 items-stretch">
              <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-4 min-w-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-foreground uppercase tracking-wider font-mono">
                    Series Types
                  </h2>
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <SeriesTypeDonut />
              </div>

              <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-3.5 min-w-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-foreground uppercase tracking-wider font-mono">
                    Genre Affinity
                  </h2>
                  <span className="rounded-full border border-[var(--accent-highlight-border)] bg-[var(--accent-highlight-soft)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--accent-highlight)]">
                    Avg 9.6 / 10
                  </span>
                </div>
                <div className="space-y-2.5">
                  {GENRE_AFFINITY.map((g) => (
                    <div key={g.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">{g.label}</span>
                        <span className="font-mono text-muted-foreground tabular-nums">{g.pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${g.pct}%`, backgroundColor: g.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-3 min-w-0">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground uppercase tracking-wider font-mono">
                  Featured User Lists
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("lists")}
                  className="text-xs font-medium text-primary hover:opacity-80 cursor-pointer"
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

            {/* Full-Width Responsive Reading Activity Section */}
            <div className="editorial-card w-full min-w-0 rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-4 sm:p-6">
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
                      : "border-white/10 bg-[var(--surface-1)] text-neutral-400 hover:text-white"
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
          <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-purple-400" />
                Recent Reading History
              </h2>
              {!publicPreview && historyItems.length > 0 && (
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
                    className="flex items-center gap-3.5 rounded-xl border border-white/[0.08] bg-black/35 p-2.5 transition-colors"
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

        {/* TAB 3.5: RECENT ACTIVITY TIMELINE */}
        {activeTab === "activity" && (
          <div className="editorial-card rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-1)]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-foreground inline-flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                Recent Reading Activity
              </h2>
              <span className="text-xs font-mono text-muted-foreground">Live timeline</span>
            </div>
            <div className="space-y-2.5">
              {ACTIVITY_FEED.map((act) => (
                <Link
                  key={act.id}
                  href={act.href}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-theme)] bg-[var(--surface-2)]/60 px-4 py-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="rounded-md border border-primary/30 bg-primary/15 px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-primary shrink-0">
                      {act.badge}
                    </span>
                    <div className="min-w-0 text-sm">
                      <span className="text-muted-foreground">{act.action} </span>
                      <span className="font-semibold text-foreground">{act.target}</span>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground shrink-0">{act.time}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: MY LISTS (atsu.moe Diagonal Collage Lists) */}
        {activeTab === "lists" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Custom User Lists</h2>
              {!publicPreview && (
                <Button
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                  className="bg-purple-600 hover:bg-purple-500 text-xs"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Create List
                </Button>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {lists.map((l) => (
                <CollageListCard
                  key={l.id}
                  list={l}
                  authorName={displayName}
                  onDelete={
                    publicPreview
                      ? undefined
                      : () => {
                          persistLists(lists.filter((x) => x.id !== l.id));
                          toast.success("List deleted");
                        }
                  }
                />
              ))}
            </div>
          </div>
        )}

        {/* TAB 4.4: MOMENTS (atsu.moe reader captures) */}
        {activeTab === "moments" && (
          <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 sm:p-6">
            <ProfileMomentsContent embedded />
          </div>
        )}

        {/* TAB 4.5: BADGES (atsu.moe Badges Collection) */}
        {activeTab === "badges" && (
          <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 sm:p-6">
            <AtsuBadgesView compact />
          </div>
        )}

        {/* TAB 5: CUSTOMIZE */}
        {activeTab === "customize" && (
          <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-5">
            {/* Profile Picture Upload & Framing Card */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/40 p-4">
              <div
                className={`grid h-20 w-20 shrink-0 place-items-center overflow-hidden border border-[var(--border-theme)] text-xl font-black text-white ${
                  avatarShape === "circle" ? "rounded-full" : "rounded-2xl"
                }`}
                style={{
                  background: `linear-gradient(135deg, ${accentHex}, var(--surface-2))`,
                }}
              >
                {prefs.avatarUrl ? (
                  <AvatarMedia
                    src={prefs.avatarUrl}
                    alt={displayName}
                    fallback={initials}
                    framing={avatarFrame}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <div className="text-sm font-bold text-foreground">Profile Picture (Image / GIF / Short Video)</div>
                  <div className="text-xs text-muted-foreground">
                    JPG, PNG, WebP, animated GIF, or looping short video (MP4/WebM up to 8 MB).
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={avatarUploading}
                    className="bg-primary text-primary-foreground hover:opacity-95 text-xs"
                  >
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                    {avatarUploading ? "Uploading..." : "Upload Photo / GIF / Video"}
                  </Button>
                  {prefs.avatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setAdjustModal("avatar")}
                      className="border-[var(--border-theme)] text-foreground text-xs"
                    >
                      <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5 text-primary" />
                      Adjust Framing &amp; Zoom
                    </Button>
                  )}
                  {prefs.avatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleRemoveAvatar}
                      className="border-primary/35 text-primary text-xs"
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  )}
                </div>
                <Input
                  value={prefs.avatarUrl?.startsWith("idb://") ? "" : (prefs.avatarUrl || "")}
                  onChange={(e) => setPrefs({ ...prefs, avatarUrl: e.target.value })}
                  placeholder={
                    prefs.avatarUrl?.startsWith("idb://")
                      ? "Local video/GIF avatar stored in browser (paste URL to replace)"
                      : "Or paste a .mp4, .webm, .gif, or image URL (https://...)"
                  }
                  className="h-8 bg-black/50 border-white/15 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Display Name (editable anytime)</Label>
                <Input
                  value={prefs.displayName}
                  onChange={(e) => setPrefs({ ...prefs, displayName: e.target.value })}
                  placeholder="How your name appears on cards & profile"
                  className="bg-black/50 border-white/15"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Pronouns</Label>
                <Input
                  value={prefs.pronouns || ""}
                  onChange={(e) => setPrefs({ ...prefs, pronouns: e.target.value })}
                  placeholder="e.g. he/him, she/her, they/them"
                  className="bg-[var(--surface-2)]/60 border-[var(--border-theme)]"
                />
              </div>
            </div>

            {/* Unique Username (@handle) with 30-Day Change Cooldown */}
            <div className="rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/40 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-bold text-foreground">Username (@handle)</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Separate from your Display Name. Used for your profile URL (<span className="font-mono text-foreground">/user/{username}</span>). Can be changed once every <strong>30 days</strong>.
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-semibold ${
                    usernameCooldown.locked
                      ? "border-[var(--accent-highlight-border)] bg-[var(--accent-highlight-soft)] text-[var(--accent-highlight)]"
                      : "border-primary/40 bg-primary/15 text-primary"
                  }`}
                >
                  {usernameCooldown.locked
                    ? `Cooldown: ${usernameCooldown.daysLeft}d left (${usernameCooldown.nextDateLabel})`
                    : "Available to change"}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground">
                    @
                  </span>
                  <Input
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    disabled={usernameCooldown.locked || savingUsername}
                    placeholder="your_handle"
                    className="pl-7 bg-black/50 border-white/15 font-mono text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveUsername}
                  disabled={usernameCooldown.locked || savingUsername || usernameInput.trim() === dbUsername}
                  className="bg-primary text-primary-foreground text-xs shrink-0"
                >
                  {savingUsername ? "Updating..." : "Update Username"}
                </Button>
              </div>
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
                        ? "border-primary bg-primary/20 text-foreground"
                        : "border-white/10 bg-black/40 text-neutral-400"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Equipped Reader Title</Label>
                <div className="flex flex-wrap gap-1.5">
                  {READER_TITLE_PRESETS.map((title) => {
                    const active = prefs.readerTitle === title;
                    return (
                      <button
                        key={title}
                        type="button"
                        onClick={() => setPrefs({ ...prefs, readerTitle: title })}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? "border-[var(--accent-highlight-border)] bg-[var(--accent-highlight-soft)] text-[var(--accent-highlight)]"
                            : "border-[var(--border-theme)] bg-[var(--surface-2)]/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {title}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Avatar Frame Shape</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "rounded", label: "Rounded Square" },
                      { id: "circle", label: "Circle" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrefs({ ...prefs, avatarShape: opt.id })}
                      className={`rounded-xl border py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        avatarShape === opt.id
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-[var(--border-theme)] bg-[var(--surface-2)]/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/30 p-4">
              <SocialLinksEditor
                values={socialLinks}
                onChange={handleSocialLinkChange}
              />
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

            {/* Profile Cover Media (Image / Animated GIF / Mini Video) */}
            <div className="space-y-3 rounded-2xl border border-white/10 bg-black/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="text-sm font-bold text-white">Profile Cover (Image / GIF / Mini Video)</Label>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Supports JPG, PNG, WebP, animated GIF, or looping mini-videos (.mp4 / .webm up to 12 MB).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => bannerInputRef.current?.click()}
                    disabled={bannerUploading}
                    className="bg-primary text-primary-foreground hover:opacity-95 text-xs"
                  >
                    <Film className="mr-1.5 h-3.5 w-3.5" />
                    {bannerUploading ? "Uploading..." : "Upload Cover Media"}
                  </Button>
                  {!bannerIsGradient && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setAdjustModal("cover")}
                      className="border-[var(--border-theme)] text-foreground text-xs"
                    >
                      <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5 text-primary" />
                      Adjust Framing &amp; Zoom
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleResetBanner}
                    className="border-white/15 text-xs"
                  >
                    Reset
                  </Button>
                </div>
              </div>

              <Input
                value={prefs.bannerUrl.startsWith("idb://") ? "" : prefs.bannerUrl}
                onChange={(e) => setPrefs({ ...prefs, bannerUrl: e.target.value })}
                placeholder={
                  prefs.bannerUrl.startsWith("idb://")
                    ? "Local mini-video / GIF stored in browser (paste URL to replace)"
                    : "Or paste a .mp4, .webm, .gif, or image URL (https://...)"
                }
                className="h-8 bg-black/50 border-white/15 text-xs font-mono"
              />

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  ...BANNER_PRESETS.slice(0, 4),
                  {
                    id: "winter-aurora",
                    label: "Winter Aurora",
                    url: "linear-gradient(135deg, #052e23 0%, #4c0519 52%, #78350f 100%)",
                  },
                ].map((b) => {
                  const active = prefs.bannerUrl === b.url;
                  const isGrad = b.url.startsWith("linear-gradient");
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        clearStoredBannerBlob();
                        setPrefs({ ...prefs, bannerUrl: b.url });
                      }}
                      className={`relative h-14 overflow-hidden rounded-xl border cursor-pointer ${
                        active ? "border-purple-400 ring-2 ring-purple-500/40" : "border-white/10"
                      }`}
                      title={b.label}
                    >
                      {isGrad ? (
                        <div className="h-full w-full" style={{ backgroundImage: b.url }} />
                      ) : (
                        <img src={b.url} alt={b.label} className="h-full w-full object-cover" />
                      )}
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

            {/* atsu.moe Privacy & Visibility Settings */}
            <div className="rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/30 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Privacy &amp; Visibility
                  </Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Control who can view your profile, reading history, badges, and statistics.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["public", "followers", "private"] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setProfileVisibility(vis)}
                    className={`rounded-xl border py-2 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                      profileVisibility === vis
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-[var(--border-theme)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {vis}
                  </button>
                ))}
              </div>
              <div className="space-y-2.5 pt-1">
                {[
                  { label: "Show Reading History", desc: "Display recently read chapters on your profile", checked: showReadingHistory, set: setShowReadingHistory },
                  { label: "Show Badges & Achievements", desc: "Display equipped badges publicly", checked: showAchievements, set: setShowAchievements },
                  { label: "Show Reading Statistics", desc: "Allow others to see genre & rating stats", checked: showStatistics, set: setShowStatistics },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-theme)] bg-[var(--surface-1)]/70 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">{item.label}</div>
                      <div className="text-[11px] text-muted-foreground">{item.desc}</div>
                    </div>
                    <Switch checked={item.checked} onCheckedChange={item.set} />
                  </div>
                ))}
              </div>
            </div>

            {/* atsu.moe Content Preferences */}
            <div className="rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/30 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Content Preferences
                  </Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Synced with your account and catalog browsing filters.
                  </p>
                </div>
                <Link
                  href="/settings"
                  className="rounded-full border border-[var(--border-theme)] bg-[var(--surface-1)] px-3 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors"
                >
                  Open Full Reader Settings →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["manhwa", "manhua", "manga", "novel"] as const).map((med) => {
                  const enabled = settings.enabledMediums.includes(med);
                  return (
                    <button
                      key={med}
                      type="button"
                      onClick={() => {
                        const next = enabled
                          ? settings.enabledMediums.filter((m) => m !== med)
                          : [...settings.enabledMediums, med];
                        if (next.length === 0) {
                          toast.error("Keep at least one content type enabled.");
                          return;
                        }
                        updateSettings({ enabledMediums: next });
                      }}
                      className={`rounded-xl border py-2 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        enabled
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-[var(--border-theme)] bg-[var(--surface-1)] text-muted-foreground"
                      }`}
                    >
                      {enabled ? "✓ " : ""}{med}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground uppercase tracking-wider font-mono">
                  Content Rating
                </Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["safe", "suggestive", "18+"] as const).map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => updateSettings({ contentRating: rating })}
                      className={`rounded-xl border py-2 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        settings.contentRating === rating
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-[var(--border-theme)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Notification Preferences */}
            <div className="rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/30 p-4 space-y-2.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-foreground">
                Notifications
              </Label>
              {[
                { key: "newChapters" as const, label: "New Chapter Alerts", desc: "Notify when followed series update" },
                { key: "commentReplies" as const, label: "Comment Replies", desc: "Notify when someone replies to your comment" },
                { key: "momentLikes" as const, label: "Moment Likes", desc: "Notify when readers like your captured panels" },
              ].map((n) => (
                <div key={n.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-theme)] bg-[var(--surface-1)]/70 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground">{n.label}</div>
                    <div className="text-[11px] text-muted-foreground">{n.desc}</div>
                  </div>
                  <Switch
                    checked={notifSettings[n.key]}
                    onCheckedChange={(v) => setNotifSettings((prev) => ({ ...prev, [n.key]: v }))}
                  />
                </div>
              ))}
            </div>

            {/* Account & Security */}
            <div className="rounded-2xl border border-[var(--border-theme)] bg-[var(--surface-2)]/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Account &amp; Security
                </Label>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {user?.email || "Demo session"}
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="bg-black/50 border-white/15 text-xs"
                />
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="bg-black/50 border-white/15 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleChangePassword}
                disabled={updatingPassword || !newPassword}
                className="border-[var(--border-theme)] text-xs"
              >
                {updatingPassword ? "Updating Password..." : "Change Password"}
              </Button>
            </div>

            <Button
              onClick={handleSaveCustomize}
              disabled={savingProfile}
              className="bg-primary text-primary-foreground hover:opacity-95 text-xs"
            >
              {savingProfile ? "Saving..." : "Save Profile Settings"}
            </Button>
          </div>
        )}
      </div>

      {/* Create List Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[var(--surface-1)] p-5 space-y-4">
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
      {/* +N more Badge Collection Popover/Modal (grouped by atsu.moe categories) */}
      {badgeDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
          onClick={() => setBadgeDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Badge collection"
        >
          <div
            data-lenis-prevent
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-white/15 bg-[var(--surface-1)] p-5 sm:p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-white">Badge Collection</h3>
                <p className="text-xs text-neutral-400">
                  {equippedBadgeIds.length} of {MAX_EQUIPPED_BADGES} pinned • Click any badge to inspect tiers
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/profile/badges"
                  onClick={() => setBadgeDrawerOpen(false)}
                  className="rounded-xl border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 px-3 py-1.5 text-xs font-semibold text-purple-200 transition-colors"
                >
                  View all badges →
                </Link>
                <button
                  type="button"
                  onClick={() => setBadgeDrawerOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5 text-neutral-400 hover:text-white cursor-pointer"
                  aria-label="Close badge collection"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {BADGE_CATEGORIES.map((cat) => {
                const items = BADGE_CATALOG.filter((b) => b.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat} className="space-y-2">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                      {BADGE_CATEGORY_LABELS[cat]}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {items.map((b) => (
                        <AtsuBadgePill
                          key={b.id}
                          badge={b}
                          onClick={() => {
                            setBadgeDrawerOpen(false);
                            setActiveBadgeDetail(b);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeBadgeDetail && (
        <BadgeDetailModal
          badge={activeBadgeDetail}
          isEquipped={equippedBadgeIds.includes(activeBadgeDetail.id)}
          onToggleEquip={handleToggleBadgeEquip}
          onClose={() => setActiveBadgeDetail(null)}
        />
      )}

      {/* Interactive Drag-to-Reposition & Zoom Studio (Avatar & Cover) */}
      <MediaAdjustModal
        open={adjustModal !== null}
        mode={adjustModal || "cover"}
        src={
          adjustModal === "avatar"
            ? prefs.avatarUrl || ""
            : resolvedBanner.src || "/brand/mommyscans-hero.jpg?v=manhwa2k"
        }
        isVideo={adjustModal === "cover" ? resolvedBanner.isVideo : false}
        initialFrame={adjustModal === "avatar" ? avatarFrame : bannerFrame}
        avatarShape={avatarShape}
        onClose={() => setAdjustModal(null)}
        onApply={handleApplyAdjustment}
      />
    </div>
  );
}
