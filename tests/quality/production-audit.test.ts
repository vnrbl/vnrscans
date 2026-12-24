import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeChapterManifest,
  auditCatalogManifestIntegrity,
  computeContentSha256,
  isSharedSampleImageUrl,
} from "../../src/lib/chapter-integrity";
import { getCleanChapterSlug } from "../../src/lib/chapter-utils";
import {
  isGenuineSeriesMatch,
  prepareSearchInput,
  rankSeriesResults,
} from "../../src/lib/search-utils";
import { getConfiguredSocialUrl } from "../../src/lib/site-settings-store";

test("Phase 1: SHA-256 content hash detects byte-identical images regardless of filename", async () => {
  const bytesA = new TextEncoder().encode("fake-webp-panel-payload-solo-leveling-199");
  const bytesB = new TextEncoder().encode("fake-webp-panel-payload-solo-leveling-199");
  const bytesC = new TextEncoder().encode("unique-webp-panel-payload-sakamoto-261");

  const hashA = await computeContentSha256(bytesA);
  const hashB = await computeContentSha256(bytesB);
  const hashC = await computeContentSha256(bytesC);

  assert.equal(hashA.length, 64);
  assert.equal(hashA, hashB, "Identical image bytes must yield identical SHA-256 hash");
  assert.notEqual(hashA, hashC, "Distinct image bytes must yield different SHA-256 hashes");

  // Cross-series audit catches byte-identical panels even when renamed across series folders
  const audit = auditCatalogManifestIntegrity({
    series: [
      { id: "s1", slug: "solo-leveling", title: "Solo Leveling", type: "manhwa", status: "completed" },
      { id: "s2", slug: "sakamoto-days", title: "Sakamoto Days", type: "manga", status: "completed" },
    ],
    chapters: [
      { id: "c1", series_id: "s1", slug: "chapter-199", chapter_number: 199, status: "published" },
      { id: "c2", series_id: "s2", slug: "chapter-261", chapter_number: 261, status: "published" },
    ],
    pages: [
      {
        chapter_id: "c1",
        page_number: 1,
        image_url: "/media/chapters/solo-leveling/ch-199/01.webp",
        content_sha256: hashA,
      },
      {
        chapter_id: "c2",
        page_number: 1,
        image_url: "/media/chapters/sakamoto-days/ch-261/01.webp",
        content_sha256: hashB,
      },
    ],
  });

  assert.equal(audit.totals.crossSeriesCollisions, 1);
  assert.equal(audit.totals.sampleChapters, 2);
  assert.equal(audit.totals.readyChapters, 0);
});

test("Phase 1: Shared credit pages are allowed across series without marking chapters as samples", async () => {
  const creditHash = await computeContentSha256(new TextEncoder().encode("mommyscans-official-credit-page"));
  const p1Hash = await computeContentSha256(new TextEncoder().encode("unique-panel-series-1"));
  const p2Hash = await computeContentSha256(new TextEncoder().encode("unique-panel-series-2"));

  const audit = auditCatalogManifestIntegrity({
    series: [
      { id: "s1", slug: "solo-leveling", title: "Solo Leveling", type: "manhwa", status: "completed" },
      { id: "s2", slug: "eleceed", title: "Eleceed", type: "manhwa", status: "ongoing" },
    ],
    chapters: [
      { id: "c1", series_id: "s1", slug: "chapter-200", chapter_number: 200, status: "published" },
      { id: "c2", series_id: "s2", slug: "chapter-390", chapter_number: 390, status: "published" },
    ],
    pages: [
      {
        chapter_id: "c1",
        page_number: 1,
        image_url: "/media/chapters/solo-leveling/ch-200/00_mommyscans_credits.webp",
        content_sha256: creditHash,
        is_credit_page: true,
      },
      {
        chapter_id: "c1",
        page_number: 2,
        image_url: "/media/chapters/solo-leveling/ch-200/01.webp",
        content_sha256: p1Hash,
      },
      {
        chapter_id: "c2",
        page_number: 1,
        image_url: "/media/chapters/eleceed/ch-390/00_mommyscans_credits.webp",
        content_sha256: creditHash,
        is_credit_page: true,
      },
      {
        chapter_id: "c2",
        page_number: 2,
        image_url: "/media/chapters/eleceed/ch-390/01.webp",
        content_sha256: p2Hash,
      },
    ],
  });

  assert.equal(audit.totals.crossSeriesCollisions, 0);
  assert.equal(audit.totals.readyChapters, 2);
  assert.equal(audit.totals.sampleChapters, 0);
});

test("Phase 1: Shared /media/chapters/shared/ assets & empty manifests are ineligible for progression and VIP downloads", () => {
  assert.equal(isSharedSampleImageUrl("/media/chapters/shared/page-02.webp"), true);
  assert.equal(isSharedSampleImageUrl("/media/chapters/solo-leveling/ch-181/page-01.webp"), false);

  const sampleReport = analyzeChapterManifest({
    chapterType: "image",
    chapterStatus: "published",
    pages: [
      { page_number: 1, image_url: "/media/chapters/shared/page-02.webp", width: 800, height: 1200 },
      { page_number: 2, image_url: "/media/chapters/shared/page-03.webp", width: 800, height: 1200 },
    ],
  });
  assert.equal(sampleReport.status, "sample");
  assert.equal(sampleReport.isEligibleForProgression, false);
  assert.equal(sampleReport.isEligibleForPaidDownload, false);
  assert.equal(sampleReport.badgeLabel, "Sample Preview");

  const emptyReport = analyzeChapterManifest({
    chapterType: "image",
    chapterStatus: "published",
    pages: [],
  });
  assert.equal(emptyReport.status, "incomplete");
  assert.equal(emptyReport.isEligibleForProgression, false);
  assert.equal(emptyReport.isEligibleForPaidDownload, false);

  const nonSeqReport = analyzeChapterManifest({
    chapterType: "image",
    chapterStatus: "published",
    pages: [
      { page_number: 1, image_url: "/media/chapters/sl/ch-1/01.webp", width: 800, height: 1200 },
      { page_number: 3, image_url: "/media/chapters/sl/ch-1/03.webp", width: 800, height: 1200 },
    ],
  });
  assert.equal(nonSeqReport.status, "incomplete");
  assert.deepEqual(nonSeqReport.missingOrderNumbers, [2]);
});

