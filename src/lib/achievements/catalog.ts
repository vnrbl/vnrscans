/**
 * Canonical MommyScans Rebalanced Achievement Catalog (Rule Version 2)
 *
 * Calibrated strictly against the verified live catalog as of 2026-12-23:
 *  - 20 series total (4 completed)
 *  - 400 published chapters
 *  - 29 genres
 *
 * Long-term milestones that exceed the current catalog are EXPLICITLY marked
 * `catalogStatus: "future_catalog"` so players never see fake or misleading
 * progress. Existing v1 rows (`Bookworm`, `Marathon Reader`, `Week Warrior`)
 * are preserved as `isLegacy: true, ruleVersion: 1` so earned dates are never
 * revoked.
 */

import type { CosmeticRarity } from "@/lib/cosmetics/catalog";

export type AchievementCategory =
  | "reading"
  | "exploration"
  | "completion"
  | "longevity"
  | "community"
  | "legacy";

export type AchievementCatalogStatus = "active_catalog" | "future_catalog" | "legacy";

export interface AchievementRule {
  uniqueChapters?: number;
  uniqueSeries?: number;
  distinctGenres?: number;
  completedSeries?: number;
  distinctActiveDays?: number;
  accountAgeDays?: number;
  uniqueRatingsGiven?: number;
  momentsWithLikes?: number;
  legacyStreakDays?: number;
}

export interface AchievementDefinition {
  slug: string;
  name: string;
  description: string;
  category: AchievementCategory;
  rarity: CosmeticRarity;
  ruleVersion: number;
  isLegacy: boolean;
  catalogStatus: AchievementCatalogStatus;
  xpReward: number;
  rules: AchievementRule;
  rewardCosmeticIds: string[];
  calibrationNote: string;
}

export const REAL_CATALOG_BASELINE = {
  seriesTotal: 20,
  seriesCompleted: 4,
  chaptersPublished: 400,
  genresTotal: 29,
  snapshotDate: "2026-12-23",
} as const;

