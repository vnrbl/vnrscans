import test from "node:test";
import assert from "node:assert/strict";
import {
  ACHIEVEMENT_CATALOG,
  MIN_USERS_FOR_MEASURED_RARITY,
  countUniqueCompletedChapters,
  evaluateAchievementsForStats,
  type VerifiedProgressionStats,
} from "../../src/lib/achievements/catalog";

const baseStats: VerifiedProgressionStats = {
  uniqueChapters: 0,
  uniqueSeries: 0,
  distinctGenres: 0,
  completedSeries: 0,
  distinctActiveDays: 0,
  accountAgeDays: 0,
  uniqueRatingsGiven: 0,
  momentsWithLikes: 0,
  legacyStreakDays: 0,
  dataAvailable: true,
  snapshotAt: "2026-12-23T12:00:00.000Z",
};

test("countUniqueCompletedChapters deduplicates retries, scan sources, and partial reads", () => {
  const res = countUniqueCompletedChapters([
    { seriesId: "s1", chapterNumber: 1, progress: 100 },
    { seriesId: "s1", chapterNumber: "1.0", progress: 100 }, // duplicate source / retry
    { seriesId: "s1", chapterNumber: 2, progress: 45 }, // incomplete
    { seriesId: "s1", chapterNumber: 3, progress: 95 },
    { seriesId: "s2", chapterNumber: 1, progress: 100 },
  ]);
  assert.equal(res.uniqueChapters, 3);
  assert.equal(res.uniqueSeries, 2);
});

test("Legacy v1 unlocks preserve original dates and cannot be newly unlocked", () => {
  const legacyDate = "2025-05-01T00:00:00.000Z";
  const existing = new Map<string, string>([["legacy-bookworm", legacyDate]]);
  const evaluated = evaluateAchievementsForStats(
    { ...baseStats, uniqueChapters: 200, uniqueSeries: 10, legacyStreakDays: 30 },
    existing,
    ACHIEVEMENT_CATALOG
  );

  const bookworm = evaluated.find((a) => a.definition.slug === "legacy-bookworm")!;
  assert.equal(bookworm.unlocked, true);
  assert.equal(bookworm.unlockedAt, legacyDate);
  assert.equal(bookworm.newlyUnlocked, false);

  const weekWarrior = evaluated.find((a) => a.definition.slug === "legacy-week-warrior")!;
  assert.equal(weekWarrior.unlocked, false, "Superseded legacy achievement must not unlock anew");
  assert.equal(weekWarrior.newlyUnlocked, false);
});

test("Future-catalog milestones never unlock falsely on empty or small stats", () => {
  const evaluated = evaluateAchievementsForStats(
    { ...baseStats, uniqueChapters: 400, uniqueSeries: 20, completedSeries: 4 },
    new Map(),
    ACHIEVEMENT_CATALOG
  );
  const mythic = evaluated.find((a) => a.definition.slug === "living-archive")!;
  assert.equal(mythic.definition.catalogStatus, "future_catalog");
  assert.equal(mythic.unlocked, false);
  assert.equal(mythic.progressPct < 100, true);
});

test("Measured rarity is suppressed when totalUsers < MIN_USERS_FOR_MEASURED_RARITY", () => {
  const small = evaluateAchievementsForStats(baseStats, new Map(), ACHIEVEMENT_CATALOG, {
    totalUsers: MIN_USERS_FOR_MEASURED_RARITY - 1,
    unlockCounts: new Map([["first-chapter", 1]]),
  });
  assert.equal(small[0].measuredRarityPct, null);

  const sufficient = evaluateAchievementsForStats(baseStats, new Map(), ACHIEVEMENT_CATALOG, {
    totalUsers: 100,
    unlockCounts: new Map([["first-chapter", 12]]),
  });
  assert.equal(sufficient.find((a) => a.definition.slug === "first-chapter")!.measuredRarityPct, 12);
});

test("Repeated evaluation is strictly idempotent", () => {
  const stats = { ...baseStats, uniqueChapters: 120, uniqueSeries: 6, distinctGenres: 5 };
  const first = evaluateAchievementsForStats(stats, new Map(), ACHIEVEMENT_CATALOG);
  const unlockedMap = new Map(
    first.filter((a) => a.unlocked && a.unlockedAt).map((a) => [a.definition.slug, a.unlockedAt!])
  );
  assert.ok(unlockedMap.has("first-chapter"));
  assert.ok(unlockedMap.has("archive-initiate"));
  assert.ok(unlockedMap.has("bibliophile"));
  assert.ok(unlockedMap.has("genre-wanderer"));

  const second = evaluateAchievementsForStats(stats, unlockedMap, ACHIEVEMENT_CATALOG);
  assert.equal(second.filter((a) => a.newlyUnlocked).length, 0);
});
