"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Gift,
  Lock,
  Sparkles,
  Trophy,
  Snowflake,
  ArrowRight,
} from "lucide-react";
import { RewardDialog, SetReward } from "@/components/cosmetics/RewardDialog";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { migrateThemeKey } from "@/config/themes";
import { supabase } from "@/integrations/supabase/client";
import { ProfileCover, collectionOutfit, Portrait } from "@/components/cosmetics/CosmeticArt";
import { MemberName, MemberPortrait } from "@/components/cosmetics/Identity";
import { LostReindeerIllustration } from "@/components/christmas/LostReindeerIllustration";
import { ChristmasOrnamentLoader } from "@/components/christmas/ChristmasOrnamentLoader";
import { emitFestiveSnowBurst } from "@/lib/festive-snow-burst";
import type { WinterMissionSlug } from "@/app/api/christmas/event/route";

interface WinterMissionItem {
  slug: WinterMissionSlug;
  dayLabel: string;
  title: string;
  description: string;
  ornamentName: string;
  current: number;
  target: number;
  eligible: boolean;
  claimedAt: string | null;
}

interface WinterCollectionSummary {
  edition: string;
  name: string;
  season?: string;
  tagline: string;
  questActive: boolean;
  rules: { eventChapters?: number; eventDays?: number } | null;
  pieceCount: number;
  owned: boolean;

}

interface WinterLeaderRow {
  place: number;
  userId: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  winterChapters: number;
  ornamentsLit: number;
}

interface WinterEventResponse {
  serverNow: number;
  event: {
    id: string;
    enabled: boolean;
    starts: string | null;
    ends: string | null;
  };
  newYearEvent?: {
    id: string;
    enabled: boolean;
    starts: string | null;
    ends: string | null;
  };
  authenticated: boolean;
  isAdmin?: boolean;
  viewerDisplayName: string | null;
  progress: {
    winterChapters: number;
    winterDays: number;
    distinctGenres: number;
    completedSeries: number;
    totalVerifiedChapters: number;
  } | null;
  missions: WinterMissionItem[];
  collections: WinterCollectionSummary[];
  leaderboard: WinterLeaderRow[];
}

const SLOTS_PREVIEW: Array<{ slot: string; label: string }> = [
  { slot: "avatar_decoration", label: "Halo" },
  { slot: "profile_frame", label: "Surround" },
  { slot: "nameplate", label: "Plaque" },
  { slot: "achievement_badge", label: "Seal" },
  { slot: "name_style", label: "Lettering" },
  { slot: "profile_effect", label: "Reveal" },
  { slot: "tag", label: "Mark" },
  { slot: "title", label: "Title" },
];

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function formatRemaining(ms: number) {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return { days, hours, minutes, seconds };
}

/**
 * Miniature illustrated Christmas tree whose lit ornaments reflect
 * the reader's verified claimed event missions from the database.
 */
function ProgressChristmasTree({ claimedSlugs }: { claimedSlugs: Set<string> }) {
  const ornaments: Array<{
    slug: WinterMissionSlug;
    cx: number;
    cy: number;
    litColor: string;
    label: string;
  }> = [
    { slug: "advent-first-chapter", cx: 88, cy: 96, litColor: "#A52639", label: "Cranberry Bauble" },
    { slug: "advent-three-genres", cx: 118, cy: 110, litColor: "#34D399", label: "Holly Medallion" },
    { slug: "advent-three-day-streak", cx: 74, cy: 148, litColor: "#D9B674", label: "Brass Lantern" },
    { slug: "advent-ten-chapters", cx: 128, cy: 158, litColor: "#BCE3F5", label: "Frost Crystal" },
    { slug: "advent-series-complete", cx: 100, cy: 186, litColor: "#FFE49C", label: "Sovereign Crown" },
  ];
  const starLit = claimedSlugs.has("easter-egg-bell");

  return (
    <svg viewBox="0 0 200 250" id="winter-tree" className="w-44 h-56 mx-auto" fill="none" aria-hidden="true">
      {/* Tree stand */}
      <ellipse cx="100" cy="234" rx="54" ry="8" fill="rgba(217,182,116,0.12)" />
      <rect x="90" y="206" width="20" height="24" rx="2" fill="#4A3222" />
      <path d="M78 230 H122 L117 222 H83 Z" fill="#8A6421" />

      {/* 3 Sculpted Evergreen Tiers */}
      <path
        d="M100 38 L58 104 Q79 97 100 105 Q121 97 142 104 Z"
        fill="#103C2F"
        stroke="rgba(217,182,116,0.32)"
        strokeWidth="1"
      />
      <path
        d="M100 82 L44 160 Q72 151 100 161 Q128 151 156 160 Z"
        fill="#103C2F"
        stroke="rgba(217,182,116,0.32)"
        strokeWidth="1"
      />
      <path
        d="M100 132 L30 212 Q65 202 100 213 Q135 202 170 212 Z"
        fill="#103C2F"
        stroke="rgba(217,182,116,0.32)"
        strokeWidth="1"
      />

      <g className="bough-flurries" fill="#ecfaff">
        <circle cx="66" cy="98" r="2"/><circle cx="140" cy="100" r="1.5"/>
        <circle cx="48" cy="156" r="2"/><circle cx="149" cy="151" r="2.2"/>
        <circle cx="40" cy="205" r="1.6"/><circle cx="161" cy="210" r="2"/>
      </g>
      {/* Snow tips */}
      <path
        className="snow-trace" d="M62 102 Q80 95 100 102 Q120 95 138 102 M48 158 Q74 149 100 158 Q126 149 152 158 M35 210 Q68 200 100 210 Q132 200 165 210"
        stroke="#F7F0E2"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Draped champagne garland cords */}
      <path d="M68 90 Q100 106 132 90" stroke="#D9B674" strokeWidth="1.15" strokeDasharray="3 3" opacity="0.72" />
      <path d="M55 142 Q100 164 145 142" stroke="#D9B674" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.72" />
      <path d="M42 192 Q100 216 158 192" stroke="#D9B674" strokeWidth="1.25" strokeDasharray="3 3" opacity="0.72" />

      {/* 5 Mission Ornaments */}
      {ornaments.map((o) => {
        const lit = claimedSlugs.has(o.slug);
        return (
          <g key={o.slug} transform={`translate(${o.cx} ${o.cy})`}>
            {lit && <circle cx="0" cy="0" r="11" fill={o.litColor} opacity="0.24" />}
            <line x1="0" y1="-8" x2="0" y2="-5" stroke="#D9B674" strokeWidth="1.1" />
            <circle
              cx="0"
              cy="0"
              r="5.6"
              fill={lit ? o.litColor : "rgba(255,255,255,0.08)"}
              stroke={lit ? "#FFF8E1" : "rgba(217,182,116,0.34)"}
              strokeWidth="1.1"
            />
            {lit && <circle cx="-1.6" cy="-1.6" r="1.4" fill="#FFFFFF" opacity="0.85" />}
          </g>
        );
      })}

      {/* North Star Topper (Secret Easter Egg Ornament) */}
      <g transform="translate(100 24)">
        {starLit && <circle cx="0" cy="0" r="18" fill="#FFE699" opacity="0.28" />}
        <path
          d="M0 -16 L3.8 -3.8 L16 0 L3.8 3.8 L0 16 L-3.8 3.8 L-16 0 L-3.8 -3.8 Z"
          fill={starLit ? "#D9B674" : "rgba(217,182,116,0.22)"}
          stroke={starLit ? "#FFF8E3" : "rgba(217,182,116,0.45)"}
          strokeWidth="1"
        />
        {starLit && <circle cx="0" cy="0" r="3" fill="#FFFFFF" />}
      </g>
    </svg>
  );
}