export const MIN_USERS_FOR_MEASURED_RARITY = 25;

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  // ── READING PROGRESSION (ACTIVE CATALOG) ───────────────────────────────────
  {
    slug: "first-chapter",
    name: "First Chapter",
    description: "Complete 1 unique published chapter.",
    category: "reading",
    rarity: "common",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 25,
    rules: { uniqueChapters: 1 },
    rewardCosmeticIds: ["deco-inkbound", "nameplate-inkbound", "tag-inkbound"],
    calibrationNote: "Immediate onboarding milestone; unlocks the starter Inkbound set.",
  },
  {
    slug: "archive-initiate",
    name: "Archive Initiate",
    description: "Complete 15 unique published chapters across at least 2 series.",
    category: "reading",
    rarity: "common",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 60,
    rules: { uniqueChapters: 15, uniqueSeries: 2 },
    rewardCosmeticIds: ["frame-inkbound", "title-inkbound"],
    calibrationNote: "3.75% of the current 400-chapter catalog; encourages trying 2+ series.",
  },
  {
    slug: "bibliophile",
    name: "Bibliophile",
    description: "Complete 100 unique published chapters across at least 5 series.",
    category: "reading",
    rarity: "uncommon",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 200,
    rules: { uniqueChapters: 100, uniqueSeries: 5 },
    rewardCosmeticIds: [
      "deco-jade-archive",
      "nameplate-jade-archive",
      "namestyle-jade-serif",
      "title-jade-archive",
    ],
    calibrationNote: "25% of current catalog across 5 series; prevents single-series farming.",
  },
  {
    slug: "chronicle-keeper",
    name: "Chronicle Keeper",
    description: "Complete 300 unique published chapters across at least 10 series.",
    category: "reading",
    rarity: "rare",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 500,
    rules: { uniqueChapters: 300, uniqueSeries: 10 },
    rewardCosmeticIds: [
      "deco-crimson-chronicle",
      "nameplate-crimson-chronicle",
      "tag-crimson-chronicle",
    ],
    calibrationNote: "75% of current 400-chapter catalog; genuinely challenging Rare milestone.",
  },

  // ── GENRE EXPLORATION (ACTIVE CATALOG: 29 genres) ──────────────────────────
  {
    slug: "genre-wanderer",
    name: "Genre Wanderer",
    description: "Complete chapters from at least 5 distinct catalog genres.",
    category: "exploration",
    rarity: "uncommon",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 120,
    rules: { distinctGenres: 5 },
    rewardCosmeticIds: ["frame-jade-archive"],
    calibrationNote: "17% of the 29 real genres.",
  },
  {
    slug: "genre-scholar",
    name: "Genre Scholar",
    description: "Complete chapters from at least 12 distinct catalog genres.",
    category: "exploration",
    rarity: "rare",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 300,
    rules: { distinctGenres: 12 },
    rewardCosmeticIds: ["frame-moonlit-librarian"],
    calibrationNote: "41% of the 29 real genres.",
  },
  {
    slug: "myriad-curator",
    name: "Myriad Curator",
    description: "Complete chapters from at least 20 distinct catalog genres.",
    category: "exploration",
    rarity: "epic",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 650,
    rules: { distinctGenres: 20 },
    rewardCosmeticIds: ["frame-astral-codex"],
    calibrationNote: "69% of the 29 real genres; rewards genuine breadth across manhwa/manga/manhua.",
  },

  // ── SERIES COMPLETION (ACTIVE CATALOG: 4 completed series) ─────────────────
  {
    slug: "first-finale",
    name: "First Finale",
    description: "Finish every published chapter of 1 completed series.",
    category: "completion",
    rarity: "uncommon",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 180,
    rules: { completedSeries: 1 },
    rewardCosmeticIds: [],
    calibrationNote: "Counts only series whose real DB status is 'completed' (ongoing excluded).",
  },
  {
    slug: "folio-finisher",
    name: "Folio Finisher",
    description: "Finish every published chapter of 3 completed series.",
    category: "completion",
    rarity: "rare",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 420,
    rules: { completedSeries: 3 },
    rewardCosmeticIds: ["frame-crimson-chronicle"],
    calibrationNote: "75% of the 4 currently completed series.",
  },

  // ── LONGEVITY & DISTINCT ACTIVE DAYS (NO UNINTERRUPTED STREAK PUNISHMENT) ──
  {
    slug: "steadfast-reader",
    name: "Steadfast Reader",
    description: "Complete verified reading activity on 14 distinct days (no streak required).",
    category: "longevity",
    rarity: "uncommon",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 160,
    rules: { distinctActiveDays: 14 },
    rewardCosmeticIds: ["title-moonlit-librarian"],
    calibrationNote: "Replaces unhealthy consecutive streak pressure with sustainable distinct active days.",
  },
  {
    slug: "seasoned-patron",
    name: "Seasoned Patron",
    description: "Active on 45 distinct days with an account at least 60 days old.",
    category: "longevity",
    rarity: "rare",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 400,
    rules: { distinctActiveDays: 45, accountAgeDays: 60 },
    rewardCosmeticIds: ["deco-moonlit-librarian", "nameplate-moonlit-librarian"],
    calibrationNote: "Verified via server timestamps; cannot be rushed in a single week.",
  },
  {
    slug: "veteran-archivist",
    name: "Veteran Archivist",
    description: "Active on 120 distinct days with an account at least 180 days old.",
    category: "longevity",
    rarity: "epic",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 900,
    rules: { distinctActiveDays: 120, accountAgeDays: 180 },
    rewardCosmeticIds: ["deco-astral-codex", "nameplate-astral-codex", "effect-astral-glint"],
    calibrationNote: "True half-year engagement achievement.",
  },
  {
    slug: "ancient-keeper",
    name: "Ancient Keeper",
    description: "Active on 270 distinct days with an account at least 365 days old.",
    category: "longevity",
    rarity: "legendary",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 1800,
    rules: { distinctActiveDays: 270, accountAgeDays: 365 },
    rewardCosmeticIds: [
      "deco-eternal-archive",
      "frame-eternal-archive",
      "title-eternal-archive",
    ],
    calibrationNote: "Full-year Legendary milestone attainable honestly with sustainable reading.",
  },

  // ── VERIFIED COMMUNITY CONTRIBUTIONS (NO SPAM VOLUME METRICS) ──────────────
  {
    slug: "thoughtful-critic",
    name: "Thoughtful Critic",
    description: "Submit verified ratings on 10 distinct series.",
    category: "community",
    rarity: "uncommon",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 140,
    rules: { uniqueRatingsGiven: 10 },
    rewardCosmeticIds: [],
    calibrationNote: "50% of current 20-series catalog; deduplicated per series.",
  },
  {
    slug: "moment-archivist",
    name: "Moment Archivist",
    description: "Publish 5 Moments that each receive at least 1 community like.",
    category: "community",
    rarity: "rare",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "active_catalog",
    xpReward: 260,
    rules: { momentsWithLikes: 5 },
    rewardCosmeticIds: [],
    calibrationNote: "Rewards appreciated moments, never raw comment spam volume.",
  },

  // ── FUTURE CATALOG MILESTONES (HONESTLY MARKED — NEVER FAKE-ATTAINABLE) ────
  {
    slug: "series-completionist",
    name: "Series Completionist",
    description: "Finish every published chapter of 10 completed series.",
    category: "completion",
    rarity: "epic",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "future_catalog",
    xpReward: 850,
    rules: { completedSeries: 10 },
    rewardCosmeticIds: [],
    calibrationNote: "Scheduled for future catalog expansion (currently 4 completed series in DB).",
  },
  {
    slug: "grand-archivist",
    name: "Grand Archivist",
    description: "Complete 1,500 unique chapters across 25+ series and 60 distinct days.",
    category: "reading",
    rarity: "epic",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "future_catalog",
    xpReward: 1200,
    rules: { uniqueChapters: 1500, uniqueSeries: 25, distinctActiveDays: 60 },
    rewardCosmeticIds: [],
    calibrationNote: "Scheduled for future catalog expansion (currently 400 published chapters in DB).",
  },
  {
    slug: "eternal-reader",
    name: "The Eternal Reader",
    description: "Complete 5,000 unique chapters across 50+ series and 180 distinct days.",
    category: "reading",
    rarity: "legendary",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "future_catalog",
    xpReward: 2500,
    rules: { uniqueChapters: 5000, uniqueSeries: 50, distinctActiveDays: 180 },
    rewardCosmeticIds: [],
    calibrationNote: "Long-term Legendary goal scheduled for future catalog expansion.",
  },
  {
    slug: "living-archive",
    name: "The Living Archive",
    description: "Complete 10,000 unique chapters across 100+ series and 365 distinct days.",
    category: "reading",
    rarity: "mythic",
    ruleVersion: 2,
    isLegacy: false,
    catalogStatus: "future_catalog",
    xpReward: 5000,
    rules: { uniqueChapters: 10000, uniqueSeries: 100, distinctActiveDays: 365, accountAgeDays: 365 },
    rewardCosmeticIds: ["nameplate-eternal-archive"],
    calibrationNote: "Mythic multi-year capstone; explicitly locked until catalog reaches 10,000 chapters.",
  },

  // ── LEGACY V1 PRESERVED (UNTOUCHED IF PREVIOUSLY EARNED) ──────────────────
  {
    slug: "legacy-bookworm",
    name: "Bookworm (Legacy v1)",
    description: "Legacy milestone: read 10 chapters under v1 rules.",
    category: "legacy",
    rarity: "uncommon",
    ruleVersion: 1,
    isLegacy: true,
    catalogStatus: "legacy",
    xpReward: 50,
    rules: { uniqueChapters: 10 },
    rewardCosmeticIds: [],
    calibrationNote: "Preserved for historical earners; replaced by Archive Initiate (15 chs / 2 series).",
  },
  {
    slug: "legacy-marathon-reader",
    name: "Marathon Reader (Legacy v1)",
    description: "Legacy milestone: read 100 chapters under v1 rules.",
    category: "legacy",
    rarity: "rare",
    ruleVersion: 1,
    isLegacy: true,
    catalogStatus: "legacy",
    xpReward: 200,
    rules: { uniqueChapters: 100 },
    rewardCosmeticIds: [],
    calibrationNote: "Preserved for historical earners; replaced by Bibliophile (100 chs / 5 series).",
  },
  {
    slug: "legacy-week-warrior",
    name: "Week Warrior (Legacy v1)",
    description: "Legacy milestone: maintain a 7-day reading streak under v1 rules.",
    category: "legacy",
    rarity: "epic",
    ruleVersion: 1,
    isLegacy: true,
    catalogStatus: "legacy",
    xpReward: 100,
    rules: { legacyStreakDays: 7 },
    rewardCosmeticIds: [],
    calibrationNote: "Preserved for historical earners; replaced by Steadfast Reader (14 distinct active days).",
  },
];

