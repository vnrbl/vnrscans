import fs from "node:fs";
import path from "node:path";

// Parse hex to relative luminance (WCAG 2.2)
function parseHex(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b].map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
}

function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA, hexB) {
  const la = luminance(hexA);
  const lb = luminance(hexB);
  if (la === null || lb === null) return 0;
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

async function main() {
  const { SITE_COLOR_THEMES, ALL_RESOLVED_THEME_KEYS } = await import("../../src/config/themes.ts");

  const results = [];
  const failures = [];

  for (const key of ALL_RESOLVED_THEME_KEYS) {
    const t = SITE_COLOR_THEMES[key];
    const checks = {
      fgOnBg: contrastRatio(t.fg, t.bg),
      fgOnSurface: contrastRatio(t.fg, t.surface),
      fgSecondaryOnSurface: contrastRatio(t.fgSecondary, t.surface),
      fgMutedOnSurface: contrastRatio(t.fgMuted, t.surface),
      fgMutedOnBg: contrastRatio(t.fgMuted, t.bg),
      onAccentOnAccent: contrastRatio(t.onAccent, t.accentHex),
      accentTextOnSurface: contrastRatio(t.accentText, t.surface),
      accentTextOnBg: contrastRatio(t.accentText, t.bg),
      successOnSurface: contrastRatio(t.status.success, t.surface),
      infoOnSurface: contrastRatio(t.status.info, t.surface),
      warningOnSurface: contrastRatio(t.status.warning, t.surface),
      dangerOnSurface: contrastRatio(t.status.danger, t.surface),
    };

    const rowFailures = [];
    for (const [metric, ratio] of Object.entries(checks)) {
      if (ratio < 4.5) {
        rowFailures.push(`${metric}=${ratio}:1 (<4.5:1)`);
      }
    }

    if (rowFailures.length > 0) {
      failures.push({ key, label: t.label, rowFailures });
    }

    results.push({
      key,
      label: t.label,
      group: t.group,
      mode: t.mode,
      checks,
      passAA: rowFailures.length === 0,
    });
  }

  fs.mkdirSync(path.resolve("docs/ui"), { recursive: true });
  fs.writeFileSync(path.resolve("docs/ui/theme-contrast.json"), JSON.stringify(results, null, 2));

  // Export W3C DTCG tokens for Figma Tokens Studio / handoff
  const tokenDir = path.resolve("design/tokens");
  fs.mkdirSync(tokenDir, { recursive: true });

  const themesExport = {
    $schema: "https://design-tokens.github.io/community-group/format/",
    $description: "MommyScans 18-Theme Collection (10 curated + 8 preserved classic) with WCAG 2.2 AA contrast audit.",
    modes: Object.fromEntries(
      ALL_RESOLVED_THEME_KEYS.map((key) => {
        const t = SITE_COLOR_THEMES[key];
        const c = results.find((r) => r.key === key).checks;
        return [
          key,
          {
            label: t.label,
            group: t.group,
            mode: t.mode,
            color: {
              canvas: { $value: t.bg, $type: "color" },
              surface: { $value: t.surface, $type: "color" },
              surfaceElevated: { $value: t.surfaceElevated, $type: "color" },
              surface3: { $value: t.surface3, $type: "color" },
              sidebar: { $value: t.sidebar, $type: "color" },
              border: { $value: t.border, $type: "color" },
              divider: { $value: t.divider, $type: "color" },
              textPrimary: { $value: t.fg, $type: "color" },
              textSecondary: { $value: t.fgSecondary, $type: "color" },
              textMuted: { $value: t.fgMuted, $type: "color" },
              accent: { $value: t.accentHex, $type: "color" },
              accentText: { $value: t.accentText, $type: "color" },
              onAccent: { $value: t.onAccent, $type: "color" },
              secondary: { $value: t.secondaryHex, $type: "color" },
              highlight: { $value: t.highlightHex, $type: "color" },
              success: { $value: t.status.success, $type: "color" },
              info: { $value: t.status.info, $type: "color" },
              warning: { $value: t.status.warning, $type: "color" },
              danger: { $value: t.status.danger, $type: "color" },
            },
            wcagAA: c,
          },
        ];
      })
    ),
  };
  fs.writeFileSync(path.join(tokenDir, "themes.tokens.json"), JSON.stringify(themesExport, null, 2));

  console.log(`THEME_CONTRAST: checked=${results.length} passed=${results.length - failures.length} failed=${failures.length}`);
  if (failures.length > 0) {
    for (const f of failures) {
      console.log(`FAIL ${f.key}: ${f.rowFailures.join(", ")}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