/**
 * Gift-box illustration with one-time lid-unwrapping animation on reward claim.
 */
function AdventGiftBoxSvg({
  opened,
  justOpened,
}: {
  opened: boolean;
  justOpened: boolean;
}) {
  return (
    <svg viewBox="0 0 56 56" width="46" height="46" fill="none" aria-hidden="true">
      {/* Box base */}
      <rect
        x="10"
        y="25"
        width="36"
        height="24"
        rx="3"
        fill={opened ? "#103C2F" : "#A52639"}
        stroke="#D9B674"
        strokeWidth="1.2"
      />
      <rect x="25" y="25" width="6" height="24" fill="#D9B674" />

      {/* Sparkle inside opened box */}
      {opened && (
        <path
          d="M28 11 L30 16.5 L35.5 18.5 L30 20.5 L28 26 L26 20.5 L20.5 18.5 L26 16.5 Z"
          fill="#FFE89E"
        />
      )}

      {/* Lid + Satin Bow (animates once when justOpened is true) */}
      <g
        style={{
          transformOrigin: "10px 24px",
          transform: opened
            ? "translate3d(-3px, -11px, 0) rotate(-22deg)"
            : "translate3d(0, 0, 0) rotate(0deg)",
          transition: justOpened
            ? "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)"
            : "transform 240ms ease",
        }}
      >
        <path
          d="M28 17 C22 10, 16 13, 19 18 C21 20, 25 18, 28 17 C31 18, 35 20, 37 18 C40 13, 34 10, 28 17 Z"
          fill="#D9B674"
        />
        <rect
          x="8"
          y="18"
          width="40"
          height="8"
          rx="2"
          fill={opened ? "#164A3B" : "#B82B40"}
          stroke="#D9B674"
          strokeWidth="1.2"
        />
        <rect x="25" y="18" width="6" height="8" fill="#D9B674" />
      </g>
    </svg>
  );
}

