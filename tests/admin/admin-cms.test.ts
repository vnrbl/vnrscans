import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  adminHref,
  isAdminHostname,
  normalizeAdminSubpath,
  publicReaderHref,
} from "../../src/lib/admin-routing";
import { isAdminLayoutPath } from "../../src/lib/layout";
import { middleware } from "../../src/middleware";
import {
  getAllowedSiteOrigin,
  isAllowedRequestOrigin,
} from "../../src/lib/security";
import {
  hasOptimisticLockConflict,
  inferOriginCountry,
} from "../../src/lib/admin/server-service";
import { loadStudioState } from "../../src/lib/studio-store";
import { analyzeChapterManifest } from "../../src/lib/chapter-integrity";
import {
  extractAnilistCreators,
  fetchExternalSeriesMetadataDetails,
  normalizeExtractedTaxonomy,
} from "../../src/lib/series-metadata-import";

test("Phase 1 (DEF-01/03/05/10): studio-store never fabricates DEMO_SERIES when Supabase is configured", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://rswxfmcpvvllnbzfmmdt.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_real_test_key";

    const state = loadStudioState();
    assert.equal(
      state.series.length,
      0,
      "Must not fabricate 5 demo series when Supabase is configured"
    );
    assert.equal(
      state.chapters.length,
      0,
      "Must not fabricate Solo Leveling Ch. 1-6 or fake pipeline items"
    );
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
  }
});

test("Phase 2: admin.vnrscans.com hostname detection, link mapping, and reader back-links", () => {
  assert.equal(isAdminHostname("admin.vnrscans.com"), true);
  assert.equal(isAdminHostname("admin.localhost:3000"), true);
  assert.equal(isAdminHostname("vnrscans.com"), false);
  assert.equal(isAdminHostname("www.vnrscans.com"), false);

  // Legacy path normalization (/catalog -> /series, /team -> /community)
  assert.equal(normalizeAdminSubpath("/admin/catalog"), "/series");
  assert.equal(normalizeAdminSubpath("/admin/team"), "/community");
  assert.equal(normalizeAdminSubpath("/admin/series/abc"), "/series/abc");

  // Subdomain vs main domain href generation
  assert.equal(adminHref("/admin/series", "admin.vnrscans.com"), "/series");
  assert.equal(adminHref("/admin", "admin.vnrscans.com"), "/");
  assert.equal(adminHref("/admin/series", "vnrscans.com"), "/admin/series");
  assert.equal(adminHref("/admin", "vnrscans.com"), "/admin");

  // Public reader href resolves back to vnrscans.com from admin subdomain
  assert.equal(
    publicReaderHref("/title/solo-leveling", "admin.vnrscans.com"),
    "https://vnrscans.com/title/solo-leveling"
  );
  assert.equal(
    publicReaderHref("/title/solo-leveling", "vnrscans.com"),
    "/title/solo-leveling"
  );
});

test("Phase 2: layout isolation identifies /admin and subdomain paths", () => {
  assert.equal(isAdminLayoutPath("/admin"), true);
  assert.equal(isAdminLayoutPath("/admin/series/123"), true);
  assert.equal(isAdminLayoutPath("/home"), false);
  assert.equal(isAdminLayoutPath("/title/solo-leveling"), false);
});