export interface VerifiedProgressionStats {
  eligibleAwards?:number;
  achievementScore?:number;
  contributions?:number;
  events?: Record<string,{active:boolean;eventChapters:number;eventDays:number}>;
  capacity?:Record<string,number>;
  uniqueChapters: number;
  uniqueSeries: number;
  distinctGenres: number;
  completedSeries: number;
  distinctActiveDays: number;
  accountAgeDays: number;
  uniqueRatingsGiven: number;
  momentsWithLikes: number;
  legacyStreakDays: number;
  dataAvailable: boolean;
  snapshotAt: string;
}

export interface AchievementProgressCriterion {
  key: keyof AchievementRule;
  label: string;
  current: number;
  target: number;
  met: boolean;
}

export interface EvaluatedAchievement {
  definition: AchievementDefinition;
  unlocked: boolean;
  unlockedAt: string | null;
  progressPct: number;
  criteria: AchievementProgressCriterion[];
  newlyUnlocked: boolean;
  measuredRarityPct: number | null; // null unless totalUsers >= 25
}

const RULE_LABELS: Record<keyof AchievementRule, string> = {
  uniqueChapters: "Unique chapters",
  uniqueSeries: "Unique series",
  distinctGenres: "Distinct genres",
  completedSeries: "Completed series",
  distinctActiveDays: "Distinct active days",
  accountAgeDays: "Account age (days)",
  uniqueRatingsGiven: "Unique series rated",
  momentsWithLikes: "Liked moments",
  legacyStreakDays: "Legacy streak (days)",
};

