import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ALL_RESOLVED_THEME_KEYS, migrateThemeKey } from "../../src/config/themes";
import {
  HERO_THEME_SCENES,
  getAllHeroThemeScenes,
  isSeasonalSceneScheduleActive,
  isValidHeroMediaUrl,
  resolveHeroSceneForTheme,
} from "../../src/config/hero-scenes";

test("Every single ResolvedThemeKey (all 19 themes) maps to its own distinct poster and video loop", () => {
  assert.equal(ALL_RESOLVED_THEME_KEYS.length, 19);
  const all = getAllHeroThemeScenes();
  assert.equal(all.length, 19);

  const desktopPosters = new Set<string>();
  const mobilePosters = new Set<string>();
  const desktopWebms = new Set<string>();
  const desktopMp4s = new Set<string>();

  for (const themeId of ALL_RESOLVED_THEME_KEYS) {
    const scene = HERO_THEME_SCENES[themeId];
    assert.ok(scene, `Missing hero scene for theme ${themeId}`);
    assert.equal(scene.themeId, themeId);
    assert.equal(scene.hasAudio, false);
    assert.equal(scene.loopDurationSec, 6.0);

    desktopPosters.add(scene.desktop.posterWebp);
    mobilePosters.add(scene.mobile.posterWebp);
    desktopWebms.add(scene.desktop.videoWebm);
    desktopMp4s.add(scene.desktop.videoMp4);
  }

  // Zero shared/recolored videos: 19 distinct themes => 19 distinct posters & video loops
  assert.equal(desktopPosters.size, 19);
  assert.equal(mobilePosters.size, 19);
  assert.equal(desktopWebms.size, 19);
  assert.equal(desktopMp4s.size, 19);
});

test("Legacy theme aliases (pure-oled, clean-paper, mommy-default) resolve deterministically", () => {
  assert.equal(
    resolveHeroSceneForTheme("pure-oled").themeId,
    migrateThemeKey("pure-oled")
  );
  assert.equal(resolveHeroSceneForTheme("pure-oled").themeId, "midnight-oled");
  assert.equal(resolveHeroSceneForTheme("clean-paper").themeId, "paper-light");
  assert.equal(resolveHeroSceneForTheme("mommy-default").themeId, "atsu-default");
  assert.equal(resolveHeroSceneForTheme("unknown-invalid-theme").themeId, "obsidian");
});

test("All 114 physical poster & video files exist in public/hero-scenes within performance budgets and 0 audio tracks", () => {
  const publicDir = path.resolve(process.cwd(), "public");
  const manifestPath = path.join(publicDir, "hero-scenes", "manifest.json");
  assert.ok(fs.existsSync(manifestPath), "Expected public/hero-scenes/manifest.json to exist");

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.totalThemes, 19);
  assert.equal(manifest.audioIncluded, false);

  for (const themeId of ALL_RESOLVED_THEME_KEYS) {
    const scene = HERO_THEME_SCENES[themeId];
    const mEntry = manifest.scenes[themeId];
    assert.ok(mEntry, `Manifest missing ${themeId}`);
    assert.equal(mEntry.desktop.audioTracks, 0);
    assert.equal(mEntry.mobile.audioTracks, 0);

    for (const [relUrl, maxBytes] of [
      [scene.desktop.posterWebp, 250 * 1024] as const,
      [scene.mobile.posterWebp, 150 * 1024] as const,
      [scene.desktop.videoWebm, 2048 * 1024] as const,
      [scene.desktop.videoMp4, 2048 * 1024] as const,
      [scene.mobile.videoWebm, 800 * 1024] as const,
      [scene.mobile.videoMp4, 800 * 1024] as const,
    ]) {
      const diskPath = path.join(publicDir, relUrl);
      assert.ok(fs.existsSync(diskPath), `Missing generated asset: ${relUrl}`);
      const stat = fs.statSync(diskPath);
      assert.ok(stat.size > 1024, `Asset suspiciously small (${stat.size}B): ${relUrl}`);
      assert.ok(
        stat.size <= maxBytes,
        `Asset exceeds budget (${stat.size}B > ${maxBytes}B): ${relUrl}`
      );
    }
  }
});

test("Seasonal scene scheduling & media URL validation enforce safe boundaries", () => {
  const activeWindow = {
    seasonalSceneThemeId: "christmas-noir" as const,
    seasonalStartsAt: "2026-12-15T00:00:00Z",
    seasonalEndsAt: "2027-01-05T23:59:59Z",
  };
  const insideMs = Date.parse("2026-12-24T12:00:00Z");
  const afterMs = Date.parse("2027-02-01T00:00:00Z");

  assert.equal(isSeasonalSceneScheduleActive(activeWindow, insideMs), true);
  assert.equal(isSeasonalSceneScheduleActive(activeWindow, afterMs), false);

  // Visitor without personal override gets scheduled seasonal scene; personal theme choice keeps their theme
  assert.equal(
    resolveHeroSceneForTheme("obsidian", activeWindow, {
      allowSeasonalOverride: true,
      nowMs: insideMs,
    }).themeId,
    "christmas-noir"
  );
  assert.equal(
    resolveHeroSceneForTheme("murim-jade", activeWindow, {
      allowSeasonalOverride: false,
      nowMs: insideMs,
    }).themeId,
    "murim-jade"
  );

  // Strict media URL validation
  assert.equal(isValidHeroMediaUrl("/hero-scenes/obsidian/poster-desktop.webp", "poster"), true);
  assert.equal(isValidHeroMediaUrl("https://cdn.vnrscans.com/hero/loop.webm", "video"), true);
  assert.equal(isValidHeroMediaUrl("javascript:alert(1)", "poster"), false);
  assert.equal(isValidHeroMediaUrl("http://insecure.example.com/a.webp", "poster"), false);
  assert.equal(isValidHeroMediaUrl("https://pinterest.com/pin/12345/", "poster"), false);
  assert.equal(isValidHeroMediaUrl("/../etc/passwd.webp", "poster"), false);
});