test("Phase 2 & 9: middleware rewrites admin.vnrscans.com, enforces noindex & private no-store, and blocks indexing via robots.txt", async () => {
  // 1. robots.txt on admin.vnrscans.com must disallow all crawlers
  const robotsReq = new NextRequest("https://admin.vnrscans.com/robots.txt", {
    headers: { host: "admin.vnrscans.com" },
  });
  const robotsRes = middleware(robotsReq);
  assert.equal(robotsRes.status, 200);
  const robotsBody = await robotsRes.text();
  assert.match(robotsBody, /Disallow:\s*\/\s*/);
  assert.match(robotsRes.headers.get("X-Robots-Tag") || "", /noindex/);

  // 2. Clean subdomain URL /series rewrites internally to /admin/series with security headers
  const seriesReq = new NextRequest("https://admin.vnrscans.com/series", {
    headers: { host: "admin.vnrscans.com" },
  });
  const seriesRes = middleware(seriesReq);
  assert.equal(
    seriesRes.headers.get("x-middleware-rewrite"),
    "https://admin.vnrscans.com/admin/series"
  );
  assert.match(seriesRes.headers.get("X-Robots-Tag") || "", /noindex/);
  assert.match(
    seriesRes.headers.get("Cache-Control") || "",
    /private,\s*no-store/
  );
  assert.equal(seriesRes.headers.get("X-Frame-Options"), "DENY");

  // 3. Redundant /admin/upload on admin.vnrscans.com redirects 308 to clean /upload
  const redundantReq = new NextRequest(
    "https://admin.vnrscans.com/admin/upload?seriesId=123",
    { headers: { host: "admin.vnrscans.com" } }
  );
  const redundantRes = middleware(redundantReq);
  assert.equal(redundantRes.status, 308);
  assert.equal(
    redundantRes.headers.get("location"),
    "https://admin.vnrscans.com/upload?seriesId=123"
  );

  // 4. Internal server URL host mismatch (e.g. req.url=http://localhost:3199 vs Host: admin.localhost:3199)
  // must keep req.nextUrl origin for Next.js internal rewrite and guard against re-entry loops!
  const internalBoundReq = new NextRequest("http://localhost:3199/series", {
    headers: { host: "admin.localhost:3199" },
  });
  const internalBoundRes = middleware(internalBoundReq);
  assert.equal(
    internalBoundRes.headers.get("x-middleware-rewrite"),
    "http://localhost:3199/admin/series"
  );

  const reEntryReq = new NextRequest("http://localhost:3199/admin/series", {
    headers: { host: "admin.localhost:3199", "x-admin-workspace": "1" },
  });
  const reEntryRes = middleware(reEntryReq);
  assert.equal(reEntryRes.status, 200);
  assert.equal(reEntryRes.headers.get("location"), null);

  // 5. Legacy /admin/* cutover on vnrscans.com & www.vnrscans.com redirects 307 to admin.vnrscans.com
  const legacyDeepReq = new NextRequest(
    "https://www.vnrscans.com/admin/upload?series=solo-leveling",
    { headers: { host: "www.vnrscans.com" } }
  );
  const legacyDeepRes = middleware(legacyDeepReq);
  assert.equal(legacyDeepRes.status, 307);
  assert.equal(
    legacyDeepRes.headers.get("location"),
    "https://admin.vnrscans.com/upload?series=solo-leveling"
  );

  // 6. Emergency ?rollback=1 query parameter bypasses 307 redirect cleanly
  const rollbackReq = new NextRequest(
    "https://vnrscans.com/admin/series?rollback=1",
    { headers: { host: "vnrscans.com" } }
  );
  const rollbackRes = middleware(rollbackReq);
  assert.equal(rollbackRes.status, 200);
  assert.equal(rollbackRes.headers.get("location"), null);

  // 7. Protocol-relative open-redirect attempt (/admin//evil.com) stays strictly pinned to admin.vnrscans.com
  const openRedirectAttempt = new NextRequest(
    "https://vnrscans.com/admin//evil.attacker.example/phish",
    { headers: { host: "vnrscans.com" } }
  );
  const openRedirectRes = middleware(openRedirectAttempt);
  assert.equal(openRedirectRes.status, 307);
  assert.equal(
    openRedirectRes.headers.get("location"),
    "https://admin.vnrscans.com/evil.attacker.example/phish"
  );
});

test("Phase 2 & 9: CORS / CSRF Origin allowlist accepts admin.vnrscans.com and rejects untrusted origins", () => {
  const adminReq = new Request("https://admin.vnrscans.com/api/admin/series", {
    method: "POST",
    headers: { Origin: "https://admin.vnrscans.com" },
  });
  assert.equal(isAllowedRequestOrigin(adminReq), true);
  assert.equal(getAllowedSiteOrigin(adminReq), "https://admin.vnrscans.com");

  const evilReq = new Request("https://admin.vnrscans.com/api/admin/series", {
    method: "POST",
    headers: { Origin: "https://evil-attacker.example" },
  });
  assert.equal(isAllowedRequestOrigin(evilReq), false);
});

test("Phase 5 & 7: optimistic concurrency control detects stale updated_at tokens", () => {
  const t1 = "2026-12-24T18:00:00.000Z";
  const t2 = "2026-12-24T18:00:05.000Z";

  assert.equal(hasOptimisticLockConflict(t1, t1), false);
  assert.equal(hasOptimisticLockConflict(t2, t1), true);
  assert.equal(hasOptimisticLockConflict(t2, undefined), false);
});

