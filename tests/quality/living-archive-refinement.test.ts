import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { ALL_RESOLVED_THEME_KEYS, SITE_COLOR_THEMES } from "../../src/config/themes";
import { SEMANTIC_TYPE_SCALE, getThemeTypographyProfile } from "../../src/config/typography";
import { NO_STORE_HEADERS, readBoundedJson, safeJsonLd } from "../../src/lib/security";

const ROOT = process.cwd();

test("Living Archive typography & 24-theme preservation invariants", () => {
  assert.equal(ALL_RESOLVED_THEME_KEYS.length, 24);

  // Differentiated evergreen surfaces on christmas-noir (never flat single-tone black/green)
  const xmas = SITE_COLOR_THEMES["christmas-noir"];
  assert.notEqual(xmas.bg, xmas.surface);
  assert.notEqual(xmas.surface, xmas.surfaceElevated);
  assert.notEqual(xmas.surfaceElevated, xmas.surface3);

  const heroToken = SEMANTIC_TYPE_SCALE.find((t) => t.id === "hero")!;
  assert.equal(heroToken.minRem * 16, 26);
  assert.equal(heroToken.maxRem * 16, 46);

  const seriesTitleToken = SEMANTIC_TYPE_SCALE.find((t) => t.id === "series-title")!;
  assert.equal(seriesTitleToken.minRem * 16, 22);
  assert.equal(seriesTitleToken.maxRem * 16, 30);

  const sectionToken = SEMANTIC_TYPE_SCALE.find((t) => t.id === "section")!;
  assert.equal(sectionToken.minRem * 16, 18);
  assert.equal(sectionToken.maxRem * 16, 22);

  const cardTitleToken = SEMANTIC_TYPE_SCALE.find((t) => t.id === "card-title")!;
  assert.equal(cardTitleToken.minRem * 16, 13);
  assert.equal(cardTitleToken.maxRem * 16, 14);

  const bodyToken = SEMANTIC_TYPE_SCALE.find((t) => t.id === "body")!;
  assert.equal(bodyToken.minRem * 16, 13.5);
  assert.equal(bodyToken.maxRem * 16, 14.5);

  // CJK sans & serif fallbacks remain present across seasonal and core themes
  const winterProfile = getThemeTypographyProfile("christmas-noir");
  assert.equal(winterProfile.displayLabel, "Cormorant Garamond");
  assert.equal(winterProfile.bodyLabel, "Inter");
  assert.ok(winterProfile.bodyStack.includes("Noto Sans KR"));
  assert.ok(winterProfile.proseStack.includes("Noto Serif KR"));
});

