import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { ALL_RESOLVED_THEME_KEYS } from "../../src/config/themes";
import {
  SEMANTIC_TYPE_SCALE,
  THEME_TYPOGRAPHY_PROFILES,
  getAllThemeTypographyProfiles,
  getThemeTypographyProfile,
} from "../../src/config/typography";

const ROOT = process.cwd();

test("all 24 canonical ResolvedThemeKey themes have coordinated typography profiles and valid WOFF2 binaries", () => {
  assert.equal(ALL_RESOLVED_THEME_KEYS.length, 24, "Expected 24 canonical themes (19 + 5 Winter Knit)");
  const profiles = getAllThemeTypographyProfiles();
  assert.equal(profiles.length, 24);

  for (const themeKey of ALL_RESOLVED_THEME_KEYS) {
    const profile = THEME_TYPOGRAPHY_PROFILES[themeKey];
    assert.ok(profile, `Missing typography profile for theme ${themeKey}`);
    assert.equal(profile.themeId, themeKey);
    assert.ok(profile.displayLabel.length > 0);
    assert.equal(profile.bodyLabel, "Inter");
    assert.equal(profile.monoLabel, "JetBrains Mono");
    assert.ok(
      profile.displayScale >= 0.85 && profile.displayScale <= 1.15,
      `Out-of-range displayScale ${profile.displayScale} for ${themeKey}`
    );
    assert.ok(
      profile.heroWeight >= 500 && profile.heroWeight <= 800,
      `Unexpected heroWeight ${profile.heroWeight} for ${themeKey}`
    );

    const woffPath = path.join(ROOT, "public", profile.primaryDisplayWoff2.replace(/^\//, ""));
    assert.ok(fs.existsSync(woffPath), `Missing self-hosted WOFF2 ${woffPath} for ${themeKey}`);
    const magic = fs.readFileSync(woffPath).subarray(0, 4).toString("ascii");
    assert.equal(magic, "wOF2", `Invalid WOFF2 magic header in ${woffPath}`);
  }

  for (const coreFont of [
    "public/fonts/inter-300-800-latin.woff2",
    "public/fonts/jetbrains-mono-400-700-latin.woff2",
  ]) {
    const full = path.join(ROOT, coreFont);
    assert.ok(fs.existsSync(full), `Missing core font ${coreFont}`);
    assert.equal(fs.readFileSync(full).subarray(0, 4).toString("ascii"), "wOF2");
  }
});

test("cyber themes reserve JetBrains Mono for numerals/accents and use Space Grotesk for headings", () => {
  for (const cyberKey of ["tokyo-night", "midnight-cyan", "nord-frost"] as const) {
    const profile = getThemeTypographyProfile(cyberKey);
    assert.equal(profile.displayLabel, "Space Grotesk");
    assert.ok(!profile.displayStack.startsWith("'JetBrains Mono'"));
    assert.ok(profile.monoStack.includes("JetBrains Mono"));
  }
});

test("semantic responsive type scale uses rem + clamp(), satisfies WCAG 1.4.4 (max <= 2.5x min), and matches target px ranges", () => {
  assert.equal(SEMANTIC_TYPE_SCALE.length, 12);

  const expectedBoundsPx: Record<string, { minLo: number; minHi: number; maxLo: number; maxHi: number }> = {
    hero: { minLo: 24, minHi: 32, maxLo: 40, maxHi: 52 },
    "page-title": { minLo: 20, minHi: 26, maxLo: 26, maxHi: 32 },
    section: { minLo: 17, minHi: 21, maxLo: 20, maxHi: 24 },
    subheading: { minLo: 14, minHi: 17, maxLo: 17, maxHi: 20 },
    "series-title": { minLo: 20, minHi: 25, maxLo: 28, maxHi: 34 },
    "card-title": { minLo: 12.5, minHi: 14.5, maxLo: 13.5, maxHi: 15 },
    body: { minLo: 13, minHi: 14.5, maxLo: 14, maxHi: 15.5 },
    control: { minLo: 12.5, minHi: 14.5, maxLo: 13.5, maxHi: 15 },
    chapter: { minLo: 12, minHi: 13.5, maxLo: 13, maxHi: 14.5 },
    meta: { minLo: 11, minHi: 12.5, maxLo: 11.5, maxHi: 13 },
    novel: { minLo: 15.5, minHi: 19, maxLo: 18, maxHi: 21 },
    stat: { minLo: 17, minHi: 22, maxLo: 24, maxHi: 30 },
  };

  for (const token of SEMANTIC_TYPE_SCALE) {
    assert.match(token.clampCss, /^clamp\([0-9.]+rem,\s*[0-9.]+rem\s*\+\s*[0-9.]+vw,\s*[0-9.]+rem\)$/);
    assert.ok(
      token.maxRem <= token.minRem * 2.5,
      `Token ${token.id} exceeds 2.5x fluid ratio (${token.minRem}rem -> ${token.maxRem}rem)`
    );

    const minPx = token.minRem * 16;
    const maxPx = token.maxRem * 16;
    const bounds = expectedBoundsPx[token.id];
    assert.ok(bounds, `Unexpected token id ${token.id}`);
    assert.ok(
      minPx >= bounds.minLo && minPx <= bounds.minHi,
      `Token ${token.id} minPx=${minPx} outside [${bounds.minLo}, ${bounds.minHi}]`
    );
    assert.ok(
      maxPx >= bounds.maxLo && maxPx <= bounds.maxHi,
      `Token ${token.id} maxPx=${maxPx} outside [${bounds.maxLo}, ${bounds.maxHi}]`
    );
  }
});

test("engineering invariants: no global h1-h6 font-weight !important, no next/font/google in layout, OS text-scale meta present, metric-matched fallbacks defined", () => {
  const stylesCss = fs.readFileSync(path.join(ROOT, "src/styles.css"), "utf8");
  assert.ok(
    !stylesCss.includes("font-weight: 700 !important"),
    "Global font-weight: 700 !important lock must remain removed from src/styles.css"
  );
  for (const semanticFontVar of [
    "--font-type-display",
    "--font-type-ui",
    "--font-type-numeric",
    "--font-type-reading",
  ]) {
    assert.ok(
      stylesCss.includes(semanticFontVar),
      `Expected semantic typography token ${semanticFontVar} in src/styles.css`
    );
  }
  const obsidianProfile = getThemeTypographyProfile("obsidian");
  assert.ok(
    obsidianProfile.bodyStack.includes("Noto Sans") ||
      obsidianProfile.bodyStack.includes("Malgun Gothic"),
    "Expected CJK sans fallback in bodyStack"
  );

  const layoutTsx = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
  assert.ok(
    !layoutTsx.includes("next/font/google"),
    "Unconditional next/font/google preloads must remain removed from src/app/layout.tsx"
  );
  assert.ok(
    layoutTsx.includes('name="text-scale"') && layoutTsx.includes('content="scale"'),
    "Expected <meta name=\"text-scale\" content=\"scale\" /> in src/app/layout.tsx"
  );

  const fontsCss = fs.readFileSync(path.join(ROOT, "src/styles/fonts.css"), "utf8");
  assert.ok(fontsCss.includes("size-adjust:"));
  assert.ok(fontsCss.includes("ascent-override:"));
  assert.ok(fontsCss.includes("descent-override:"));

  const licensesMd = fs.readFileSync(path.join(ROOT, "public/fonts/LICENSES.md"), "utf8");
  assert.ok(licensesMd.includes("SIL Open Font License") || licensesMd.includes("OFL"));
});