test("Phase 1 & 7 (DEF-02): sample preview manifests are excluded from verified progression and paid downloads", () => {
  const sampleReport = analyzeChapterManifest({
    chapterType: "image",
    chapterStatus: "published",
    isSampleFlag: true,
    manifestStatus: "sample",
    pages: [
      {
        page_number: 1,
        image_url: "/media/chapters/shared/page-02.webp",
        width: 800,
        height: 1200,
      },
    ],
  });
  assert.equal(sampleReport.isSample, true);
  assert.equal(sampleReport.isEligibleForProgression, false);
  assert.equal(sampleReport.isEligibleForPaidDownload, false);

  const verifiedReport = analyzeChapterManifest({
    chapterType: "image",
    chapterStatus: "published",
    isSampleFlag: false,
    manifestStatus: "verified",
    pages: [
      {
        page_number: 1,
        image_url: "https://media.vnrscans.com/chapters/solo-leveling/ch-201/page-001.webp",
        width: 1080,
        height: 1920,
      },
    ],
  });
  assert.equal(verifiedReport.isSample, false);
  assert.equal(verifiedReport.isEligibleForProgression, true);
  assert.equal(verifiedReport.isEligibleForPaidDownload, true);
});

test("Phase 5: origin country inference maps formats accurately", () => {
  assert.equal(inferOriginCountry("manhwa"), "KR");
  assert.equal(inferOriginCountry("manga"), "JP");
  assert.equal(inferOriginCountry("manhua"), "CN");
  assert.equal(inferOriginCountry("novel", "EN"), "EN");
});

test("Phase 9: server-side admin API routes fail closed (401/403) on unauthenticated and untrusted-origin requests", async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://rswxfmcpvvllnbzfmmdt.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_real_test_key";

    const [overviewMod, seriesMod, chaptersMod, communityMod, opsMod] =
      await Promise.all([
        import("../../src/app/api/admin/overview/route"),
        import("../../src/app/api/admin/series/route"),
        import("../../src/app/api/admin/chapters/route"),
        import("../../src/app/api/admin/community/route"),
        import("../../src/app/api/admin/operations/route"),
      ]);

    // 1. Anonymous GET requests without Bearer token must return 401 with private no-store + noindex
    for (const handler of [
      overviewMod.GET,
      seriesMod.GET,
      chaptersMod.GET,
      communityMod.GET,
      opsMod.GET,
    ]) {
      const res = await handler(
        new Request("https://admin.vnrscans.com/api/admin/test")
      );
      assert.equal(res.status, 401);
      assert.match(res.headers.get("Cache-Control") || "", /no-store/);
      assert.match(res.headers.get("X-Robots-Tag") || "", /noindex/);
    }

    // 2. Cross-origin CSRF POST from untrusted Origin must be rejected with 403 before DB work
    const csrfRes = await seriesMod.POST(
      new Request("https://admin.vnrscans.com/api/admin/series", {
        method: "POST",
        headers: {
          Origin: "https://malicious.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Injected Series" }),
      })
    );
    assert.equal(csrfRes.status, 403);
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
  }
});

test("Metadata Import: normalizeExtractedTaxonomy maps canonical aliases, classifies core genres, and strips packaging/NSFW noise", () => {
  const { genres, tags } = normalizeExtractedTaxonomy({
    rawGenres: ["Action", "Adventure", "Fantasy", "Tragedy"],
    rawTags: [
      "Super Power",
      "Super Powers",
      "Dungeon",
      "Necromancy",
      "Web Comic",
      "Video Games",
      "Monsters",
      "Shounen",
      "Full Color",
      "User Created",
      "Official Colored",
      "Long Strip",
      "Action",
    ],
  });

  // Monsters & Shounen promote cleanly to core genres alongside Action, Adventure, Fantasy, Tragedy
  assert.deepEqual(genres, [
    "Action",
    "Adventure",
    "Fantasy",
    "Tragedy",
    "Monsters",
    "Shounen",
  ]);

  // Canonical tag aliases deduplicate and packaging flags are excluded
  assert.deepEqual(tags, [
    "Superpowers",
    "Dungeons",
    "Necromancer",
    "Webtoon",
    "Game Elements",
    "Full Color",
  ]);
});

test("Metadata Import: extractAnilistCreators separates Story vs Art and excludes translators and letterers", () => {
  const { writers, artists } = extractAnilistCreators([
    { role: "Art (chs 1-179)", node: { name: { full: "Seong-Rak Jang" } } },
    { role: "Story (chs 1-92)", node: { name: { full: "So-Ryeong Gi" } } },
    { role: "Original Story", node: { name: { full: "Chu-Gong" } } },
    { role: "Lettering (English)", node: { name: { full: "Abigail Blackman" } } },
    { role: "Translator (Polish)", node: { name: { full: "Adrianna Jarzębowska" } } },
  ]);

  assert.deepEqual(writers, ["So-Ryeong Gi", "Chu-Gong"]);
  assert.deepEqual(artists, ["Seong-Rak Jang"]);
});

