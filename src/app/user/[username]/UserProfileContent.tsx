"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Calendar,
  Circle,
  Edit3,
  EyeOff,
  Flame,
  Heart,
  Layers,
  Lock,
  MessageSquare,
  MinusCircle,
  Moon,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { RankBadge } from "@/components/cosmetics/PathStatus";
import type { RankSummary } from "@/lib/cosmetics/path";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { AvatarMedia } from "@/components/profile/AvatarMedia";
import {
  AvatarWithDecoration,
  CosmeticTagChip,
  CosmeticTitleLine,
  ProfileFrameShell,
  StaffRoleChip,
  IdentityName, AchievementBadgeMedallion,PresetTitle,
} from "@/components/cosmetics/CosmeticArt";
import type { EquippedCosmeticsState } from "@/lib/cosmetics/catalog";
import { SocialLinksDisplay } from "@/components/profile/SocialLinks";
import {COSMETIC_MAP,type CosmeticItem} from "@/lib/cosmetics/catalog"
import {ACHIEVEMENT_CATALOG,type AchievementDefinition} from "@/lib/achievements/catalog"
import { PublicProfileMoments } from "@/components/moments/PublicProfileMoments";
type BadgeItem = CosmeticItem | AchievementDefinition
function PublicPin({badge,size=38}:{badge:BadgeItem;size?:number}){
 return <span className="inline-flex items-center gap-2"><AchievementBadgeMedallion name={badge.name} rarity={badge.rarity} size={size} svgOverride={"slot" in badge?badge.assetSvg:"/cosmetics/svg/achievement-"+badge.slug+".svg"}/>{(size>=48||("rank" in badge && badge.rank))&&badge.name}</span>
}
import {
  DEFAULT_AVATAR_FRAME,
  DEFAULT_BANNER_FRAME,
  type AvatarShape,
  type MediaFraming,
  type PresenceStatus,
} from "@/lib/roles-store";
import { resolveProfileBannerMedia } from "@/lib/banner-storage";
import { formatAppDate } from "@/lib/date";
import { Button } from "@/components/ui/button";

type PublicTab = "overview" | "library" | "badges" | "moments" | "comments";
type LibFilter = "all" | "reading" | "completed" | "plan_to_read" | "paused" | "dropped";

interface PublicProfileRow {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  avatar_framing: MediaFraming | null;
  cover_framing: MediaFraming | null;
  avatar_shape: AvatarShape | null;
  bio: string | null;
  pronouns: string | null;
  reader_title: string | null;
  presence: PresenceStatus | null;
  accent_color: string | null;
  favorite_series_ids: string[] | null;
  equipped_badge_ids: string[] | null;
  user_level: number | null;
  reading_streak: number | null;
  profile_visibility: string | null;
  show_reading_history: boolean | null;
  show_achievements: boolean | null;
  show_statistics: boolean | null;
  social_discord: string | null;
  social_instagram: string | null;
  social_twitter: string | null;
  social_mal: string | null;
  social_anilist: string | null;
  social_website: string | null;
  created_at: string;
  is_banned: boolean | null;
  is_vip: boolean | null;
  vip_tier: string | null;
}