/**
 * Pure, deterministic, idempotent achievement evaluator used by both server
 * reconciliation and automated regression tests.
 */
export function evaluateAchievementsForStats(
  stats: VerifiedProgressionStats,
  existingUnlocks: Map<string, string>, // slug -> unlocked_at ISO
  definitions: AchievementDefinition[] = ACHIEVEMENT_CATALOG,
  rarityStats?: { totalUsers: number; unlockCounts: Map<string, number> }
): EvaluatedAchievement[] {
  return definitions.map((def) => {
    const existingDate = existingUnlocks.get(def.slug) ?? null;
    const criteria: AchievementProgressCriterion[] = (
      Object.entries(def.rules) as Array<[keyof AchievementRule, number]>
    ).map(([key, target]) => {
      const current = Math.max(0, Number(stats[key] ?? 0));
      return {
        key,
        label: RULE_LABELS[key],
        current,
        target,
        met: current >= target,
      };
    });

    const pctParts = criteria.map((c) => Math.min(1, c.target > 0 ? c.current / c.target : 0));
    const progressPct =
      criteria.length > 0
        ? Math.round((pctParts.reduce((a, b) => a + b, 0) / criteria.length) * 100)
        : 0;

    // Legacy achievements cannot be newly unlocked; only historical unlocks remain.
    // Future-catalog achievements still report honest progress without silently unlocking on fake data.
    const allMet = criteria.length > 0 && criteria.every((c) => c.met);
    const eligibleToUnlock = !def.isLegacy && def.catalogStatus === "active_catalog" && stats.dataAvailable && allMet;

    const unlocked = existingUnlocks.has(def.slug) || eligibleToUnlock;
    const newlyUnlocked = !existingUnlocks.has(def.slug) && eligibleToUnlock;

    let measuredRarityPct: number | null = null;
    if (rarityStats?.unlockCounts.has(def.slug) && rarityStats.totalUsers >= MIN_USERS_FOR_MEASURED_RARITY) {
      const count = rarityStats.unlockCounts.get(def.slug) ?? 0;
      measuredRarityPct = Math.round((count / rarityStats.totalUsers) * 1000) / 10;
    }

    return {
      definition: def,
      unlocked,
      unlockedAt: existingDate || (newlyUnlocked ? stats.snapshotAt : null),
      progressPct: unlocked ? 100 : Math.min(99, progressPct),
      criteria,
      newlyUnlocked,
      measuredRarityPct,
    };
  });
}

/**
 * Deduplicates chapter completion rows by (seriesId, chapterNumber) so multiple
 * scan sources, page refreshes, and retries count as ONE completed chapter.
 */
export function countUniqueCompletedChapters(
  rows: Array<{ seriesId: string; chapterNumber: number | string; progress?: number | null }>
): { uniqueChapters: number; uniqueSeries: number } {
  const chapterKeys = new Set<string>();
  const seriesKeys = new Set<string>();
  for (const r of rows) {
    if (!r.seriesId) continue;
    if (typeof r.progress === "number" && r.progress < 90) continue;
    const num = String(Number(r.chapterNumber));
    chapterKeys.add(`${r.seriesId}::${num}`);
    seriesKeys.add(r.seriesId);
  }
  return {
    uniqueChapters: chapterKeys.size,
    uniqueSeries: seriesKeys.size,
  };
}
