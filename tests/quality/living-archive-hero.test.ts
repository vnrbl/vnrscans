import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ALL_RESOLVED_THEME_KEYS, migrateThemeKey } from "../../src/config/themes";
import {
  HERO_THEME_SCENES,
  classifySplineSceneUrl,
  getAllHeroThemeScenes,
  getHero3DProfileForTheme,
  isSeasonalSceneScheduleActive,
  isValidHeroMediaUrl,
  isValidSplineSceneUrl,
  resolveHeroSceneForTheme,
} from "../../src/config/hero-scenes";

test("Every single ResolvedThemeKey (all 24 themes) maps to its own distinct poster and video loop", () => {
  assert.equal(ALL_RESOLVED_THEME_KEYS.length, 24);
  const all = getAllHeroThemeScenes();
  assert.equal(all.length, 24);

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

  // Zero shared/recolored videos: 24 distinct themes => 24 distinct posters & video loops
  assert.equal(desktopPosters.size, 24);
  assert.equal(mobilePosters.size, 24);
  assert.equal(desktopWebms.size, 24);
  assert.equal(desktopMp4s.size, 24);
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

test("All 144 physical poster & video files exist in public/hero-scenes within performance budgets and 0 audio tracks", () => {
  const publicDir = path.resolve(process.cwd(), "public");
  const manifestPath = path.join(publicDir, "hero-scenes", "manifest.json");
  assert.ok(fs.existsSync(manifestPath), "Expected public/hero-scenes/manifest.json to exist");

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.totalThemes, 24);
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

test("Every single ResolvedThemeKey maps to a valid Three.js 3D profile across all 5 sculptural archetypes", () => {
  const archetypes = new Set<string>();
  const driftModes = new Set<string>();

  for (const themeId of ALL_RESOLVED_THEME_KEYS) {
    const profile = getHero3DProfileForTheme(themeId);
    assert.equal(profile.themeId, themeId);
    assert.match(profile.coreHex, /^#[0-9a-fA-F]{6}$/);
    assert.match(profile.coreEmissiveHex, /^#[0-9a-fA-F]{6}$/);
    assert.match(profile.ringPrimaryHex, /^#[0-9a-fA-F]{6}$/);
    assert.match(profile.ringSecondaryHex, /^#[0-9a-fA-F]{6}$/);
    assert.match(profile.folioSlabHex, /^#[0-9a-fA-F]{6}$/);
    assert.match(profile.folioEdgeHex, /^#[0-9a-fA-F]{6}$/);
    assert.ok(profile.ringSpeed > 0.5 && profile.ringSpeed < 2.0);
    archetypes.add(profile.archetype);
    driftModes.add(profile.driftMode);
  }

  assert.equal(archetypes.size, 5);
  assert.equal(driftModes.size, 5);
});

test("Spline.design scene URL validator strictly permits official HTTPS Spline endpoints and safe local assets", () => {
  assert.deepEqual(
    classifySplineSceneUrl("https://prod.spline.design/6Wq1Q7YGyM-iab9i/scene.splinecode"),
    {
      kind: "splinecode",
      url: "https://prod.spline.design/6Wq1Q7YGyM-iab9i/scene.splinecode",
    }
  );
  assert.deepEqual(
    classifySplineSceneUrl("https://my.spline.design/livingarchive-abc123/"),
    {
      kind: "embed",
      url: "https://my.spline.design/livingarchive-abc123/",
    }
  );
  assert.deepEqual(
    classifySplineSceneUrl("/hero-scenes/obsidian/archive.splinecode"),
    {
      kind: "splinecode",
      url: "/hero-scenes/obsidian/archive.splinecode",
    }
  );

  assert.equal(isValidSplineSceneUrl("javascript:alert(1)"), false);
  assert.equal(isValidSplineSceneUrl("http://prod.spline.design/abc/scene.splinecode"), false);
  assert.equal(isValidSplineSceneUrl("https://evil.example.com/scene.splinecode"), false);
  assert.equal(isValidSplineSceneUrl("/../secret.splinecode"), false);
});