test("Hero & Home hierarchy: single unified DOM tree, complete subtitles, pause button, reading actions before promo, no forced PathWelcome", () => {
  const heroSrc = fs.readFileSync(
    path.join(ROOT, "src/components/home/HiveEditorialHero.tsx"),
    "utf8"
  );
  assert.ok(
    !heroSrc.includes("typedTagline") && !heroSrc.includes("hero-typing-caret"),
    "Typewriter half-word timer must remain removed in favor of complete subtitles"
  );
  assert.ok(
    heroSrc.includes('aria-label={userPaused ? "Resume slide rotation" : "Pause slide rotation"}'),
    "Expected accessible Pause/Resume rotation control in Hero"
  );
  // Single unified deck ref instead of dual desktopDeckRef + mobileDeckRef
  assert.ok(
    !heroSrc.includes("desktopDeckRef") && !heroSrc.includes("mobileDeckRef"),
    "Duplicate desktop/mobile hero deck DOM trees must remain consolidated"
  );
  assert.ok(
    !/className=\{?`?[^`"]*knit-surface/.test(heroSrc),
    "Hero copy column and deck must not wrap headline in an opaque .knit-surface className"
  );

  const continueSrc = fs.readFileSync(
    path.join(ROOT, "src/components/home/ContinueReadingStrip.tsx"),
    "utf8"
  );
  assert.ok(
    continueSrc.includes("TITLE_CARD_WIDTH") && continueSrc.includes("TITLE_COVER_CLASS"),
    "ContinueReadingStrip must render vertical 2:3 portrait cover cards matching catalog rows"
  );

  const homeSrc = fs.readFileSync(
    path.join(ROOT, "src/app/home/HomeClient.tsx"),
    "utf8"
  );
  assert.ok(
    homeSrc.includes('data-testid="latest-updates-cover-box"') &&
      homeSrc.includes("aspect-[2/3]"),
    "LatestUpdatesSection cover thumbnail must enforce aspect-[2/3] so full covers are visible without left/right horizontal cropping"
  );

  const dropdownSrc = fs.readFileSync(
    path.join(ROOT, "src/components/ui/dropdown-menu.tsx"),
    "utf8"
  );
  assert.ok(
    dropdownSrc.includes("modal = false"),
    "DropdownMenu must default modal=false so 3-dot menus never trigger body scroll-lock shifts"
  );

  const sidenavSrc = fs.readFileSync(
    path.join(ROOT, "src/components/SimpleSidenav.tsx"),
    "utf8"
  );
  assert.ok(
    sidenavSrc.includes("fixed inset-y-0 left-0 h-[100dvh]") &&
      sidenavSrc.includes("data-sidenav-spacer"),
    "Desktop SimpleSidenav must remain viewport-pinned via fixed inset-y-0 left-0 h-[100dvh] with matching spacer"
  );
  const continueIdx = homeSrc.indexOf("<ContinueReadingStrip");
  const latestIdx = homeSrc.indexOf("<LatestUpdatesSection");
  const xmasBannerIdx = homeSrc.indexOf("<ChristmasLibraryBanner");
  const promoBandIdx = homeSrc.indexOf("<HomeSecondaryDiscoveryBand");
  assert.ok(continueIdx > 0 && latestIdx > continueIdx, "ContinueReading must precede LatestUpdates");
  assert.ok(
    xmasBannerIdx > latestIdx && promoBandIdx > latestIdx,
    "Seasonal campaign and promotional/gamification band must render below primary reading actions"
  );

  const welcomeSrc = fs.readFileSync(
    path.join(ROOT, "src/components/cosmetics/PathWelcome.tsx"),
    "utf8"
  );
  assert.ok(
    !welcomeSrc.includes('["/", "/home", "/browse"].includes(pathname)'),
    "PathWelcome must not auto-open a forced welcome overlay over the catalog"
  );
});

test("Browse & Title: width-adaptive poster grid, back-nav scroll restoration, safeJsonLd, and chapter range/sample clarity", () => {
  const browseSrc = fs.readFileSync(
    path.join(ROOT, "src/app/browse/BrowseClient.tsx"),
    "utf8"
  );
  assert.ok(
    browseSrc.includes("repeat(auto-fill,minmax("),
    "Expected width-adaptive CSS grid on Browse poster cards"
  );
  assert.ok(
    browseSrc.includes("vnr_browse_scroll:"),
    "Expected sessionStorage scroll & batch restoration on back navigation"
  );
  const searchRowIdx = browseSrc.indexOf('id="explore-search-input"');
  const genresRowIdx = browseSrc.indexOf('data-testid="explore-genres-trigger"');
  assert.ok(
    searchRowIdx > 0 && genresRowIdx > searchRowIdx && browseSrc.includes("input-recessed"),
    "Browse Search bar must sit above Genres/Tags/Type/Status row with recessed typing depth"
  );

  const seriesActionsSrc = fs.readFileSync(
    path.join(ROOT, "src/app/title/[slug]/SeriesActions.tsx"),
    "utf8"
  );
  assert.ok(
    seriesActionsSrc.includes('data-inline-input="true"') &&
      seriesActionsSrc.includes("input-recessed"),
    "Series Score row must use seamless recessed bar with borderless data-inline-input"
  );

  const titlePageSrc = fs.readFileSync(
    path.join(ROOT, "src/app/title/[slug]/page.tsx"),
    "utf8"
  );
  assert.ok(
    titlePageSrc.includes("safeJsonLd(jsonLd)") && !titlePageSrc.includes("JSON.stringify(jsonLd)"),
    "Title JSON-LD must use safeJsonLd()"
  );
  assert.ok(
    !safeJsonLd({ x: "</script><script>alert(1)</script>" }).includes("</script>"),
    "safeJsonLd must escape script-closing tags"
  );

  const chapterListSrc = fs.readFileSync(
    path.join(ROOT, "src/app/title/[slug]/ChapterList.tsx"),
    "utf8"
  );
  assert.ok(
    chapterListSrc.includes("Sample Preview") &&
      chapterListSrc.includes("chapter-availability-notice"),
    "Title ChapterList must distinguish available count/range and badge Sample Preview chapters"
  );
});

test("Content-first Reader, Low-Power Mode, Guest Settings, and Zero-CLS SSR prefetches", () => {
  const authGuardSrc = fs.readFileSync(
    path.join(ROOT, "src/app/(authenticated)/AuthGuardClient.tsx"),
    "utf8"
  );
  assert.ok(
    authGuardSrc.includes('"/settings"'),
    "Guest readers must be able to access /settings without forced auth redirect"
  );

  const stylesSrc = fs.readFileSync(path.join(ROOT, "src/styles.css"), "utf8");
  assert.ok(
    stylesSrc.includes('html[data-reader-route="true"] img[data-page-id]') &&
      stylesSrc.includes("cursor: auto !important"),
    "Custom themed cursors must never appear over comic panels in Reader mode"
  );

  const knitCss = fs.readFileSync(path.join(ROOT, "src/styles/knit-theme.css"), "utf8");
  assert.ok(
    knitCss.includes('html[data-knit-theme="true"][data-reader-route="true"]::before'),
    "Knit sweater background must be suppressed in content-first Reader mode"
  );

  const readerSrc = fs.readFileSync(
    path.join(ROOT, "src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx"),
    "utf8"
  );
  assert.ok(
    !readerSrc.includes('.ilike("slug", `%${chapterSlug}%`)'),
    "Reader must not use partial substring ilike fallback (%chapter-1% matching chapter-181)"
  );

  // SSR prefetches on Cultivation, Rankings, and Christmas to prevent CLS
  for (const ssrPage of [
    "src/app/cultivation/page.tsx",
    "src/app/rankings/page.tsx",
    "src/app/christmas/page.tsx",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, ssrPage), "utf8");
    assert.ok(
      !src.startsWith('"use client"'),
      `Expected ${ssrPage} to be a Server Component with SSR initial data`
    );
  }
});

test("Security & Performance: bounded JSON body parser, private API Vary headers, and 3D Low-Power mount gate", async () => {
  assert.ok(NO_STORE_HEADERS["Cache-Control"].includes("no-store"));
  assert.ok(NO_STORE_HEADERS["Vary"]?.includes("Authorization"));

  const okReq = new Request("https://vnrscans.com/api/test", {
    method: "POST",
    body: JSON.stringify({ hello: "world" }),
  });
  const okParsed = await readBoundedJson<{ hello: string }>(okReq, 1024);
  assert.equal(okParsed.ok, true);

  const hugeReq = new Request("https://vnrscans.com/api/test", {
    method: "POST",
    body: JSON.stringify({ arr: Array.from({ length: 500 }, (_, i) => `badge-${i}`) }),
  });
  const rejected = await readBoundedJson(hugeReq, 256);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) {
    assert.equal(rejected.status, 413);
  }

  const motionSrc = fs.readFileSync(
    path.join(ROOT, "src/components/home/LandingMotionBackdrop.tsx"),
    "utf8"
  );
  assert.ok(
    motionSrc.includes("shouldMountStage && ("),
    "3D Three.js stage must not mount when Low-Power, Reduced Motion, or Save-Data is active"
  );
});
