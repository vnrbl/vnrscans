export type BadgeCategory =
  | "REPUTATION"
  | "ACTIVITY"
  | "READING"
  | "SPECIAL"
  | "ROLE"
  | "SUBSCRIPTION";

export type BadgeIconKey =
  | "shield"
  | "crown"
  | "sparkles"
  | "moon"
  | "book"
  | "flame"
  | "message"
  | "star"
  | "layers"
  | "bug"
  | "zap"
  | "trophy"
  | "check"
  | "heart";

export interface BadgeTierInfo {
  tier: number;
  label: string;
  requirement: string;
  rarityPct: string;
  achieved: boolean;
}

export interface BadgeItem {
  id: string;
  title: string;
  category: BadgeCategory;
  iconKey: BadgeIconKey;
  color: string;
  tier: number;
  maxTier: number;
  rarityPct: string;
  rarityNum: number;
  unlockedAt: string;
  description: string;
  tiers: BadgeTierInfo[];
}

export const BADGE_CATEGORY_LABELS: Record<BadgeCategory, string> = {
  REPUTATION: "Reputation",
  ACTIVITY: "Activity",
  READING: "Reading",
  SPECIAL: "Special",
  ROLE: "Role",
  SUBSCRIPTION: "Subscription",
};

export const BADGE_CATEGORIES: BadgeCategory[] = [
  "REPUTATION",
  "ACTIVITY",
  "READING",
  "SPECIAL",
  "ROLE",
  "SUBSCRIPTION",
];

export const MAX_EQUIPPED_BADGES = 6;
export const BADGES_STORAGE_KEY = "mommyscans_equipped_badges_v1";
export const BADGES_SYNC_EVENT = "mommyscans-badges-sync";