test("Phase 2: getCleanChapterSlug preserves canonical DB slugs without inventing phantom group suffixes", () => {
  // Single-group DB row with slug="chapter-200" and scanlation_group="MommyScans" MUST stay "chapter-200"
  const dbRow = {
    slug: "chapter-200",
    chapter_number: 200,
    scanlation_group: "MommyScans",
  };
  assert.equal(getCleanChapterSlug(dbRow), "chapter-200");
  assert.equal(getCleanChapterSlug(dbRow), getCleanChapterSlug("chapter-200"));

  // Explicit multi-group DB row with slug="chapter-200-asura-scans" preserves group suffix
  const altGroupRow = {
    slug: "chapter-200-asura-scans",
    chapter_number: 200,
    scanlation_group: "Asura Scans",
  };
  assert.equal(getCleanChapterSlug(altGroupRow), "chapter-200-asura-scans");

  // Legacy title-suffixed slug strips the title
  const legacyTitleRow = {
    slug: "chapter-181-arise-from-the-shadows",
    chapter_number: 181,
    scanlation_group: "MommyScans",
  };
  assert.equal(getCleanChapterSlug(legacyTitleRow), "chapter-181");

  // Decimal chapters work cleanly
  assert.equal(getCleanChapterSlug({ slug: "chapter-12.5", chapter_number: 12.5 }), "chapter-12.5");
});

test("Phase 3: Search supports title, alternate title, author, genre, Unicode, punctuation, and single-typo queries", () => {
  const catalog = [
    {
      id: "1",
      slug: "solo-leveling",
      title: "Solo Leveling",
      alternative_titles: "Na Honjaman Lebel-eop, 나 혼자만 레벨업",
      author: "Chugong",
      artist: "DUBU (REDICE Studio)",
      description: "The weakest E-rank hunter awakens a system.",
      series_genres: [{ genre: { name: "Action", slug: "action" } }, { genre: { name: "Fantasy", slug: "fantasy" } }],
      series_tags: [{ tag: { name: "Dungeon", slug: "dungeon" } }],
    },
    {
      id: "2",
      slug: "frieren-beyond-journeys-end",
      title: "Frieren: Beyond Journey's End",
      alternative_titles: "Sousou no Frieren, 葬送のフリーレン",
      author: "Kanehito Yamada",
      artist: "Tsukasa Abe",
      description: "An elven mage reflects on mortality after defeating the Demon King.",
      series_genres: [{ genre: { name: "Adventure", slug: "adventure" } }],
      series_tags: [],
    },
  ];

  // Punctuation-insensitive
  const qPunct = prepareSearchInput("Frieren Beyond Journeys End!");
  assert.equal(rankSeriesResults(catalog, qPunct)[0]?.slug, "frieren-beyond-journeys-end");

  // Unicode Hangul alternate title
  const qUnicode = prepareSearchInput("나 혼자만 레벨업");
  assert.equal(rankSeriesResults(catalog, qUnicode)[0]?.slug, "solo-leveling");

  // Genre query
  const qGenre = prepareSearchInput("Dungeon");
  assert.equal(rankSeriesResults(catalog, qGenre)[0]?.slug, "solo-leveling");

  // Author query
  const qAuthor = prepareSearchInput("Chugong");
  assert.equal(rankSeriesResults(catalog, qAuthor)[0]?.slug, "solo-leveling");

  // Single-typo tolerance ("solo levling")
  const qTypo = prepareSearchInput("solo levling");
  assert.equal(isGenuineSeriesMatch(catalog[0], qTypo.terms, qTypo.tokens), true);
  assert.equal(rankSeriesResults(catalog, qTypo)[0]?.slug, "solo-leveling");
});

test("Phase 4: getConfiguredSocialUrl rejects bare placeholder domains and accepts real invites/handles", () => {
  assert.equal(getConfiguredSocialUrl("https://discord.com", "discord"), null);
  assert.equal(getConfiguredSocialUrl("https://discord.com/", "discord"), null);
  assert.equal(getConfiguredSocialUrl("https://discord.gg/", "discord"), null);
  assert.equal(
    getConfiguredSocialUrl("https://discord.gg/mommyscans", "discord"),
    "https://discord.gg/mommyscans"
  );
  assert.equal(
    getConfiguredSocialUrl("https://discord.com/invite/mommyscans", "discord"),
    "https://discord.com/invite/mommyscans"
  );

  assert.equal(getConfiguredSocialUrl("https://x.com", "twitter"), null);
  assert.equal(getConfiguredSocialUrl("https://twitter.com/", "twitter"), null);
  assert.equal(getConfiguredSocialUrl("https://x.com/home", "twitter"), null);
  assert.equal(
    getConfiguredSocialUrl("https://x.com/mommyscans", "twitter"),
    "https://x.com/mommyscans"
  );
});