interface RolePill {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface PublicLibraryEntry {
  id: string;
  reading_status: string;
  updated_at: string;
  series_id: string;
  slug: string;
  title: string;
  cover_url: string | null;
  type: string;
  rating_average: number | null;
}

interface PublicCommentEntry {
  id: string;
  content: string;
  is_spoiler: boolean;
  created_at: string;
  series: { title: string; slug: string } | null;
  chapter: { slug: string; chapter_number: number; title: string | null } | null;
}

function getAvatarRadiusClass(shape: AvatarShape | null | undefined): string {
  if (shape === "rounded") return "rounded-2xl";
  return "rounded-full";
}

function PresenceDot({ status }: { status: PresenceStatus }) {
  if (status === "online") return <Circle className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />;
  if (status === "idle") return <Moon className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />;
  if (status === "dnd") return <MinusCircle className="h-3.5 w-3.5 text-rose-500" />;
  return <EyeOff className="h-3.5 w-3.5 text-neutral-400" />;
}

function formatCompactAge(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function normalizeFrame(raw: MediaFraming | null | undefined, fallback: MediaFraming): MediaFraming {
  if (!raw || typeof raw !== "object") return fallback;
  return {
    x: typeof raw.x === "number" ? raw.x : fallback.x,
    y: typeof raw.y === "number" ? raw.y : fallback.y,
    zoom: typeof raw.zoom === "number" ? raw.zoom : fallback.zoom,
    dim: typeof raw.dim === "number" ? raw.dim : fallback.dim,
  };
}

export default function UserProfileContent({ username }: { username: string }) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<PublicTab>("overview");
  const [libFilter, setLibFilter] = useState<LibFilter>("all");
  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);
  const [bannerMedia, setBannerMedia] = useState<{ src: string; isVideo: boolean }>({
    src: "",
    isVideo: false,
  });

  const decodedLookup = useMemo(() => {
    try {
      return decodeURIComponent(username).trim();
    } catch {
      return username.trim();
    }
  }, [username]);

  const profileQ = useQuery({
    queryKey: ["public-profile-v2", decodedLookup.toLowerCase(),user?.id],
    queryFn: async (): Promise<PublicProfileRow | null> => {
      if (!isSupabaseConfigured() || !decodedLookup) return null;
      const cols =
        "user_id,username,display_name,avatar_url,banner_url,avatar_framing,cover_framing,avatar_shape,bio,pronouns,reader_title,presence,accent_color,favorite_series_ids,user_level,reading_streak,profile_visibility,show_reading_history,show_achievements,show_statistics,social_discord,social_instagram,social_twitter,social_mal,social_anilist,social_website,created_at,is_banned,is_vip,vip_tier";

      const byUsername = await supabase
        .from("profiles")
        .select(cols)
        .ilike("username", decodedLookup.replace(/[\\%_]/g,c=>"\\"+c))
        .maybeSingle();

      if (byUsername.data) return byUsername.data as unknown as PublicProfileRow;

      const byDisplay = await supabase
        .from("profiles")
        .select(cols)
        .ilike("display_name", decodedLookup.replace(/[\\%_]/g,c=>"\\"+c))
        .maybeSingle();

      return (byDisplay.data as unknown as PublicProfileRow) ?? null;
    },
    enabled: Boolean(decodedLookup),
    staleTime: 30_000,
  });

  const profile = profileQ.data ?? null;
  const isOwnProfile = Boolean(user?.id && profile?.user_id && user.id === profile.user_id);
  const isPrivate = profile?.profile_visibility !== "public" && !isOwnProfile;

  // Resolve banner media (image / GIF / looping MP4/WebM)
  useEffect(() => {
    let cancelled = false;
    let revokeFn: (() => void) | undefined;
    if (!profile?.banner_url) {
      setBannerMedia({ src: "", isVideo: false });
      return;
    }
    resolveProfileBannerMedia(profile.banner_url).then((res) => {
      if (cancelled) {
        res.revoke?.();
        return;
      }
      revokeFn = res.revoke;
      setBannerMedia({ src: res.src, isVideo: res.isVideo });
    });
    return () => {
      cancelled = true;
      revokeFn?.();
    };
  }, [profile?.banner_url]);