export function WinterEventClient({
  initialData,
}: {
  initialData?: WinterEventResponse | null;
} = {}) {
  const { user } = useAuth();
  const { settings, updateSettings } = useReaderSettings();
  const queryClient = useQueryClient();

  const effectiveTheme = migrateThemeKey(settings.colorTheme);
  const isChristmas =
    settings.themeMode !== "system" && effectiveTheme.startsWith("christmas-");
  const isIvory = effectiveTheme === "christmas-ivory";

  const [selectedEdition, setSelectedEdition] = useState("winter-wish");
  const [popup, setPopup] = useState<{title:string; text:string; locked?:boolean; earned?:string[]; image?:string; edition?:string}>();
  const dismiss = () => setPopup(undefined);
  const [claimingSlug, setClaimingSlug] = useState<string | null>(null);
  const [justOpenedSlug, setJustOpenedSlug] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [clientMounted, setClientMounted] = useState(false);
  const [nowTick, setNowTick] = useState(() => initialData?.serverNow ?? 0);

  const eventQuery = useQuery<WinterEventResponse>({
    queryKey: ["christmas-event-hub", user?.id ?? "anon"],
    initialData: !user && initialData ? initialData : undefined,
    placeholderData: initialData ?? undefined,
    queryFn: async () => {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/christmas/event", { headers });
      if (!res.ok) throw new Error("Failed to load winter event");
      const json = (await res.json()) as WinterEventResponse;
      setClockOffsetMs(json.serverNow - Date.now());
      return json;
    },
    staleTime: 15_000,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    setClientMounted(true);
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const data = eventQuery.data;
  const syncedNow = (nowTick || data?.serverNow || 0) + clockOffsetMs;

  const eventTiming = useMemo(() => {
    const ev = data?.event;
    if (!ev?.starts || !ev?.ends) {
      return { state: "unscheduled" as const, remainingMs: 0, localEndLabel: null };
    }
    const startsMs = Date.parse(ev.starts);
    const endsMs = Date.parse(ev.ends);
    const formatTs = (ms: number, withUtc = true) => {
      const utc = new Date(ms).toUTCString();
      if (!clientMounted) return utc;
      const fmt = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      });
      return withUtc ? `${fmt.format(new Date(ms))} · ${utc}` : fmt.format(new Date(ms));
    };

    if (!ev.enabled) {
      return {
        state: "paused" as const,
        remainingMs: 0,
        localEndLabel: formatTs(endsMs),
      };
    }
    if (syncedNow < startsMs) {
      return {
        state: "upcoming" as const,
        remainingMs: startsMs - syncedNow,
        localEndLabel: formatTs(startsMs, false),
      };
    }
    if (syncedNow >= endsMs) {
      return {
        state: "ended" as const,
        remainingMs: 0,
        localEndLabel: formatTs(endsMs),
      };
    }
    return {
      state: "active" as const,
      remainingMs: endsMs - syncedNow,
      localEndLabel: formatTs(endsMs),
    };
  }, [clientMounted, data?.event, syncedNow]);

  const countdown = formatRemaining(eventTiming.remainingMs);

  const newYearTiming = useMemo(() => {
    const ev=data?.newYearEvent;
    if(!ev?.enabled||!ev.starts||!ev.ends)return {phase:"closed",remainingMs:0,label:"Unscheduled"};
    const starts=Date.parse(ev.starts),dbEndMs=Date.parse(ev.ends);
    const formatTs = (ms: number) => {
      const utc = new Date(ms).toUTCString();
      if (!clientMounted) return utc;
      const fmt = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      });
      return `${fmt.format(new Date(ms))} · ${utc}`;
    };

    if (syncedNow < starts) {
      return {
        phase: "countdown" as const,
        remainingMs: starts - syncedNow,
        label: formatTs(starts),
      };
    }
    return {
      phase: syncedNow<dbEndMs?"live":"closed",
      remainingMs: Math.max(0, dbEndMs - syncedNow),
      label: formatTs(dbEndMs),
    };
  }, [clientMounted, data?.newYearEvent, syncedNow]);

  const nyCountdown = formatRemaining(newYearTiming.remainingMs);
  const firstDawnCollection = data?.collections.find((c) => c.edition === "first-dawn-2027");

  const claimedSlugs = useMemo(() => {
    const s = new Set<string>();
    for (const m of data?.missions ?? []) {
      if (data?.isAdmin || m.claimedAt) s.add(m.slug);
    }
    return s;
  }, [data?.missions, data?.isAdmin]);

  const activeCollection =
    data?.collections.find((c) => c.edition === selectedEdition) ??
    data?.collections[0] ?? {
      edition: "winter-wish",
      name: "Winter Wish",
      tagline: "Ice-blue enamel and a silver snowflake crest.",
      questActive: false,
      rules: { eventChapters: 50, eventDays: 7 },
      pieceCount: 8,
      owned: false,

    };

  const claimMission = async (slug: WinterMissionSlug, triggerEl: HTMLElement) => {
    if (!user) {
      toast("Sign in to unwrap and record your seasonal rewards.");
      return;
    }
    const mission = data?.missions.find(m => m.slug === slug);
    if (!mission?.eligible && !mission?.claimedAt) {
      setPopup({title: mission?.ornamentName ?? "Winter gift", locked: true, text: mission?.description ?? "Complete the required reading first."});
      return;
    }
    setClaimingSlug(slug);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/christmas/event", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ missionSlug: slug }),
      });
      const payload = (await res
        .json()
        .catch(() => ({}))) as { error?: string; alreadyClaimed?: boolean; earned?: string[] };
      if (!res.ok) {
        toast.error(payload?.error || "Could not claim mission yet.");
        return;
      }
      setJustOpenedSlug(slug);
      emitFestiveSnowBurst(triggerEl, 14);
      setPopup({
        title: mission.ornamentName, earned: payload.earned,
        text: mission.ornamentName + (payload.alreadyClaimed ? " is already lit" : " is now lit") + " on your Winter Tree.",
      });
      await queryClient.invalidateQueries({ queryKey: ["christmas-event-hub"] });
    } catch {
      toast.error("Network error while claiming gift.");
    } finally {
      setClaimingSlug(null);
    }
  };

  const handleCopyMilestoneSummary = async (btn: HTMLElement) => {
    const p = data?.progress;
    const readerName = data?.viewerDisplayName || "A MommyScans Reader";
    const summary = p
      ? `${readerName}'s Winter Solstice Archive Card — ${p.winterChapters} winter chapters read · ${p.winterDays} active winter days · ${p.distinctGenres} genres explored · ${claimedSlugs.size}/6 tree ornaments lit on vnrscans.com/christmas`
      : `Explore the Winter Solstice Manga Library Event on https://vnrscans.com/christmas`;
    try {
      await navigator.clipboard.writeText(summary);
      emitFestiveSnowBurst(btn, 8);
      toast.success("Copied Winter Milestone summary to clipboard.");
    } catch {
      toast.error("Clipboard unavailable.");
    }
  };

  const handleDownloadMilestoneCard = (btn: HTMLElement) => {
    const p = data?.progress;
    const readerName = data?.viewerDisplayName || "Archive Reader";
    const canvas = document.createElement("canvas");
    canvas.width = 880;
    canvas.height = 460;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Deep Midnight Pine card canvas
    const bg = ctx.createLinearGradient(0, 0, 880, 460);
    bg.addColorStop(0, "#0B201A");
    bg.addColorStop(1, "#103C2F");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 880, 460);

    // Subtle champagne inner frame
    ctx.strokeStyle = "rgba(217, 182, 116, 0.36)";
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, 836, 416);

    // Cranberry corner ribbon accent
    ctx.fillStyle = "#A52639";
    ctx.fillRect(48, 22, 26, 44);
    ctx.fillStyle = "#D9B674";
    ctx.font = "600 13px Georgia, serif";
    ctx.fillText("WINTER SOLSTICE ARCHIVE · MommyScans", 94, 54);

    ctx.fillStyle = "#F7F0E2";
    ctx.font = "700 36px Georgia, serif";
    ctx.fillText(`${readerName}’s Winter Reading Card`, 48, 118);

    const stats = [
      { label: "Winter Chapters", value: p ? String(p.winterChapters) : "0" },
      { label: "Active Event Days", value: p ? String(p.winterDays) : "0" },
      { label: "Genres Explored", value: p ? String(p.distinctGenres) : "0" },
      { label: "Tree Ornaments Lit", value: `${claimedSlugs.size} / 6` },
    ];

    stats.forEach((st, idx) => {
      const x = 48 + idx * 198;
      ctx.fillStyle = "rgba(11, 32, 26, 0.65)";
      ctx.fillRect(x, 168, 182, 132);
      ctx.strokeStyle = "rgba(217, 182, 116, 0.22)";
      ctx.strokeRect(x, 168, 182, 132);

      ctx.fillStyle = "#D9B674";
      ctx.font = "700 38px monospace";
      ctx.fillText(st.value, x + 20, 232);

      ctx.fillStyle = "#D4DFDA";
      ctx.font = "500 14px sans-serif";
      ctx.fillText(st.label, x + 20, 268);
    });

    ctx.fillStyle = "#9AB0A7";
    ctx.font = "400 14px Georgia, serif";
    ctx.fillText(
      "Verified server reading record · Warm winter reading from the MommyScans archive.",
      48,
      392
    );

    const link = document.createElement("a");
    link.download = "mommyscans-winter-reading-card.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    emitFestiveSnowBurst(btn, 10);
    toast.success("Downloaded Winter Reading Milestone Card.");
  };

  function inspectPiece(slot: string, label: string, c = activeCollection) {
    const progress = data?.progress;
    const available = c.questActive && (c.season==="new_year"?newYearTiming.phase==="live":eventTiming.state==="active");
    setPopup({
      title: c.name+" "+label, locked: !c.owned, edition: c.edition,
      image: "/cosmetics/svg/p-"+c.edition+"-"+slot+".svg?v=baroque2",
      text: c.owned ? "You own this piece. Choose it in Profile Studio." :
        !available ? "Preview only. This quest is currently closed." :
        "Complete "+c.rules?.eventChapters+" new verified chapters across "+c.rules?.eventDays+
        " UTC days during the event. "+(c.season==="new_year"?"Check your New Year progress in Collections.":progress ? "Your progress is "+progress.winterChapters+" chapters and "+progress.winterDays+" days." : "Sign in to track progress."),
    });
  }

  if (eventQuery.isLoading) {
    return (
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 py-8 sm:py-10 space-y-8">
        <header
          className="rounded-2xl p-6 sm:p-8 space-y-3"
          style={{
            backgroundColor: isIvory ? "#F2E9D8" : "#0E2820",
            border: isIvory
              ? "1px solid rgba(16, 60, 47, 0.10)"
              : "1px solid rgba(217, 182, 116, 0.09)",
          }}
        >
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
            style={{
              backgroundColor: isIvory ? "rgba(16, 60, 47, 0.09)" : "rgba(217, 182, 116, 0.12)",
              color: isIvory ? "#103C2F" : "#D9B674",
            }}
          >
            <Snowflake className="h-3.5 w-3.5" />
            <span>Seasonal Library Event</span>
          </span>
          <h1 className="type-page-title text-foreground">
            The Winter Solstice Reading Room
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Read chapters across the catalog to complete advent missions, unwrap gift boxes, and illuminate your library Christmas tree.
          </p>
        </header>
        <div className="min-h-[38vh] flex items-center justify-center px-4">
          <ChristmasOrnamentLoader label="Unsealing the Winter Archive…" />
        </div>
      </div>
    );
  }

  if (eventQuery.isError && !data) return (
    <div role="alert" className="container mx-auto max-w-3xl p-8 text-center space-y-3">
      <h1 className="type-page-title text-foreground">The Winter Solstice Reading Room</h1>
      <p className="text-sm text-[var(--text-secondary)]">
        Winter event details are temporarily unavailable.
      </p>
      <button
        type="button"
        onClick={() => void eventQuery.refetch()}
        className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
      >
        Retry
      </button>
    </div>
  );

  return (
    <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 py-8 sm:py-10 space-y-10">
      {popup && (popup.earned?.length ?
        <SetReward slugs={popup.earned} onClose={dismiss}><p>{popup.text}</p></SetReward> :
        <RewardDialog title={popup.title} locked={popup.locked} image={popup.image} onClose={dismiss}
          action={popup.edition ? <Link href={user ? "/profile?edition="+popup.edition : "/auth"}>{user ? "Profile Studio" : "Sign in"}</Link> :
          !popup.locked ? <button type="button" onClick={() => {dismiss();document.getElementById("winter-tree")?.scrollIntoView({block:"center"});}}>View tree</button> : undefined}>
          <p>{popup.text}</p>
        </RewardDialog>)}
      {/* ─── 1. Hero Header + Live Database Countdown + Single Seasonal Toggle ─── */}
      <section
        className="relative overflow-hidden rounded-2xl p-6 sm:p-8"
        style={{
          backgroundColor: isIvory ? "#F2E9D8" : "#0E2820",
          border: isIvory
            ? "1px solid rgba(16, 60, 47, 0.10)"
            : "1px solid rgba(217, 182, 116, 0.09)",
        }}
      >
        {/* Subtle clickable hidden Easter Egg bell in top-right corner */}
        <button
          type="button"

          onClick={(e) => void claimMission("easter-egg-bell", e.currentTarget)}
          title="A tiny brass bell hangs under the cornice…"
          aria-label="Ring the hidden archive bell"
          className="absolute right-4 top-3 grid h-8 w-8 place-items-center rounded-full opacity-75 hover:opacity-100 hover:scale-110 transition-transform cursor-pointer"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
            <path
              d="M12 4 C9 4, 7.5 6.4, 7.2 10.2 C6.9 12.6, 5.5 14, 5 15 H19 C18.5 14, 17.1 12.6, 16.8 10.2 C16.5 6.4, 15 4, 12 4 Z"
              fill="#D9B674"
              stroke="#6E4F1D"
              strokeWidth="1"
            />
            <circle cx="12" cy="3.2" r="1.4" fill="#A52639" />
            <circle cx="12" cy="16.3" r="1.8" fill="#FFF3C4" />
          </svg>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
                style={{
                  backgroundColor: isIvory ? "rgba(16, 60, 47, 0.09)" : "rgba(217, 182, 116, 0.12)",
                  color: isIvory ? "#103C2F" : "#D9B674",
                }}
              >
                <Snowflake className="h-3.5 w-3.5" />
                <span>Seasonal Library Event</span>
              </span>

              {!isChristmas ? (
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      themeMode: "custom",
                      colorTheme: "christmas-noir",
                      customAccentHex: "",
                      customSecondaryHex: "",
                      customHighlightHex: "",
                    })
                  }
                  className="rounded-full px-3 py-1 text-xs font-medium bg-[#103C2F] text-[#F7F0E2] hover:bg-[#164A3B] transition-colors cursor-pointer"
                >
                  Switch to Christmas Noir
                </button>
              ) : (
                <button
                  type="button"
                  data-no-snow=""
                  onClick={() =>
                    updateSettings({ snowfallEnabled: settings.snowfallEnabled === false })
                  }
                  className="rounded-full px-3 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isIvory ? "rgba(16,60,47,0.06)" : "rgba(255,255,255,0.05)",
                  }}
                >
                  Seasonal Effects: {settings.snowfallEnabled !== false ? "On" : "Off"}
                </button>
              )}
            </div>

            <h1 className="type-page-title text-foreground">
              The Winter Solstice Reading Room
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
              Read chapters across the catalog to complete advent missions, unwrap gift boxes, and illuminate your library Christmas tree. Every claimed ornament and unlocked seasonal cosmetic stays permanently in your inventory after the event ends.
            </p>

            {/* Live Timezone-Aware Countdown */}
            <div className="pt-1 space-y-2">
              {eventTiming.state === "active" || eventTiming.state === "upcoming" ? (
                <>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {[
                      { v: countdown.days, label: "Days" },
                      { v: countdown.hours, label: "Hours" },
                      { v: countdown.minutes, label: "Min" },
                      { v: countdown.seconds, label: "Sec" },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="min-w-[66px] rounded-xl px-3 py-2 text-center"
                        style={{
                          backgroundColor: isIvory ? "#FCF8EF" : "#0B201A",
                          border: isIvory
                            ? "1px solid rgba(16, 60, 47, 0.09)"
                            : "1px solid rgba(217, 182, 116, 0.10)",
                        }}
                      >
                        <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-foreground">
                          {String(unit.v).padStart(2, "0")}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                          {unit.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {eventTiming.state === "active" ? "Event closes " : "Event opens "}
                    <span className="text-foreground font-medium">{eventTiming.localEndLabel}</span>
                  </p>
                </>
              ) : (
                <p className="text-xs font-medium text-[var(--muted-foreground)]">
                  {eventTiming.state === "ended"
                    ? `Seasonal window concluded (${eventTiming.localEndLabel}). Previously earned cosmetics remain permanently owned.`
                    : "Seasonal window is currently in preview mode."}
                </p>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/browse"
                data-christmas-cta="true"
                className="christmas-special-btn inline-flex items-center gap-2 rounded-lg bg-[#A52639] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F7F0E2] hover:bg-[#B82B40]"
              >
                <BookOpen className="h-4 w-4" />
                Read Chapters
              </Link>
              <Link
                href={user ? "/profile" : "/auth"}
                data-no-snow=""
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: "#103C2F",
                  color: "#F7F0E2",
                  border: "1px solid rgba(217, 182, 116, 0.16)",
                }}
              >
                {user ? "Profile Decorations" : "Sign In to Track Progress"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Right Column: Miniature Illustrated Christmas Tree Progress */}
          <div
            className="lg:col-span-5 rounded-2xl p-5 text-center space-y-2"
            style={{
              backgroundColor: isIvory ? "#FCF8EF" : "#0B201A",
              border: isIvory
                ? "1px solid rgba(16, 60, 47, 0.09)"
                : "1px solid rgba(217, 182, 116, 0.08)",
            }}
          >
            <ProgressChristmasTree claimedSlugs={claimedSlugs} />
            <div className="font-mono text-xs font-semibold text-[#D9B674]">
              {claimedSlugs.size} of 6 Ornaments Illuminated
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {user
                ? "Unwrap completed mission gifts below to light each ornament and the North Star topper."
                : "Sign in to illuminate ornaments from your verified reading history."}
            </p>
          </div>
        </div>
      </section>

      {/* ─── 1B. New Year 2027 Countdown & First Dawn Collection Preview ─── */}
      <section
        id="new-year-2027"
        className="rounded-2xl p-5 sm:p-7"
        style={{
          background: isIvory
            ? "linear-gradient(135deg, #F6EFE0 0%, #EAE0CC 100%)"
            : "linear-gradient(135deg, #0D1B2E 0%, #0E2820 100%)",
          border: isIvory
            ? "1px solid rgba(16, 60, 47, 0.10)"
            : "1px solid rgba(243, 207, 122, 0.12)",
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3.5">
            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium"
              style={{
                backgroundColor: isIvory ? "rgba(27, 53, 86, 0.10)" : "rgba(243, 207, 122, 0.14)",
                color: isIvory ? "#1B3556" : "#F3CF7A",
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {newYearTiming.phase === "countdown"
                  ? "Upcoming Drop · New Year 2027 Preview"
                  : newYearTiming.phase==="live"?"New Year 2027 Celebration Live":"New Year · Closed"}
              </span>
            </div>

            <h2 className="type-section text-foreground">
              Countdown to New Year 2027 — First Dawn Collection
            </h2>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Preview the upcoming 8-piece{" "}
              <strong className="text-foreground font-semibold">First Dawn 2027</strong>{" "}
              astronomical clockwork &amp; champagne-gold fireworks set.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {[
                { v: nyCountdown.days, label: "Days" },
                { v: nyCountdown.hours, label: "Hours" },
                { v: nyCountdown.minutes, label: "Min" },
                { v: nyCountdown.seconds, label: "Sec" },
              ].map((u) => (
                <div
                  key={u.label}
                  className="min-w-[64px] rounded-xl px-3 py-2 text-center"
                  style={{
                    backgroundColor: isIvory ? "#FCF8EF" : "rgba(11, 24, 38, 0.72)",
                    border: isIvory
                      ? "1px solid rgba(27, 53, 86, 0.12)"
                      : "1px solid rgba(243, 207, 122, 0.14)",
                  }}
                >
                  <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-foreground">
                    {String(u.v).padStart(2, "0")}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                    {u.label}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-[var(--muted-foreground)]">
              {newYearTiming.phase === "countdown"
                ? "Opens · "
                : "Window end · "}
              <span className="font-medium text-foreground">{newYearTiming.label}</span>
              {firstDawnCollection?.rules
                ? ` · Goal: ${firstDawnCollection.rules.eventChapters ?? 50} chapters across ${firstDawnCollection.rules.eventDays ?? 7} days`
                : ""}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-christmas-cta="true"
                onClick={() => {
                  setSelectedEdition("first-dawn-2027");
                  document
                    .getElementById("seasonal-collections-gallery")
                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
                className="christmas-special-btn inline-flex items-center gap-2 rounded-lg bg-[#1B3556] px-4 py-2 text-xs font-semibold text-[#F7F0E2] hover:bg-[#23446E] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F3CF7A]" />
                Inspect All 8 New Year Pieces
              </button>
              <Link
                href="/collections#first-dawn-2027"
                data-no-snow=""
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-black/10 transition-colors"
                style={{ border: "1px solid rgba(243, 207, 122, 0.18)" }}
              >
                Open in Collector’s Gallery →
              </Link>
            </div>
          </div>

          {/* Live New Year 2027 ProfileCover Preview */}
          <div className="lg:col-span-5 flex flex-col items-center gap-2">
            <ProfileCover
              mode={isIvory ? "light" : "dark"}
              outfit={collectionOutfit("First Dawn 2027")}
              displayName={data?.viewerDisplayName || "MommyScans"}
              username={
                data?.viewerDisplayName
                  ? data.viewerDisplayName.toLowerCase().replace(/\s+/g, "")
                  : "2027"
              }
            />
            <span className="text-[11px] font-mono text-[var(--muted-foreground)]">
              Live New Year 2027 Outfit Preview · First Dawn 2027
            </span>
          </div>
        </div>
      </section>

      {/* ─── 2. Daily & Seasonal Advent Gift-Box Missions (100% DB Verified) ─── */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="type-section text-foreground">
              Advent Reading Missions
            </h2>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              All progress is calculated directly from verified chapter completions in the database.
            </p>
          </div>
          {data?.progress && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] font-mono">
              <span>{data.progress.winterChapters} winter chs</span>
              <span>·</span>
              <span>{data.progress.winterDays} active days</span>
              <span>·</span>
              <span>{data.progress.distinctGenres} genres</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(data?.missions ?? []).map((m) => {
            const claimed = claimedSlugs.has(m.slug);
            const pct = claimed ? 100 : Math.min(100, Math.round((m.current / Math.max(1, m.target)) * 100));
            const canClaim = Boolean(user && m.eligible && !claimed && eventTiming.state === "active");

            return (
              <article
                key={m.slug}
                className="flex flex-col justify-between rounded-xl p-4 space-y-4"
                style={{
                  backgroundColor: isIvory ? "#FCF8EF" : "#0E2820",
                  border: isIvory
                    ? "1px solid rgba(16, 60, 47, 0.09)"
                    : "1px solid rgba(217, 182, 116, 0.08)",
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-block text-[11px] font-mono text-[#D9B674]">
                      {m.dayLabel} · {m.ornamentName}
                    </span>
                    <h3 className="text-sm font-bold text-foreground">{m.title}</h3>
                    <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
                      {m.description}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <AdventGiftBoxSvg
                      opened={claimed}
                      justOpened={justOpenedSlug === m.slug}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[var(--muted-foreground)] mb-1">
                      <span>Progress</span>
                      <span className="tabular-nums text-foreground">
                        {m.current+" / "+m.target}
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{
                        backgroundColor: isIvory
                          ? "rgba(16, 60, 47, 0.10)"
                          : "rgba(255, 255, 255, 0.07)",
                      }}
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: claimed ? "#1F6E56" : "#D9B674",
                        }}
                      />
                    </div>
                  </div>

                  {claimed ? (
                    <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-emerald-300 bg-[#103C2F]/60">
                      <Check className="h-3.5 w-3.5" />
                      Ornament Illuminated
                    </div>
                  ) : canClaim ? (
                    <button
                      type="button"
                      disabled={!!claimingSlug}
                      data-christmas-cta="true"
                      onClick={(e) => void claimMission(m.slug, e.currentTarget)}
                      className="christmas-special-btn inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#A52639] py-2 text-xs font-semibold text-[#F7F0E2] hover:bg-[#B82B40] cursor-pointer disabled:opacity-60"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      {claimingSlug === m.slug
                        ? "Unwrapping…"
                        : m.slug === "easter-egg-bell"
                          ? "Ring Golden Bell & Claim"
                          : "Unwrap Gift & Claim"}
                    </button>
                  ) : (
                    <button type="button" onClick={() => setPopup({title:m.ornamentName,locked:true,
                      text:m.description+" "+(!user ? "Sign in to track progress." : eventTiming.state !== "active" ? "Claims are closed." : m.current+" / "+m.target)})}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs text-[var(--muted-foreground)] bg-black/15">
                      <Lock className="h-3 w-3" />
                      {!user
                        ? "Sign in to track"
                        : "How to unlock"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ─── 3. Exclusive Christmas & New Year Collections Gallery & Locked Preview ─── */}
      <section id="seasonal-collections-gallery" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="type-section text-foreground">
              Winter, Christmas &amp; New Year Collections
            </h2>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              Preview all five 8-piece seasonal sets (including First Dawn 2027) on a live profile card.
            </p>
          </div>
          <Link
            href={`/collections#${activeCollection.edition}`}
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            Open Full Collector’s Gallery →
          </Link>
        </div>

        {/* Collection Tabs */}
        <div className="flex flex-wrap gap-2">
          {(data?.collections ?? []).map((col) => {
            const active = col.edition === activeCollection.edition;
            return (
              <button
                key={col.edition}
                type="button"
                onClick={() => {
                  setSelectedEdition(col.edition);
                  if (!col.owned) inspectPiece("achievement_badge", "set", col);
                }}
                className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "#103C2F"
                    : isIvory
                      ? "#FCF8EF"
                      : "#0E2820",
                  color: active ? "#F7F0E2" : "var(--text-secondary)",
                  border: active
                    ? "1px solid rgba(217, 182, 116, 0.28)"
                    : "1px solid rgba(217, 182, 116, 0.08)",
                }}
              >
                <img
                  src={`/cosmetics/svg/p-${col.edition}-achievement_badge-compact.svg?v=baroque2`}
                  alt=""
                  width={20}
                  height={20}
                />
                <span>{col.edition === "winter-wish" ? "Winter" : col.season === "new_year" ? "New Year" : "Christmas"} · {col.name}</span>
                {col.owned && <Check className="h-3.5 w-3.5 text-[#D9B674]" />}
              </button>
            );
          })}
        </div>

        {/* Live Profile Cover + 8-Piece Vector Sheet */}
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl p-5 sm:p-6 items-center"
          style={{
            backgroundColor: isIvory ? "#FCF8EF" : "#0E2820",
            border: isIvory
              ? "1px solid rgba(16, 60, 47, 0.09)"
              : "1px solid rgba(217, 182, 116, 0.08)",
          }}
        >
          <div className="lg:col-span-5 flex justify-center">
            <ProfileCover
              mode={isIvory ? "light" : "dark"}
              key={activeCollection.edition}
              outfit={collectionOutfit(activeCollection.name)}
              displayName={data?.viewerDisplayName || "MommyScans"}
              username={data?.viewerDisplayName ? data.viewerDisplayName.toLowerCase().replace(/\s+/g, "") : "archive"}
            />
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#D9B674]">
                  {activeCollection.edition === "winter-wish" ? "Winter 2026" : activeCollection.season === "new_year" ? "New Year 2027" : "Christmas 2026"} · {activeCollection.pieceCount} Matching Pieces
                </span>
                <h3 className="type-subheading font-display font-bold text-foreground mt-0.5">
                  {activeCollection.name}
                </h3>
              </div>

              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: activeCollection.owned
                    ? "rgba(31, 110, 86, 0.25)"
                    : "rgba(217, 182, 116, 0.12)",
                  color: activeCollection.owned ? "#6EE7B7" : "#D9B674",
                }}
              >
                {activeCollection.owned ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    {"Owned"}
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" />
                    {activeCollection.questActive ? "Earnable in Event" : "Collector Preview"}
                  </>
                )}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {activeCollection.tagline}
            </p>

            {activeCollection.rules && (
              <p className="text-xs font-mono text-[var(--muted-foreground)]">
                Milestone requirement: {activeCollection.rules.eventChapters ?? 0} verified event chapters across{" "}
                {activeCollection.rules.eventDays ?? 0} active event days
                {!activeCollection.questActive && !activeCollection.owned
                  ? " · Scheduled for owner activation"
                  : ""}
              </p>
            )}

            {/* Vector piece strip */}
            <div className="grid grid-cols-4 gap-2.5 pt-1">
              {SLOTS_PREVIEW.map((sp) => (
                <button type="button" onClick={() => inspectPiece(sp.slot,sp.label)}
                  key={sp.slot}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl p-2.5 text-center"
                  style={{
                    backgroundColor: isIvory ? "#F2E9D8" : "#0B201A",
                    border: "1px solid rgba(217, 182, 116, 0.08)",
                  }}
                >
                  {sp.slot === "avatar_decoration" ? <Portrait staticOnly size={32} decorationId={"p-"+activeCollection.edition+"-avatar_decoration"} displayName={activeCollection.name}/> : <img
                    src={`/cosmetics/svg/p-${activeCollection.edition}-${sp.slot === "profile_frame" ? "profile_frame-crest" : sp.slot}.svg?v=baroque2`}
                    alt={`${activeCollection.name} ${sp.label}`}
                    width={42}
                    height={42}
                    loading="lazy"
                    className="h-10 w-10 object-contain"
                  />}
                  <span className="text-xs text-[var(--muted-foreground)]">{sp.label}</span>
                </button>
              ))}
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Link
                href={user ? "/profile?edition="+activeCollection.edition : "/auth"}
                data-christmas-cta="true"
                className="christmas-special-btn inline-flex items-center gap-2 rounded-lg bg-[#103C2F] px-4 py-2 text-xs font-semibold text-[#F7F0E2] hover:bg-[#164A3B]"
              >
                {activeCollection.owned ? "Equip in Badges & Decorations" : "Preview on Your Profile"}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 4. Shareable Winter Reading Card + Seasonal Leaderboard ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Shareable Milestone Card */}
        <section
          className="lg:col-span-5 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5"
          style={{
            backgroundColor: isIvory ? "#FCF8EF" : "#0E2820",
            border: isIvory
              ? "1px solid rgba(16, 60, 47, 0.09)"
              : "1px solid rgba(217, 182, 116, 0.08)",
          }}
        >
          <div className="space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#D9B674]">
              Shareable Keep-Card
            </span>
            <h2 className="type-section text-foreground">
              Winter Reading Milestone Card
            </h2>
            <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
              Export an illustrated PNG reading card stamped with your verified winter chapters, active days, and lit tree ornaments.
            </p>

            {/* Visual preview of the card */}
            <div
              className="rounded-xl p-4 space-y-3"
              style={{
                background: "linear-gradient(135deg, #0B201A 0%, #103C2F 100%)",
                border: "1px solid rgba(217, 182, 116, 0.16)",
              }}
            >
              <div className="text-[10px] font-mono tracking-wider text-[#D9B674]">
                WINTER SOLSTICE ARCHIVE · MommyScans
              </div>
              <div className="type-subheading font-display font-bold text-[#F7F0E2]">
                {data?.viewerDisplayName || "Archive Reader"}’s Winter Record
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-black/25 p-2.5">
                  <div className="font-mono text-base font-bold text-[#D9B674]">
                    {data?.progress?.winterChapters ?? 0}
                  </div>
                  <div className="text-[11px] text-[#D4DFDA]">Winter Chapters</div>
                </div>
                <div className="rounded-lg bg-black/25 p-2.5">
                  <div className="font-mono text-base font-bold text-[#D9B674]">
                    {claimedSlugs.size} / 6
                  </div>
                  <div className="text-[11px] text-[#D4DFDA]">Ornaments Lit</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-christmas-cta="true"
              onClick={(e) => handleDownloadMilestoneCard(e.currentTarget)}
              className="christmas-special-btn inline-flex items-center gap-1.5 rounded-lg bg-[#A52639] px-3.5 py-2 text-xs font-semibold text-[#F7F0E2] hover:bg-[#B82B40] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download PNG Card
            </button>
            <button
              type="button"
              data-no-snow=""
              onClick={(e) => void handleCopyMilestoneSummary(e.currentTarget)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              style={{ border: "1px solid var(--border)" }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Summary
            </button>
          </div>
        </section>

        {/* Verified Seasonal Leaderboard */}
        <section
          className="lg:col-span-7 rounded-2xl p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: isIvory ? "#FCF8EF" : "#0E2820",
            border: isIvory
              ? "1px solid rgba(16, 60, 47, 0.09)"
              : "1px solid rgba(217, 182, 116, 0.08)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="type-section text-foreground flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#D9B674]" />
                <span>Seasonal Winter Leaderboard</span>
              </h2>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                Public readers ranked by verified winter chapter completions &amp; lit event ornaments.
              </p>
            </div>
            <Link
              href="/leaderboard"
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0"
            >
              All-Time Boards →
            </Link>
          </div>

          {(data?.leaderboard ?? []).length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <LostReindeerIllustration className="w-44 h-32 mx-auto" />
              <p className="text-sm font-semibold text-foreground">
                The winter ledger is freshly opened
              </p>
              <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                Complete a chapter with a public profile to claim the first rank on the Winter Solstice board.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--divider)]">
              {(data?.leaderboard ?? []).map((row) => (
                <div
                  key={row.userId}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-xs font-mono font-bold tabular-nums text-[#D9B674] shrink-0">
                      #{row.place}
                    </span>
                    <MemberPortrait
                      id={row.userId}
                      size={36}
                      avatarUrl={row.avatarUrl}
                      displayName={row.displayName}
                    />
                    <div className="min-w-0">
                      {row.username ? (
                        <Link
                          href={`/user/${encodeURIComponent(row.username)}`}
                          className="block truncate text-sm font-semibold hover:underline"
                        >
                          <MemberName id={row.userId} name={row.displayName} />
                        </Link>
                      ) : (
                        <div className="truncate text-sm font-semibold">
                          <MemberName id={row.userId} name={row.displayName} />
                        </div>
                      )}
                      <div className="text-[11px] text-[var(--muted-foreground)] font-mono">
                        {row.ornamentsLit}/6 ornaments lit
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-bold tabular-nums text-foreground">
                      {row.winterChapters}
                    </div>
                    <div className="text-[10px] text-[var(--muted-foreground)]">
                      winter chs
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
