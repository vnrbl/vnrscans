import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildPanelRetryUrl,
  computePanelPrefetchCount,
  computeReaderLookaheadMargin,
  isUnauthorizedSampleSubstitution,
} from "../../src/lib/reader-pipeline";
import {
  IMMUTABLE_MEDIA_CACHE_CONTROL,
  REVALIDATING_MEDIA_CACHE_CONTROL,
  getMediaCacheControl,
  isVersionedMediaAsset,
  sniffImageDimensions,
  validateChapterPageImageUrl,
} from "../../src/lib/media";
import {
  getChapterReadingPosition,
  resolveFreshestReadingPosition,
  saveChapterReadingPosition,
} from "../../src/lib/reading-position";

describe("Reader panel-loading pipeline & retry guards", () => {
  it("bounds lookahead margins and prefetch counts on constrained devices & Save-Data", () => {
    assert.equal(computeReaderLookaheadMargin({ saveData: true }), "360px 0px 720px 0px");
    assert.equal(computeReaderLookaheadMargin({ lowPowerMode: true }), "360px 0px 720px 0px");
    assert.equal(computeReaderLookaheadMargin({ effectiveType: "2g" }), "360px 0px 720px 0px");
    assert.equal(computeReaderLookaheadMargin({ deviceMemory: 2 }), "540px 0px 1080px 0px");
    assert.equal(computeReaderLookaheadMargin({ deviceMemory: 8, effectiveType: "4g" }), "840px 0px 1680px 0px");

    assert.equal(computePanelPrefetchCount({ saveData: true }), 0);
    assert.equal(computePanelPrefetchCount({ lowPowerMode: true }), 0);
    assert.equal(computePanelPrefetchCount({ preloadMode: "none" }), 0);
    assert.equal(computePanelPrefetchCount({ effectiveType: "3g" }), 1);
    assert.equal(computePanelPrefetchCount({ deviceMemory: 2 }), 1);
    assert.equal(computePanelPrefetchCount({ preloadMode: "partial", deviceMemory: 8 }), 2);
    assert.equal(computePanelPrefetchCount({ preloadMode: "full", deviceMemory: 8 }), 3);
  });

  it("retries exact original URLs and blocks unauthorized shared sample substitution", () => {
    const realUrl = "/media/chapter-pages/solo-leveling/1766912345678-deadbeef.webp";
    const retryUrl = buildPanelRetryUrl(realUrl, 1, 1700000000000);
    assert.equal(retryUrl, `${realUrl}?retry=1&t=1700000000000`);
    assert.equal(isUnauthorizedSampleSubstitution(realUrl, retryUrl), false);
    assert.equal(
      isUnauthorizedSampleSubstitution(realUrl, "/media/chapters/shared/page-02.webp"),
      true
    );
    assert.equal(
      isUnauthorizedSampleSubstitution(realUrl, "/demo-catalog/pages/page-01.webp"),
      true
    );
  });
});

describe("Mode-keyed chapter scroll position persistence", () => {
  it("isolates webtoon, page, and novel positions per chapterId and preserves pageOffsetRatio", () => {
    const store = new Map<string, string>();
    const prevWin = (globalThis as any).window;
    const prevLs = (globalThis as any).localStorage;
    (globalThis as any).window = { dispatchEvent: () => true };
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
      get length() {
        return store.size;
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
    };

    try {
      const chId = "11111111-1111-4111-8111-111111111111";
      saveChapterReadingPosition(
        {
          chapterId: chId,
          chapterSlug: "chapter-10",
          chapterNumber: 10,
          seriesSlug: "test-series",
          readingMode: "webtoon",
          pageIndex: 7,
          pageOffsetRatio: 0.42,
          pageCount: 40,
          scrollRatio: 0.35,
          scrollTop: 5200,
        },
        "user-1"
      );

      saveChapterReadingPosition(
        {
          chapterId: chId,
          chapterSlug: "chapter-10",
          chapterNumber: 10,
          seriesSlug: "test-series",
          readingMode: "page",
          pageIndex: 12,
          pageOffsetRatio: 0,
          pageCount: 40,
          scrollRatio: 0.3,
          scrollTop: 0,
        },
        "user-1"
      );

      const webtoonPos = getChapterReadingPosition(chId, "user-1", "webtoon");
      const pagePos = getChapterReadingPosition(chId, "user-1", "page");
      assert.equal(webtoonPos?.pageIndex, 7);
      assert.equal(webtoonPos?.pageOffsetRatio, 0.42);
      assert.equal(webtoonPos?.scrollTop, 5200);
      assert.equal(pagePos?.pageIndex, 12);
      assert.equal(pagePos?.scrollTop, 0);

      const merged = resolveFreshestReadingPosition(webtoonPos, null);
      assert.equal(merged?.pageIndex, 7);
      assert.equal(merged?.pageOffsetRatio, 0.42);
    } finally {
      (globalThis as any).window = prevWin;
      (globalThis as any).localStorage = prevLs;
    }
  });
});