  const rolesQ = useQuery({
    queryKey: ["public-profile-roles-v2", profile?.user_id],
    queryFn: async (): Promise<RolePill[]> => {
      if (!profile?.user_id) return [];
      const [customRes, adminRes, modRes, upRes] = await Promise.all([
        supabase
          .from("user_custom_roles")
          .select("role:role_id(id, name, color, position)")
          .eq("user_id", profile.user_id),
        supabase.rpc("has_role", { _user_id: profile.user_id, _role: "admin" }),
        supabase.rpc("has_role", { _user_id: profile.user_id, _role: "moderator" }),
        supabase.rpc("has_role", { _user_id: profile.user_id, _role: "uploader" }),
      ]);

      const pills: RolePill[] = (customRes.data ?? [])
        .map((row: any) => row?.role)
        .filter((r: any): r is RolePill => Boolean(r?.id && r?.name));

      if (pills.length === 0) {
        if (adminRes.data) pills.push({ id: "staff-admin", name: "Admin", color: "#e11d48", position: 100 });
        if (modRes.data) pills.push({ id: "staff-mod", name: "Moderator", color: "#38bdf8", position: 90 });
        if (upRes.data) pills.push({ id: "staff-up", name: "Uploader", color: "#10b981", position: 80 });
      }

      return pills.sort((a, b) => (b.position ?? 0) - (a.position ?? 0));
    },
    enabled: Boolean(profile?.user_id),
    staleTime: 60_000,
  });

  const cosmeticsQ = useQuery({
    queryKey: ["public-cosmetics", profile?.user_id,user?.id],
    queryFn: async (): Promise<{
      equipped: EquippedCosmeticsState | null; vipTier?:string|null;
      roles: string[];
      path?: RankSummary;
      stats?: { uniqueChapters: number; distinctActiveDays: number };
      earned?: number;
    }> => {
      if (!profile?.user_id) return { equipped: null, roles: [] };
      if(isOwnProfile){
        const {data:{session}}=await supabase.auth.getSession();
        if(session?.user.id===profile.user_id){
          const init={headers:{Authorization:"Bearer "+session.access_token},cache:"no-store" as const};
          const [mine,path]=await Promise.all([fetch("/api/cosmetics/me",init),fetch("/api/cosmetics/path",init)]);
          if(mine.ok){
            const state=await mine.json() as import("@/lib/cosmetics/server").FullUserCosmeticsPayload;
            return {path:path.ok?await path.json() as RankSummary:undefined,stats:state.stats,earned:state.stats.eligibleAwards,vipTier:state.vip.tier,equipped:state.equipped,roles:state.roles};
          }
        }
      }
      const res = await fetch(`/api/cosmetics/public/${profile.user_id}`,{cache:"no-store"});
      if (!res.ok) return { equipped: null, roles: [] };
      const json = (await res.json()) as {
        equipped?: EquippedCosmeticsState;vipTier?:string|null;
        roles?: string[];
        path?: RankSummary;
        stats?: { uniqueChapters: number; distinctActiveDays: number };
        eligibleAwards?:number;
      };
      return { path:json.path, stats: json.stats, earned: json.eligibleAwards, vipTier:json.vipTier,equipped: json.equipped ?? null, roles: json.roles ?? [] };
    },
    enabled: Boolean(profile?.user_id && !isPrivate),
    staleTime: 15000,refetchInterval:60000,
  });

  const statsQ = useQuery({
    queryKey: ["public-profile-stats-v2",profile?.user_id,user?.id],
    queryFn: async () => {
      if (!profile?.user_id) return null;
      const { data } = await supabase.rpc("get_public_profile_stats", {
        _profile_user_id: profile.user_id,
      });
      const row = Array.isArray(data) ? data[0] : data;
      return row as {
        chapters_read?: number;
        series_followed?: number;
        achievements_unlocked?: number;
      } | null;
    },
    enabled: Boolean(profile?.user_id && !isPrivate),
    staleTime: 60_000,
  });