test("Metadata Import (Cloudflare Worker edge regression): extracts genres, tags, authors & artists when atsu.moe returns 403", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

      // Simulate Cloudflare Worker AS13335 403 HTML block from atsu.moe
      if (url.includes("atsu.moe")) {
        return new Response("<!DOCTYPE html><html>Cloudflare Challenge</html>", {
          status: 403,
          headers: { "content-type": "text/html" },
        });
      }

      if (url.includes("api.comick.dev/genre")) {
        return new Response(
          JSON.stringify([
            { id: 244, name: "Action", group: "Genre" },
            { id: 245, name: "Adventure", group: "Genre" },
            { id: 250, name: "Drama", group: "Genre" },
            { id: 252, name: "Fantasy", group: "Genre" },
            { id: 273, name: "Tragedy", group: "Genre" },
            { id: 7, name: "Shounen", group: "demographic" },
            { id: 30, name: "Urban Fantasy", group: "theme" },
            { id: 282, name: "Full Color", group: "Format" },
            { id: 303, name: "Magic", group: "Theme" },
            { id: 305, name: "Monsters", group: "Theme" },
          ]),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.includes("api.comick.dev/v1.0/search")) {
        return new Response(
          JSON.stringify([
            {
              hid: "71gMd0vF",
              slug: "00-solo-leveling",
              title: "Solo Leveling",
              country: "kr",
              status: 2,
              year: 2018,
              desc: "Known as the Weakest Hunter of All Mankind...",
              genres: [7, 30, 244, 245, 250, 252, 273, 282, 303, 305],
              external_ids: { anilist: "105398" },
              md_titles: [
                { title: "Na Honjaman Level Up" },
                { title: "나 혼자만 레벨업" },
              ],
            },
          ]),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.includes("graphql.anilist.co")) {
        return new Response(
          JSON.stringify({
            data: {
              Media: {
                id: 105398,
                countryOfOrigin: "KR",
                format: "MANGA",
                status: "FINISHED",
                startDate: { year: 2018 },
                title: {
                  romaji: "Na Honjaman Level Up",
                  english: "Solo Leveling",
                  native: "나 혼자만 레벨업",
                },
                synonyms: ["Only I Level Up"],
                description: "Known as the Weakest Hunter...",
                genres: ["Action", "Adventure", "Fantasy"],
                tags: [
                  { name: "Dungeon", rank: 94, isMediaSpoiler: false, isGeneralSpoiler: false },
                  { name: "Super Power", rank: 88, isMediaSpoiler: false, isGeneralSpoiler: false },
                  { name: "Necromancy", rank: 82, isMediaSpoiler: false, isGeneralSpoiler: false },
                  { name: "War", rank: 70, isMediaSpoiler: true, isGeneralSpoiler: false },
                ],
                staff: {
                  edges: [
                    { role: "Story", node: { name: { full: "So-Ryeong Gi" } } },
                    { role: "Art", node: { name: { full: "Seong-Rak Jang" } } },
                    { role: "Lettering (English)", node: { name: { full: "Abigail Blackman" } } },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const meta = await fetchExternalSeriesMetadataDetails({
      comickHid: "71gMd0vF",
      comickSlug: "00-solo-leveling",
      title: "Solo Leveling",
    });

    assert.ok(meta, "Must resolve metadata even when atsu.moe returns 403");
    assert.ok(meta.genres.length >= 6, `Expected >=6 genres, got ${meta.genres.join(", ")}`);
    assert.ok(meta.genres.includes("Action"));
    assert.ok(meta.genres.includes("Fantasy"));
    assert.ok(meta.genres.includes("Drama"));
    assert.ok(meta.genres.includes("Monsters"));
    assert.ok(meta.tags.length >= 4, `Expected >=4 tags, got ${meta.tags.join(", ")}`);
    assert.ok(meta.tags.includes("Dungeons"));
    assert.ok(meta.tags.includes("Superpowers"));
    assert.ok(meta.tags.includes("Necromancer"));
    assert.ok(meta.tags.includes("Urban Fantasy"));
    assert.equal(meta.tags.includes("War"), false, "Spoiler tags must be excluded");
    assert.equal(meta.author, "So-Ryeong Gi");
    assert.equal(meta.artist, "Seong-Rak Jang");
    assert.equal(meta.type, "manhwa");
    assert.equal(meta.status, "completed");
    assert.equal(meta.releaseYear, 2018);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