describe("Versioned-only static asset immutability", () => {
  it("marks only versioned/hashed assets immutable and keeps mutable paths revalidating", () => {
    assert.equal(
      isVersionedMediaAsset("chapter-pages/solo/1766912345678-a1b2c3d4.webp"),
      true
    );
    assert.equal(
      getMediaCacheControl("chapter-pages/solo/1766912345678-a1b2c3d4.webp"),
      IMMUTABLE_MEDIA_CACHE_CONTROL
    );
    assert.equal(isVersionedMediaAsset("covers/solo-leveling.jpg?v=2"), true);
    assert.equal(isVersionedMediaAsset("covers/solo.deadbeef.webp"), true);

    assert.equal(isVersionedMediaAsset("covers/solo-leveling.jpg"), false);
    assert.equal(
      getMediaCacheControl("covers/solo-leveling.jpg"),
      REVALIDATING_MEDIA_CACHE_CONTROL
    );
    assert.equal(isVersionedMediaAsset("chapters/shared/page-01.webp"), false);
    assert.equal(
      getMediaCacheControl("https://cdn.example.com/panels/01.jpg"),
      REVALIDATING_MEDIA_CACHE_CONTROL
    );
  });
});

describe("Binary image dimension sniffing & panel URL validation", () => {
  it("extracts intrinsic width and height from PNG, GIF, and WebP VP8X headers", () => {
    // 1. PNG IHDR (800 x 1200)
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const pngView = new DataView(png.buffer);
    pngView.setUint32(16, 800, false);
    pngView.setUint32(20, 1200, false);
    assert.deepEqual(sniffImageDimensions(png), { width: 800, height: 1200 });

    // 2. GIF89a (640 x 960)
    const gif = new Uint8Array(16);
    gif.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0);
    const gifView = new DataView(gif.buffer);
    gifView.setUint16(6, 640, true);
    gifView.setUint16(8, 960, true);
    assert.deepEqual(sniffImageDimensions(gif), { width: 640, height: 960 });

    // 3. WebP VP8X (1080 x 1920 -> stored as w-1, h-1 in 24-bit LE)
    const webp = new Uint8Array(30);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    webp.set([0x56, 0x50, 0x38, 0x58], 12);
    const wMinus = 1080 - 1;
    const hMinus = 1920 - 1;
    webp[24] = wMinus & 0xff;
    webp[25] = (wMinus >> 8) & 0xff;
    webp[26] = (wMinus >> 16) & 0xff;
    webp[27] = hMinus & 0xff;
    webp[28] = (hMinus >> 8) & 0xff;
    webp[29] = (hMinus >> 16) & 0xff;
    assert.deepEqual(sniffImageDimensions(webp), { width: 1080, height: 1920 });
  });

  it("validates safe chapter panel URLs and rejects SSRF, JS, HTTP, and traversal URLs", () => {
    assert.equal(
      validateChapterPageImageUrl("/media/chapter-pages/slug/1766912345678-a1b2c3d4.webp").ok,
      true
    );
    assert.equal(
      validateChapterPageImageUrl("https://cdn.mangabaka.org/pages/01.webp").ok,
      true
    );

    assert.equal(validateChapterPageImageUrl("javascript:alert(1)").ok, false);
    assert.equal(validateChapterPageImageUrl("data:image/svg+xml,<svg/>").ok, false);
    assert.equal(validateChapterPageImageUrl("http://cdn.example.com/page.jpg").ok, false);
    assert.equal(validateChapterPageImageUrl("https://127.0.0.1/panel.webp").ok, false);
    assert.equal(validateChapterPageImageUrl("https://169.254.169.254/latest/meta-data/").ok, false);
    assert.equal(validateChapterPageImageUrl("/media/../../etc/passwd").ok, false);
    assert.equal(validateChapterPageImageUrl("/arbitrary/local/path.png").ok, false);
  });
});

describe("Reader permission, CDN cache isolation & footer preservation invariants", () => {
  const root = process.cwd();

  it("enforces private no-store cache headers on private reader endpoints and middleware", () => {
    const payloadRoute = fs.readFileSync(
      path.join(root, "src/app/api/chapters/[id]/reader-payload/route.ts"),
      "utf8"
    );
    assert.ok(payloadRoute.includes("NO_STORE_HEADERS"));
    assert.ok(payloadRoute.includes('Vary: "Authorization, Cookie"'));
    assert.ok(payloadRoute.includes("verifySupabaseStaffRequest"));
    assert.ok(payloadRoute.includes("isHiddenSeries"));

    const mw = fs.readFileSync(path.join(root, "src/middleware.ts"), "utf8");
    assert.ok(mw.includes('pathname.startsWith("/api/chapters/")'));
    assert.ok(mw.includes('pathname.startsWith("/api/cosmetics/checkpoint")'));
  });

  it("prevents hidden series and future-scheduled holds from leaking or being bypassed via localStorage", () => {
    const catalogCache = fs.readFileSync(path.join(root, "src/lib/catalog-cache.ts"), "utf8");
    assert.ok(catalogCache.includes("series?.is_hidden"));
    assert.ok(catalogCache.includes("novel_content: null"));

    const readerContent = fs.readFileSync(
      path.join(root, "src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx"),
      "utf8"
    );
    assert.ok(!readerContent.includes("settings.enable30MinHold !== false"));
  });

  it("preserves the theme-adaptive Built by Vnrbl0 footer credit on public footers", () => {
    const markopolo = fs.readFileSync(
      path.join(root, "src/components/footer/MarkopoloFooter.tsx"),
      "utf8"
    );
    const selemen = fs.readFileSync(path.join(root, "src/components/Footer.tsx"), "utf8");
    assert.ok(markopolo.includes("DeveloperCredit"));
    assert.ok(selemen.includes("DeveloperCredit"));
  });
});
