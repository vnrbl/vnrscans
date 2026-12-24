import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  ALL_RESOLVED_THEME_KEYS,
  CURATED_THEME_KEYS,
  KNIT_THEME_KEYS,
  LEGACY_THEME_KEYS,
  SITE_COLOR_THEMES,
  getAllKnitThemes,
  getThemeStyleFamily,
  isKnitThemeKey,
  migrateThemeKey,
} from "../../src/config/themes";

const ROOT = process.cwd();

function relLum(hex: string): number {
  const clean = hex.replace("#", "");
  const rgb = [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function wcagContrast(a: string, b: string): number {
  const l1 = relLum(a);
  const l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test("Knit Theme Collection registers 5 independent selectable themes while preserving all 19 existing themes", () => {
  assert.deepEqual(KNIT_THEME_KEYS, [
    "red-knit",
    "pine-knit",
    "navy-knit",
    "nordic-knit",
    "cream-knit",
  ]);
  assert.equal(CURATED_THEME_KEYS.length, 10);
  assert.equal(LEGACY_THEME_KEYS.length, 9);
  assert.equal(ALL_RESOLVED_THEME_KEYS.length, 24);
  assert.equal(getAllKnitThemes().length, 5);

  for (const key of KNIT_THEME_KEYS) {
    assert.equal(isKnitThemeKey(key), true);
    assert.equal(migrateThemeKey(key), key);
    assert.equal(getThemeStyleFamily(key), "knit");
    assert.ok(!key.startsWith("christmas-"), "Knit themes must stay separate from Christmas themes");
    const def = SITE_COLOR_THEMES[key];
    assert.equal(def.group, "knit");
    assert.ok(def.knitPreview, `Missing knitPreview swatch definition for ${key}`);
  }

  assert.equal(SITE_COLOR_THEMES["cream-knit"].mode, "light");
  assert.equal(SITE_COLOR_THEMES["red-knit"].mode, "dark");
  assert.equal(SITE_COLOR_THEMES["pine-knit"].mode, "dark");
  assert.equal(SITE_COLOR_THEMES["navy-knit"].mode, "dark");
  assert.equal(SITE_COLOR_THEMES["nordic-knit"].mode, "dark");
});

test("All 5 Knit themes satisfy WCAG 2.2 AA contrast (>= 4.5:1) for body, secondary, muted, and stitched patch text", () => {
  for (const key of KNIT_THEME_KEYS) {
    const t = SITE_COLOR_THEMES[key];
    const fgRatio = wcagContrast(t.fg, t.surface);
    const secRatio = wcagContrast(t.fgSecondary, t.surface);
    const mutedRatio = wcagContrast(t.fgMuted, t.surface);
    const patchRatio = wcagContrast(t.onAccent, t.accentHex);

    assert.ok(fgRatio >= 7.0, `${key} primary fg contrast ${fgRatio.toFixed(2)} < 7.0`);
    assert.ok(secRatio >= 4.5, `${key} secondary fg contrast ${secRatio.toFixed(2)} < 4.5`);
    assert.ok(mutedRatio >= 4.5, `${key} muted fg contrast ${mutedRatio.toFixed(2)} < 4.5`);
    assert.ok(patchRatio >= 4.5, `${key} button patch contrast ${patchRatio.toFixed(2)} < 4.5`);
  }
});

test("All 5 Knit textile asset sets exist on disk with 5 genuinely distinct jacquard charts (zero recolored duplicates)", () => {
  const svgHashes = new Set<string>();
  const webpHashes = new Set<string>();

  for (const key of KNIT_THEME_KEYS) {
    const dir = path.join(ROOT, "public", "textures", "knit", key);
    for (const file of [
      "fine-stitch.svg",
      "cable-rib.svg",
      "woven-trim.svg",
      "jacquard-band.svg",
      "jacquard-band.webp",
    ]) {
      const full = path.join(dir, file);
      assert.ok(fs.existsSync(full), `Missing textile asset ${full}`);
      const stat = fs.statSync(full);
      assert.ok(stat.size > 200, `Empty textile asset ${full}`);
      assert.ok(stat.size < 200 * 1024, `Oversized textile asset ${full}: ${stat.size}B`);
    }

    const svgBuf = fs.readFileSync(path.join(dir, "jacquard-band.svg"));
    const webpBuf = fs.readFileSync(path.join(dir, "jacquard-band.webp"));
    // Normalize out hex colors from SVG to prove the geometric stitch paths themselves differ across all 5 themes!
    const geometryOnly = svgBuf
      .toString("utf8")
      .replace(/#[0-9a-fA-F]{6}/g, "#000000")
      .replace(/bgv-[a-z-]+/g, "bgv");
    svgHashes.add(crypto.createHash("sha256").update(geometryOnly).digest("hex"));
    webpHashes.add(crypto.createHash("sha256").update(webpBuf).digest("hex"));
  }

  assert.equal(
    svgHashes.size,
    5,
    "Expected 5 genuinely distinct jacquard stitch geometries, not 1 pattern tinted 5 colors"
  );
  assert.equal(webpHashes.size, 5);
});

test("KnitSurface CSS strictly isolates Enterprise Admin Studio and comic/avatar artwork", () => {
  const css = fs.readFileSync(path.join(ROOT, "src/styles/knit-theme.css"), "utf8");
  assert.ok(
    css.includes('html:not([data-admin-workspace="true"])[data-knit-theme="true"]'),
    "Expected admin.vnrscans.com exclusion guard on Knit theme rules"
  );
  assert.ok(
    css.includes(".reader-page-container img") && css.includes("background-image: none !important"),
    "Expected strict comic panel artwork isolation"
  );
  assert.ok(
    css.includes("pointer-events: none"),
    "Decorative woven trims must keep pointer-events: none"
  );
  assert.ok(
    css.includes('html:not([data-admin-workspace="true"])[data-knit-theme="true"]::before') &&
      css.includes("position: fixed"),
    "Outer Knit sweater background must stay pinned on a fixed viewport layer (never scroll with page)"
  );
});