export const BADGE_CATALOG: BadgeItem[] = [
  {
    id: "group-lead",
    title: "Group Lead",
    category: "ROLE",
    iconKey: "crown",
    color: "#a855f7",
    tier: 3,
    maxTier: 3,
    rarityPct: "Top 0.01%",
    rarityNum: 0.01,
    unlockedAt: "2025-01-14",
    description: "Leads scanlation releases, staff permissions, and editorial standards across MommyScans.",
    tiers: [
      { tier: 1, label: "Staff", requirement: "Join the scanlation team", rarityPct: "Top 0.4%", achieved: true },
      { tier: 2, label: "Coordinator", requirement: "Manage 25+ chapter releases", rarityPct: "Top 0.08%", achieved: true },
      { tier: 3, label: "Group Lead", requirement: "Oversee platform operations", rarityPct: "Top 0.01%", achieved: true },
    ],
  },
  {
    id: "verified-reader",
    title: "Verified Reader",
    category: "REPUTATION",
    iconKey: "check",
    color: "#38bdf8",
    tier: 3,
    maxTier: 3,
    rarityPct: "Top 12%",
    rarityNum: 12,
    unlockedAt: "2025-02-01",
    description: "Confirmed reader account with trusted community standing and clean moderation history.",
    tiers: [
      { tier: 1, label: "Member", requirement: "Confirm your email address", rarityPct: "Top 62%", achieved: true },
      { tier: 2, label: "Trusted", requirement: "30 days active with zero flags", rarityPct: "Top 28%", achieved: true },
      { tier: 3, label: "Verified", requirement: "Full standing verification", rarityPct: "Top 12%", achieved: true },
    ],
  },
  {
    id: "early-adopter",
    title: "Early Adopter",
    category: "SPECIAL",
    iconKey: "sparkles",
    color: "#ec4899",
    tier: 3,
    maxTier: 3,
    rarityPct: "Top 0.5%",
    rarityNum: 0.5,
    unlockedAt: "2025-01-18",
    description: "Joined MommyScans during Season 1 launch and helped shape the reading experience.",
    tiers: [
      { tier: 1, label: "Pioneer", requirement: "Visit during Season 1", rarityPct: "Top 8%", achieved: true },
      { tier: 2, label: "Founder", requirement: "Create an account in Month 1", rarityPct: "Top 2%", achieved: true },
      { tier: 3, label: "Day-One", requirement: "Active during opening week", rarityPct: "Top 0.5%", achieved: true },
    ],
  },
  {
    id: "manhwa-devotee",
    title: "Manhwa Devotee",
    category: "READING",
    iconKey: "book",
    color: "#6366f1",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 4%",
    rarityNum: 4,
    unlockedAt: "2025-04-09",
    description: "Dedicated vertical-scroll reader who dives deep into long-strip Korean manhwa catalogs.",
    tiers: [
      { tier: 1, label: "Scroll Starter", requirement: "Read 15 manhwa chapters", rarityPct: "Top 34%", achieved: true },
      { tier: 2, label: "Manhwa Devotee", requirement: "Read 50 manhwa chapters", rarityPct: "Top 4%", achieved: true },
      { tier: 3, label: "Scroll Sovereign", requirement: "Read 250 manhwa chapters", rarityPct: "Top 0.4%", achieved: false },
    ],
  },
  {
    id: "binge-streak",
    title: "Binge Streak",
    category: "ACTIVITY",
    iconKey: "flame",
    color: "#f59e0b",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 3.2%",
    rarityNum: 3.2,
    unlockedAt: "2025-06-22",
    description: "Maintained consecutive daily reading sessions without breaking momentum.",
    tiers: [
      { tier: 1, label: "Warmup", requirement: "3-day reading streak", rarityPct: "Top 42%", achieved: true },
      { tier: 2, label: "Binge Master", requirement: "7-day reading streak", rarityPct: "Top 3.2%", achieved: true },
      { tier: 3, label: "Unstoppable", requirement: "30-day reading streak", rarityPct: "Top 0.25%", achieved: false },
    ],
  },
  {
    id: "night-owl",
    title: "Night Owl",
    category: "ACTIVITY",
    iconKey: "moon",
    color: "#8b5cf6",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 6.5%",
    rarityNum: 6.5,
    unlockedAt: "2025-05-11",
    description: "Frequently reads late into the night using OLED dimming and warm eye-comfort filters.",
    tiers: [
      { tier: 1, label: "Late Reader", requirement: "Read 5 chapters past midnight", rarityPct: "Top 29%", achieved: true },
      { tier: 2, label: "Night Owl", requirement: "Read 25 chapters past midnight", rarityPct: "Top 6.5%", achieved: true },
      { tier: 3, label: "Midnight Phantom", requirement: "Read 100 chapters past midnight", rarityPct: "Top 0.9%", achieved: false },
    ],
  },
  {
    id: "hundred-club",
    title: "100 Chapters Club",
    category: "READING",
    iconKey: "trophy",
    color: "#eab308",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 2.1%",
    rarityNum: 2.1,
    unlockedAt: "2025-08-03",
    description: "Crossed triple-digit chapters read across manga, manhwa, manhua, and light novels.",
    tiers: [
      { tier: 1, label: "50 Chapters", requirement: "Complete 50 chapters", rarityPct: "Top 19%", achieved: true },
      { tier: 2, label: "100 Chapters", requirement: "Complete 100 chapters", rarityPct: "Top 2.1%", achieved: true },
      { tier: 3, label: "500 Chapters", requirement: "Complete 500 chapters", rarityPct: "Top 0.18%", achieved: false },
    ],
  },
  {
    id: "helpful-reviewer",
    title: "Helpful Reviewer",
    category: "REPUTATION",
    iconKey: "star",
    color: "#14b8a6",
    tier: 1,
    maxTier: 3,
    rarityPct: "Top 8.4%",
    rarityNum: 8.4,
    unlockedAt: "2025-07-15",
    description: "Contributes thoughtful, spoiler-tagged reviews that help readers discover peak series.",
    tiers: [
      { tier: 1, label: "Critic", requirement: "Post 3 series reviews", rarityPct: "Top 8.4%", achieved: true },
      { tier: 2, label: "Trusted Voice", requirement: "Receive 25 helpful votes", rarityPct: "Top 1.9%", achieved: false },
      { tier: 3, label: "Top Curator", requirement: "Receive 100 helpful votes", rarityPct: "Top 0.3%", achieved: false },
    ],
  },
  {
    id: "first-comment",
    title: "First Comment",
    category: "REPUTATION",
    iconKey: "message",
    color: "#06b6d4",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 18%",
    rarityNum: 18,
    unlockedAt: "2025-02-19",
    description: "Active voice in chapter discussions with respectful reactions and spoiler discipline.",
    tiers: [
      { tier: 1, label: "Icebreaker", requirement: "Post your first comment", rarityPct: "Top 48%", achieved: true },
      { tier: 2, label: "Regular", requirement: "Post 20 chapter comments", rarityPct: "Top 18%", achieved: true },
      { tier: 3, label: "Conversationalist", requirement: "Post 100 chapter comments", rarityPct: "Top 2.6%", achieved: false },
    ],
  },
  {
    id: "list-curator",
    title: "List Curator",
    category: "ACTIVITY",
    iconKey: "layers",
    color: "#f97316",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 5.5%",
    rarityNum: 5.5,
    unlockedAt: "2025-09-02",
    description: "Builds shareable reading collections with diagonal-collage covers for the community.",
    tiers: [
      { tier: 1, label: "Collector", requirement: "Create 1 custom list", rarityPct: "Top 24%", achieved: true },
      { tier: 2, label: "Curator", requirement: "Create 2+ lists with 10+ views", rarityPct: "Top 5.5%", achieved: true },
      { tier: 3, label: "Archivist", requirement: "500+ total list likes", rarityPct: "Top 0.6%", achieved: false },
    ],
  },
  {
    id: "patron-crown",
    title: "Patron Crown",
    category: "SUBSCRIPTION",
    iconKey: "heart",
    color: "#e11d48",
    tier: 1,
    maxTier: 3,
    rarityPct: "Top 1.2%",
    rarityNum: 1.2,
    unlockedAt: "2025-10-08",
    description: "Directly supports server bandwidth, high-resolution scans, and translator coffee funds.",
    tiers: [
      { tier: 1, label: "Supporter", requirement: "1 month patron support", rarityPct: "Top 1.2%", achieved: true },
      { tier: 2, label: "Benefactor", requirement: "6 months patron support", rarityPct: "Top 0.2%", achieved: false },
      { tier: 3, label: "Royal Patron", requirement: "12+ months patron support", rarityPct: "Top 0.05%", achieved: false },
    ],
  },
  {
    id: "bug-hunter",
    title: "Bug Hunter",
    category: "SPECIAL",
    iconKey: "bug",
    color: "#22c55e",
    tier: 1,
    maxTier: 3,
    rarityPct: "Top 0.9%",
    rarityNum: 0.9,
    unlockedAt: "2025-04-28",
    description: "Reported a verified rendering, translation, or chapter-order issue to the staff team.",
    tiers: [
      { tier: 1, label: "Spotter", requirement: "1 verified issue report", rarityPct: "Top 0.9%", achieved: true },
      { tier: 2, label: "Inspector", requirement: "5 verified issue reports", rarityPct: "Top 0.14%", achieved: false },
      { tier: 3, label: "Sentinel", requirement: "15 verified issue reports", rarityPct: "Top 0.03%", achieved: false },
    ],
  },
  {
    id: "speed-reader",
    title: "Speed Reader",
    category: "READING",
    iconKey: "zap",
    color: "#facc15",
    tier: 2,
    maxTier: 3,
    rarityPct: "Top 7.8%",
    rarityNum: 7.8,
    unlockedAt: "2025-11-04",
    description: "Uses keyboard shortcuts, auto-scroll, and instant page preloading like a pro.",
    tiers: [
      { tier: 1, label: "Swift", requirement: "Read 5 chapters in one sitting", rarityPct: "Top 27%", achieved: true },
      { tier: 2, label: "Lightning", requirement: "Read 15 chapters in one day", rarityPct: "Top 7.8%", achieved: true },
      { tier: 3, label: "Hyperdrive", requirement: "Read 40 chapters in one day", rarityPct: "Top 0.7%", achieved: false },
    ],
  },
  {
    id: "completionist",
    title: "Completionist",
    category: "READING",
    iconKey: "shield",
    color: "#c084fc",
    tier: 1,
    maxTier: 3,
    rarityPct: "Top 9.1%",
    rarityNum: 9.1,
    unlockedAt: "2025-12-01",
    description: "Reads every available chapter of a series from chapter 1 through the latest drop.",
    tiers: [
      { tier: 1, label: "Finisher", requirement: "Finish 1 full series", rarityPct: "Top 9.1%", achieved: true },
      { tier: 2, label: "Lorekeeper", requirement: "Finish 5 full series", rarityPct: "Top 2.3%", achieved: false },
      { tier: 3, label: "Grand Master", requirement: "Finish 15 full series", rarityPct: "Top 0.35%", achieved: false },
    ],
  },
];