  const libraryQ = useQuery({
    queryKey: ["public-profile-library-v2", profile?.user_id,user?.id],
    queryFn: async (): Promise<PublicLibraryEntry[]> => {
      if (!profile?.user_id) return [];
      const rpcRes = await supabase.rpc("get_public_library_items", {
        _profile_user_id: profile.user_id,
      });
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        return rpcRes.data.map((item: any) => ({
          id: item.library_id || item.series_id,
          reading_status: item.reading_status || "reading",
          updated_at: item.updated_at || "",
          series_id: item.series_id,
          slug: item.series_slug,
          title: item.series_title,
          cover_url: item.series_cover_url ?? null,
          type: item.series_type || "manhwa",
          rating_average: item.rating_average ?? null,
        }));
      }

      const fallback = await supabase
        .from("user_library")
        .select("id, reading_status, updated_at, series:series_id(id, slug, title, cover_url, type, rating_average)")
        .eq("user_id", profile.user_id)
        .order("updated_at", { ascending: false })
        .limit(60);

      return (fallback.data ?? [])
        .filter((r: any) => r.series)
        .map((r: any) => ({
          id: r.id,
          reading_status: r.reading_status || "reading",
          updated_at: r.updated_at || "",
          series_id: r.series.id,
          slug: r.series.slug,
          title: r.series.title,
          cover_url: r.series.cover_url ?? null,
          type: r.series.type || "manhwa",
          rating_average: r.series.rating_average ?? null,
        }));
    },
    enabled: Boolean(
      profile?.user_id &&
        !isPrivate &&
        (isOwnProfile || profile?.show_reading_history !== false)
    ),
    staleTime: 60_000,
  });

  const favoritesQ = useQuery({
    queryKey: ["public-profile-favs-v2", profile?.user_id, profile?.favorite_series_ids?.join(",")],
    queryFn: async () => {
      const ids = Array.isArray(profile?.favorite_series_ids)
        ? profile!.favorite_series_ids.filter(Boolean).slice(0, 5)
        : [];
      if (ids.length === 0) return [];
      const { data } = await supabase
        .from("series")
        .select("id, slug, title, cover_url, type, status, rating_average")
        .in("id", ids);
      const map = new Map((data ?? []).map((s: any) => [s.id, s]));
      return ids.map((id) => map.get(id)).filter(Boolean);
    },
    enabled: Boolean(
      profile?.user_id &&
        !isPrivate &&
        Array.isArray(profile?.favorite_series_ids) &&
        profile.favorite_series_ids.length > 0
    ),
    staleTime: 60_000,
  });

  const commentsQ = useQuery({
    queryKey: ["public-profile-comments-v2", profile?.user_id],
    queryFn: async (): Promise<PublicCommentEntry[]> => {
      if (!profile?.user_id) return [];
      const { data } = await supabase
        .from("comments")
        .select(
          "id, content, is_spoiler, created_at, series:series_id(title, slug), chapter:chapter_id(slug, chapter_number, title)"
        )
        .eq("user_id", profile.user_id)
        .eq("is_hidden", false)
        .order("created_at", { ascending: false })
        .limit(15);

      return (data ?? []).map((c: any) => ({
        id: c.id,
        content: c.content,
        is_spoiler: Boolean(c.is_spoiler),
        created_at: c.created_at,
        series: c.series ?? null,
        chapter: c.chapter ?? null,
      }));
    },
    enabled: Boolean(profile?.user_id && !isPrivate),
    staleTime: 30_000,
  });

  const equippedBadges=(cosmeticsQ.data?.equipped?.featuredBadgeIds??[]).map(id=>COSMETIC_MAP.get(id)||ACHIEVEMENT_CATALOG.find(a=>a.slug===id)).filter((b):b is BadgeItem=>!!b).flatMap(b => {
    if (!("rank" in b) || !b.rank) return [b];
    const label = cosmeticsQ.data?.equipped?.rankLabels?.[b.rank];
    return label ? [{...b, name:label}] : [];
  })
  const filteredLibrary = useMemo(() => {
    const list = libraryQ.data ?? [];
    if (libFilter === "all") return list;
    return list.filter((entry) => entry.reading_status === libFilter);
  }, [libraryQ.data, libFilter]);

  const handleShareProfile = async () => {
    if (!profile) return;
    const handle = profile.username || decodedLookup;
    const url = `${window.location.origin}/user/${encodeURIComponent(handle)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${profile.display_name || handle} on MommyScans`, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Profile link copied!");
      }
    } catch {
      // User cancelled share dialog
    }
  };

  if (profileQ.isLoading) {
    return (
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6 animate-pulse">
        <div className="h-56 sm:h-64 rounded-3xl bg-[var(--surface-1)]" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-[var(--surface-1)]" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-[var(--surface-1)]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="container mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--surface-1)] text-muted-foreground">
          <UserX className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Reader Not Found</h1>
        <p className="text-sm text-muted-foreground">
          We couldn&apos;t find a reader profile matching <span className="font-mono text-foreground">@{decodedLookup}</span>.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Button asChild variant="outline">
            <Link href="/home">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back Home
            </Link>
          </Button>
          <Button asChild>
            <Link href="/leaderboard">View Top Readers</Link>
          </Button>
        </div>
      </div>
    );
  }

  const displayName = profile.display_name?.trim() || profile.username?.trim() || "Reader";
  const handle = profile.username?.trim() || decodedLookup;
  const avatarFrame = normalizeFrame(profile.avatar_framing, DEFAULT_AVATAR_FRAME);
  const coverFrame = normalizeFrame(profile.cover_framing, DEFAULT_BANNER_FRAME);
  const avatarShapeClass = getAvatarRadiusClass(profile.avatar_shape);
  const presence: PresenceStatus = profile.presence || "online";
  const canSeeStats = isOwnProfile || (!isPrivate && profile.show_statistics === true);
  const canSeeLibrary = isOwnProfile || (!isPrivate && profile.show_reading_history === true);
  const canSeeBadges = isOwnProfile || (!isPrivate && profile.show_achievements === true);
  const rolePills = rolesQ.data ?? [];

  const socialValues = {
    social_discord: profile.social_discord || "",
    social_instagram: profile.social_instagram || "",
    social_twitter: profile.social_twitter || "",
    social_mal: profile.social_mal || "",
    social_anilist: profile.social_anilist || "",
    social_website: profile.social_website || "",
  };

  return (
    <div className="container mx-auto max-w-6xl px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
      {/* ─── Collectible-Framed Discord + atsu.moe Profile Hero Card ─── */}
      <ProfileFrameShell
        proof={cosmeticsQ.data?.equipped ?? undefined}
        frameId={cosmeticsQ.data?.equipped?.profileFrameId}
        effectId={cosmeticsQ.data?.equipped?.profileEffectId}
        className="rounded-3xl"
      >
      <div className="overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)]">
        {/* Banner Media */}
        <div className="relative h-44 sm:h-56 md:h-64 w-full overflow-hidden bg-[var(--surface-2)]">
          {bannerMedia.src ? (
            bannerMedia.isVideo ? (
              <video
                src={bannerMedia.src}
                autoPlay
                loop
                muted
                playsInline
                className="h-full w-full object-cover"
                style={{
                  objectPosition: `${coverFrame.x}% ${coverFrame.y}%`,
                  transform: coverFrame.zoom !== 1 ? `scale(${coverFrame.zoom})` : undefined,
                  transformOrigin: `${coverFrame.x}% ${coverFrame.y}%`,
                }}
              />
            ) : (
              <img
                src={bannerMedia.src}
                alt={`${displayName}'s cover banner`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                style={{
                  objectPosition: `${coverFrame.x}% ${coverFrame.y}%`,
                  transform: coverFrame.zoom !== 1 ? `scale(${coverFrame.zoom})` : undefined,
                  transformOrigin: `${coverFrame.x}% ${coverFrame.y}%`,
                }}
              />
            )
          ) : (
            <img src="/cosmetics/horizon.svg" className="h-full w-full object-cover" alt=""/>
          )}

          {/* Adjustable dim + bottom blend into surface-1 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: `rgba(0,0,0,${Math.max(0, Math.min(0.85, (coverFrame.dim ?? 35) / 100))})`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
            style={{
              background: "linear-gradient(0deg, var(--surface-1) 0%, transparent 100%)",
            }}
          />
        </div>

        {/* Identity Row */}
        <div className="px-4 sm:px-6 md:px-10 pb-14 -mt-12 sm:-mt-16 relative z-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-7 min-w-0 max-w-full">
              <div className="relative w-fit shrink-0">
                <AvatarWithDecoration labels={cosmeticsQ.data?.equipped?.rankLabels}
                  decorationId={cosmeticsQ.data?.equipped?.avatarDecorationId}
                  size={104}
                >
                  <div
                    className={`h-full w-full overflow-hidden bg-[var(--surface-2)] ring-4 ring-[var(--surface-1)] shadow-xl ${avatarShapeClass}`}
                  >
                    <AvatarMedia
                      src={profile.avatar_url}
                      alt={displayName}
                      framing={avatarFrame}
                      className="h-full w-full object-cover"
                      fallback={<img src="/cosmetics/fox.svg" alt=""/>}
                    />
                  </div>
                </AvatarWithDecoration>
                <span className="absolute -bottom-2 -right-2 z-30 grid h-6 w-6 place-items-center rounded-full bg-[var(--surface-1)]">
                  <PresenceDot status={presence} />
                </span>
              </div>

              <div className="min-w-0 pb-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="max-w-full text-xl sm:text-2xl font-black tracking-tight truncate">
                    <IdentityName name={displayName} outfit={cosmeticsQ.data?.equipped??undefined}/>
                  </h1>
                  {cosmeticsQ.data?.roles?.map((r) => (
                    <StaffRoleChip key={r} role={r} />
                  ))}
                  <CosmeticTagChip labels={cosmeticsQ.data?.equipped?.rankLabels} tagId={cosmeticsQ.data?.equipped?.tagId} />
                  {cosmeticsQ.data?.vipTier && !cosmeticsQ.data?.equipped?.tagId && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold uppercase"
                      style={{
                        backgroundColor: "color-mix(in srgb, var(--accent-highlight) 20%, var(--surface-2))",
                        color: "var(--accent-highlight)",
                      }}
                    >
                      VIP
                    </span>
                  )}
                  {profile.is_banned && (
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-rose-400">
                      Suspended
                    </span>
                  )}
                  {cosmeticsQ.data?.equipped?.titleId ? (
                    <CosmeticTitleLine labels={cosmeticsQ.data?.equipped?.rankLabels} titleId={cosmeticsQ.data.equipped.titleId} />
                  ) : <PresetTitle label={profile.reader_title}/>}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground font-mono">
                  {canSeeStats && cosmeticsQ.data?.path && <RankBadge status={cosmeticsQ.data.path}/>}
                  <span>@{handle}</span>
                  {profile.pronouns && <span>• {profile.pronouns}</span>}

                  <span className="inline-flex items-center gap-1">
                    • <Calendar className="h-3 w-3" />
                    Joined {formatAppDate(profile.created_at)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleShareProfile()}
                className="h-9 gap-1.5 text-xs border-[var(--border-subtle)] bg-[var(--surface-2)]/70"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </Button>
              {isOwnProfile && (
                <Button asChild size="sm" className="h-9 gap-1.5 text-xs">
                  <Link href="/profile">
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Profile
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {/* Roles + Equipped Badges */}
          {(rolePills.length > 0 || (canSeeBadges && equippedBadges.length > 0)) && (
            <div className="flex flex-wrap items-center gap-2">
              {rolePills.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${r.color} 18%, var(--surface-2))`,
                    color: r.color,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  {r.name}
                </span>
              ))}
              {canSeeBadges &&
                equippedBadges.map((b) => (
                  <button type="button" aria-label={b.name} key={b.slug} onClick={()=>setSelectedBadge(b)}><PublicPin badge={b}/></button>
                ))}
            </div>
          )}

          {/* Bio & Social Links */}
          {!isPrivate && profile.bio && (
            <p className="text-sm text-foreground/85 max-w-2xl whitespace-pre-line leading-relaxed">
              {profile.bio}
            </p>
          )}
          {!isPrivate && (
            <SocialLinksDisplay
              values={socialValues}
              accentColor={profile.accent_color || "var(--accent-primary)"}
            />
          )}
        </div>
      </div>
      </ProfileFrameShell>

      {/* Private Profile Gate */}
      {isPrivate ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-10 text-center space-y-2">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--surface-2)] text-muted-foreground">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">This profile is private</h2>
          <p className="text-sm text-muted-foreground">
            @{handle} has chosen to keep their library, stats, and activity private.
          </p>
        </div>
      ) : (
        <>
          {/* Balanced Full-Width Tab Bar */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1.5 grid grid-cols-5 gap-1">
            {(
              [
                { id: "overview", label: "Overview", icon: Layers },
                { id: "library", label: "Library", icon: BookOpen },
                { id: "badges", label: "Badges", icon: Award },
                { id: "moments", label: "Moments", icon: Sparkles },
                { id: "comments", label: "Comments", icon: MessageSquare },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground"
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ─── OVERVIEW TAB ─── */}
          {activeTab === "overview" && (
            <div className="space-y-5">
              {canSeeStats && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    {
                      label: "Verified chapters",
                      value: cosmeticsQ.data?.stats?.uniqueChapters ?? "—",
                      icon: BookOpen,
                      color: "var(--accent-primary)",
                    },
                    {
                      label: "Library series",
                      value: canSeeLibrary ? statsQ.data?.series_followed ?? "—":"Hidden",
                      icon: Heart,
                      color: "var(--accent-secondary)",
                    },
                    {
                      label: "Verified days",
                      value: cosmeticsQ.data?.stats?.distinctActiveDays ?? "—",
                      icon: Flame,
                      color: "var(--accent-highlight)",
                    },
                    {
                      label: "Verified achievements",
                      value: canSeeBadges ? (cosmeticsQ.data?.earned ?? "—") : "Hidden",
                      icon: Trophy,
                      color: "var(--accent-primary)",
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                          {stat.label}
                        </span>
                        <stat.icon className="h-4 w-4" style={{ color: stat.color }} />
                      </div>
                      <div className="text-2xl font-black text-foreground tabular-nums">
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canSeeStats && <p className="text-xs text-muted-foreground">Only verified checkpoints count. Legacy reading history is unverified. Library series are titles you follow.</p>}

              {/* Top 5 Favorite Series Showcase */}
              {(favoritesQ.data?.length ?? 0) > 0 && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Star className="h-4 w-4" style={{ color: "var(--accent-highlight)" }} />
                      Favorite Series
                    </h2>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      Top {favoritesQ.data?.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {(favoritesQ.data ?? []).map((s: any) => (
                      <Link
                        key={s.id}
                        href={`/title/${s.slug}`}
                        className="group space-y-1.5"
                      >
                        <div className="aspect-[2/3] overflow-hidden rounded-xl bg-[var(--surface-2)]">
                          <img
                            src={s.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
                            alt={s.title}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                          {s.title}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Library Preview */}
              {canSeeLibrary && (libraryQ.data?.length ?? 0) > 0 && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground">Recently Tracked</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("library")}
                      className="text-xs font-semibold text-primary cursor-pointer hover:underline"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {(libraryQ.data ?? []).slice(0, 6).map((item) => (
                      <Link key={item.id} href={`/title/${item.slug}`} className="group space-y-1.5">
                        <div className="aspect-[2/3] overflow-hidden rounded-xl bg-[var(--surface-2)]">
                          <img
                            src={item.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="text-[11px] font-semibold text-foreground line-clamp-1">
                          {item.title}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── LIBRARY TAB ─── */}
          {activeTab === "library" && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-4">
              {!canSeeLibrary ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  <Lock className="mx-auto mb-2 h-5 w-5" />
                  This reader keeps their library hidden.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "reading", label: "Reading" },
                        { id: "completed", label: "Completed" },
                        { id: "plan_to_read", label: "Plan to Read" },
                        { id: "paused", label: "On Hold" },
                        { id: "dropped", label: "Dropped" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setLibFilter(f.id)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                          libFilter === f.id
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredLibrary.length === 0 ? (
                    <div className="py-10 text-center text-sm text-muted-foreground">
                      No series in this list yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                      {filteredLibrary.map((item) => (
                        <Link key={item.id} href={`/title/${item.slug}`} className="group space-y-1.5">
                          <div className="aspect-[2/3] overflow-hidden rounded-xl bg-[var(--surface-2)]">
                            <img
                              src={item.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                          <div className="text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                            {item.title}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ─── BADGES TAB ─── */}
          {activeTab === "badges" && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-4">
              {!canSeeBadges ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  <Lock className="mx-auto mb-2 h-5 w-5" />
                  This reader keeps their badges hidden.
                </div>
              ) : equippedBadges.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  No badges equipped yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {equippedBadges.map((badge) => (
                    <button
                      key={badge.slug}
                      type="button"
                      onClick={() => setSelectedBadge(badge)}
                      className="text-left rounded-xl bg-[var(--surface-2)]/70 p-4 space-y-2 hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
                    >
                      <PublicPin badge={badge} size={58}/>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {badge.description}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ─── MOMENTS TAB ─── */}
          {activeTab === "moments" && (
            <PublicProfileMoments userId={profile.user_id} username={handle} />
          )}

          {/* ─── COMMENTS TAB ─── */}
          {activeTab === "comments" && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] overflow-hidden divide-y divide-[var(--border-subtle)]">
              {(commentsQ.data?.length ?? 0) === 0 ? (
                <div className="p-10 text-center text-sm text-muted-foreground">
                  No public comments from @{handle} yet.
                </div>
              ) : (
                (commentsQ.data ?? []).map((c) => {
                  const href =
                    c.series?.slug && c.chapter?.slug
                      ? `/title/${c.series.slug}/${c.chapter.slug}#comments`
                      : c.series?.slug
                        ? `/title/${c.series.slug}#comments`
                        : "/browse";
                  return (
                    <Link
                      key={c.id}
                      href={href}
                      className="block p-4 hover:bg-[var(--surface-2)]/60 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate font-semibold text-foreground">
                          {c.series?.title || "Discussion"}
                          {c.chapter ? ` — Ch. ${c.chapter.chapter_number}` : ""}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums inline-flex items-center gap-1">
                          {formatCompactAge(c.created_at)}
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                      <p
                        className={`text-sm line-clamp-2 ${
                          c.is_spoiler ? "italic text-muted-foreground" : "text-foreground/85"
                        }`}
                      >
                        {c.is_spoiler ? "Spoiler — open chapter to view" : c.content}
                      </p>
                    </Link>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {/* Read-only Badge Detail Modal */}
      {selectedBadge && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedBadge(null)}
        >
          <div
            data-lenis-prevent
            className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <PublicPin badge={selectedBadge} size={86}/>
              <span className="font-mono text-[11px] text-muted-foreground">
                {selectedBadge.rarity}
              </span>
            </div>
            <p className="text-sm text-foreground/85 leading-relaxed">
              {selectedBadge.description}
            </p>
            <div className="flex items-center justify-between pt-2 text-[11px] font-mono text-muted-foreground">
              <span>{"category" in selectedBadge?selectedBadge.category:selectedBadge.collection}</span>
              
            </div>
            <div className="pt-1 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setSelectedBadge(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
