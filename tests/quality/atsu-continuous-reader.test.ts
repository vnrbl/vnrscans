import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

const settingsCtxSrc = fs.readFileSync(
  path.join(ROOT, "src/contexts/ReaderSettingsContext.tsx"),
  "utf8"
);
const hudSrc = fs.readFileSync(
  path.join(ROOT, "src/components/reader/AtsuReaderHud.tsx"),
  "utf8"
);
const readerSrc = fs.readFileSync(
  path.join(ROOT, "src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx"),
  "utf8"
);
const settingsPageSrc = fs.readFileSync(
  path.join(ROOT, "src/app/(authenticated)/settings/page.tsx"),
  "utf8"
);

test("ReaderSettingsContext enforces one-scroll vertical defaults and migrates legacy paged/spread states", () => {
  assert.ok(settingsCtxSrc.includes("export function normalizeOneScrollSettings"));
  assert.ok(settingsCtxSrc.includes("oneScrollMigratedV1: parsed?.oneScrollMigratedV1 === true"));
  assert.ok(settingsCtxSrc.includes("oneScrollMigratedV1: remote.oneScrollMigratedV1 === true"));
  assert.ok(settingsCtxSrc.includes('readingMode: "webtoon"'));
  assert.ok(settingsCtxSrc.includes('readingDirection: "vertical"'));
  assert.ok(settingsCtxSrc.includes('pageLayout: "single"'));
  assert.ok(settingsCtxSrc.includes("continuousScroll: true"));
  assert.ok(settingsCtxSrc.includes('clickBehavior: "settings"'));
});

test("Chapter reader eliminates paged/spread mode, top-center page counter, and body scroll lock", () => {
  assert.ok(!readerSrc.includes('data-moment-paged="true"'));
  assert.ok(!readerSrc.includes("data-paged-nav-zone="));
  assert.ok(!hudSrc.includes("Double spread"));
  assert.ok(!hudSrc.includes("LTR Paged"));
  assert.ok(!hudSrc.includes("RTL Paged"));
  assert.ok(!hudSrc.includes('body.style.overflow = "hidden"'));
  assert.ok(!settingsPageSrc.includes("updateSettings({ pageLayout:"));
});

test("AtsuReaderHud renders a compact non-modal single-tap floating HUD with expandable More panel", () => {
  assert.ok(hudSrc.includes('data-testid="compact-reader-hud"'));
  assert.ok(hudSrc.includes('aria-modal="false"'));
  assert.ok(hudSrc.includes("w-[min(392px,calc(100vw-1rem))]"));
  assert.ok(hudSrc.includes('data-testid="reader-hud-expand-btn"'));
  assert.ok(hudSrc.includes('data-testid="compact-reader-more-panel"'));
  assert.ok(hudSrc.includes('data-testid="reader-continuous-toggle"'));
  assert.ok(hudSrc.includes('data-testid="reader-seam-toggle"'));
});

test("ChapterReaderContent implements continuous multi-chapter vertical streaming with live URL sync", () => {
  assert.ok(readerSrc.includes("loadNextContinuousChapter"));
  assert.ok(readerSrc.includes("handleActiveStreamChapterChange"));
  assert.ok(readerSrc.includes("window.history.replaceState"));
  assert.ok(readerSrc.includes('data-testid="continuous-scroll-sentinel"'));
  assert.ok(readerSrc.includes('data-testid="continuous-chapter-seam"'));
  assert.ok(readerSrc.includes("data-stream-chapter-block="));
  assert.ok(
    !readerSrc.includes(
      "isDemoSeriesSlug(titleSlug) || isDemoSeriesId(chapterQ.data?.series?.id)"
    ),
    "Continuous loader must not shadow real Supabase series with demo catalog slugs"
  );
});