export const DEFAULT_EQUIPPED_BADGE_IDS: string[] = [
  "verified-reader",
  "early-adopter",
  "manhwa-devotee",
  "binge-streak",
  "group-lead",
];

export function loadEquippedBadgeIds(): string[] {
  if (typeof window === "undefined") return DEFAULT_EQUIPPED_BADGE_IDS;
  try {
    const raw = window.localStorage.getItem(BADGES_STORAGE_KEY);
    if (!raw) return DEFAULT_EQUIPPED_BADGE_IDS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_EQUIPPED_BADGE_IDS;
    const validIds = parsed.filter(
      (id): id is string =>
        typeof id === "string" && BADGE_CATALOG.some((b) => b.id === id)
    );
    return validIds.length > 0
      ? validIds.slice(0, MAX_EQUIPPED_BADGES)
      : DEFAULT_EQUIPPED_BADGE_IDS;
  } catch {
    return DEFAULT_EQUIPPED_BADGE_IDS;
  }
}

export function saveEquippedBadgeIds(ids: string[]): string[] {
  const unique = Array.from(new Set(ids)).filter((id) =>
    BADGE_CATALOG.some((b) => b.id === id)
  );
  const capped = unique.slice(0, MAX_EQUIPPED_BADGES);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(capped));
      window.dispatchEvent(
        new CustomEvent(BADGES_SYNC_EVENT, { detail: { equippedIds: capped } })
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return capped;
}

export function toggleEquippedBadge(id: string): {
  ids: string[];
  equipped: boolean;
  limitReached: boolean;
} {
  const current = loadEquippedBadgeIds();
  if (current.includes(id)) {
    const next = saveEquippedBadgeIds(current.filter((x) => x !== id));
    return { ids: next, equipped: false, limitReached: false };
  }
  if (current.length >= MAX_EQUIPPED_BADGES) {
    return { ids: current, equipped: false, limitReached: true };
  }
  const next = saveEquippedBadgeIds([...current, id]);
  return { ids: next, equipped: true, limitReached: false };
}

export function getEquippedBadges(ids?: string[]): BadgeItem[] {
  const target = ids ?? loadEquippedBadgeIds();
  const list = target
    .map((id) => BADGE_CATALOG.find((b) => b.id === id))
    .filter((b): b is BadgeItem => Boolean(b));
  return list.slice(0, MAX_EQUIPPED_BADGES);
}

export async function persistEquippedBadgeIds(
  userId: string | undefined,
  ids: string[]
): Promise<void> {
  if (!userId || userId.startsWith("demo")) return;
  try {
    const { isSupabaseConfigured, supabase } = await import("@/integrations/supabase/client");
    if (!isSupabaseConfigured()) return;
    const { error } = await supabase
      .from("profiles")
      .update({ equipped_badge_ids: ids.slice(0, MAX_EQUIPPED_BADGES) })
      .eq("user_id", userId);
    if (error) console.warn("[badges-store] profile sync skipped:", error.message);
  } catch {}
}
