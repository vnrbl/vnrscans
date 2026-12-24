import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Downloads official SIL-OFL / Apache-2.0 licensed WOFF2 subsets (latin + latin-ext)
 * into public/fonts/, verifies authentic wOF2 magic bytes, and generates
 * src/styles/fonts.css with metric-matched local fallback @font-face descriptors
 * (size-adjust, ascent-override, descent-override) so zero third-party font
 * connections occur at runtime and failed/slow font downloads cause 0 CLS.
 */

const FONTS_DIR = path.resolve("public/fonts");
const CSS_OUT = path.resolve("src/styles/fonts.css");
fs.mkdirSync(FONTS_DIR, { recursive: true });
fs.mkdirSync(path.dirname(CSS_OUT), { recursive: true });

const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

const FONT_SPECS = [
  {
    slug: "inter",
    family: "Inter",
    googleQuery: "Inter:wght@300..800",
    license: "SIL Open Font License 1.1 (Rasmus Andersson)",
    fallback: {
      name: "Inter Fallback",
      local: ["Segoe UI", "Arial", "Helvetica Neue"],
      sizeAdjust: "107.0%",
      ascentOverride: "90.2%",
      descentOverride: "22.4%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "jetbrains-mono",
    family: "JetBrains Mono",
    googleQuery: "JetBrains+Mono:wght@400..700",
    license: "SIL Open Font License 1.1 (JetBrains s.r.o.)",
    fallback: {
      name: "JetBrains Mono Fallback",
      local: ["Consolas", "Courier New"],
      sizeAdjust: "103.5%",
      ascentOverride: "98.0%",
      descentOverride: "28.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "barlow-condensed",
    family: "Barlow Condensed",
    googleQuery: "Barlow+Condensed:wght@500;600;700",
    license: "SIL Open Font License 1.1 (Jeremy Tribby)",
    fallback: {
      name: "Barlow Condensed Fallback",
      local: ["Arial Narrow", "Arial"],
      sizeAdjust: "84.5%",
      ascentOverride: "112.0%",
      descentOverride: "24.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "cinzel",
    family: "Cinzel",
    googleQuery: "Cinzel:wght@400..800",
    license: "SIL Open Font License 1.1 (Natanael Gama)",
    fallback: {
      name: "Cinzel Fallback",
      local: ["Times New Roman", "Georgia"],
      sizeAdjust: "108.5%",
      ascentOverride: "94.0%",
      descentOverride: "25.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "cormorant-garamond",
    family: "Cormorant Garamond",
    googleQuery: "Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500",
    license: "SIL Open Font License 1.1 (Christian Thalmann / Catharsis Fonts)",
    fallback: {
      name: "Cormorant Fallback",
      local: ["Georgia", "Times New Roman"],
      sizeAdjust: "89.0%",
      ascentOverride: "104.0%",
      descentOverride: "29.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "source-serif-4",
    family: "Source Serif 4",
    googleQuery: "Source+Serif+4:opsz,wght@8..60,400..700",
    license: "SIL Open Font License 1.1 (Adobe Systems Incorporated)",
    fallback: {
      name: "Source Serif Fallback",
      local: ["Georgia", "Times New Roman"],
      sizeAdjust: "98.5%",
      ascentOverride: "96.0%",
      descentOverride: "27.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "lora",
    family: "Lora",
    googleQuery: "Lora:ital,wght@0,400..700;1,400..600",
    license: "SIL Open Font License 1.1 (Cyreal)",
    fallback: {
      name: "Lora Fallback",
      local: ["Georgia", "Times New Roman"],
      sizeAdjust: "102.0%",
      ascentOverride: "95.0%",
      descentOverride: "26.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "noto-serif",
    family: "Noto Serif",
    googleQuery: "Noto+Serif:wght@400..700",
    license: "SIL Open Font License 1.1 (Google Noto Project)",
    fallback: {
      name: "Noto Serif Fallback",
      local: ["Georgia", "Times New Roman"],
      sizeAdjust: "103.5%",
      ascentOverride: "98.0%",
      descentOverride: "27.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "fraunces",
    family: "Fraunces",
    googleQuery: "Fraunces:opsz,wght@9..144,400..700",
    license: "SIL Open Font License 1.1 (Undercase Type)",
    fallback: {
      name: "Fraunces Fallback",
      local: ["Georgia", "Times New Roman"],
      sizeAdjust: "99.0%",
      ascentOverride: "97.0%",
      descentOverride: "26.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "space-grotesk",
    family: "Space Grotesk",
    googleQuery: "Space+Grotesk:wght@400..700",
    license: "SIL Open Font License 1.1 (Florian Karsten)",
    fallback: {
      name: "Space Grotesk Fallback",
      local: ["Segoe UI", "Arial"],
      sizeAdjust: "101.5%",
      ascentOverride: "96.0%",
      descentOverride: "25.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "manrope",
    family: "Manrope",
    googleQuery: "Manrope:wght@400..800",
    license: "SIL Open Font License 1.1 (Mikhail Sharanda)",
    fallback: {
      name: "Manrope Fallback",
      local: ["Segoe UI", "Arial"],
      sizeAdjust: "103.0%",
      ascentOverride: "98.0%",
      descentOverride: "26.0%",
      lineGapOverride: "0.0%",
    },
  },
  {
    slug: "roboto",
    family: "Roboto",
    googleQuery: "Roboto:wght@400..700",
    license: "Apache License 2.0 / SIL Open Font License 1.1 (Christian Robertson / Google)",
    fallback: {
      name: "Roboto Fallback",
      local: ["Segoe UI", "Arial"],
      sizeAdjust: "100.0%",
      ascentOverride: "93.0%",
      descentOverride: "24.0%",
      lineGapOverride: "0.0%",
    },
  },
];

const ALLOWED_SUBSETS = new Set(["latin", "latin-ext"]);

async function fetchText(url) {
  const res = await fetch(url, { headers: { "User-Agent": CHROME_UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return await res.text();
}

async function fetchBytes(url) {
  const res = await fetch(url, { headers: { "User-Agent": CHROME_UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const cssBlocks = [
    "/*",
    " * Self-Hosted SIL-OFL / Apache-2.0 WOFF2 Font Registry (MommyScans Editorial Typography)",
    " * Generated deterministically by scripts/fetch-self-hosted-fonts.mjs.",
    " * Note: Browsers lazily fetch @font-face WOFF2 files ONLY when active DOM elements",
    " * match both font-family and unicode-range — ensuring only the active theme's",
    " * display & UI fonts ever download.",
    " */",
    "",
  ];

  const licenseRows = [
    "# Self-Hosted Web Font Licenses & Provenance (`public/fonts/`)",
    "",
    "All font binaries in this directory are open-source, self-hosted WOFF2 files served directly from MommyScans static assets (`Cache-Control: public, max-age=31536000, immutable`) with zero runtime requests to third-party font CDNs.",
    "",
    "| Family | Files | License |",
    "| :--- | :--- | :--- |",
  ];

  let totalFiles = 0;
  let totalBytes = 0;

  for (const spec of FONT_SPECS) {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${spec.googleQuery}&display=swap`;
    const rawCss = await fetchText(cssUrl);

    // Match /* subset */ followed by @font-face { ... }
    const blockRegex = /\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/gi;
    let match;
    const savedFiles = [];

    while ((match = blockRegex.exec(rawCss)) !== null) {
      const subset = match[1].trim().toLowerCase();
      if (!ALLOWED_SUBSETS.has(subset)) continue;

      const body = match[2];
      const styleMatch = body.match(/font-style:\s*([^;]+);/i);
      const weightMatch = body.match(/font-weight:\s*([^;]+);/i);
      const srcMatch = body.match(/src:\s*url\((https:\/\/[^)]+\.woff2)\)/i);
      const rangeMatch = body.match(/unicode-range:\s*([^;]+);/i);

      if (!srcMatch) continue;
      const fontStyle = styleMatch ? styleMatch[1].trim() : "normal";
      const fontWeight = weightMatch ? weightMatch[1].trim() : "400";
      const remoteUrl = srcMatch[1].trim();
      const unicodeRange = rangeMatch ? rangeMatch[1].trim() : "";

      const weightSlug = fontWeight.replace(/\s+/g, "-");
      const styleSuffix = fontStyle === "italic" ? "-italic" : "";
      const fileName = `${spec.slug}-${weightSlug}${styleSuffix}-${subset}.woff2`;
      const diskPath = path.join(FONTS_DIR, fileName);

      const buf = await fetchBytes(remoteUrl);
      const magic = buf.subarray(0, 4).toString("ascii");
      if (magic !== "wOF2") {
        throw new Error(`Invalid WOFF2 magic bytes (${magic}) for ${fileName}`);
      }
      fs.writeFileSync(diskPath, buf);
      const sha = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);

      savedFiles.push(`${fileName} (${(buf.length / 1024).toFixed(1)} KB, sha256:${sha})`);
      totalFiles++;
      totalBytes += buf.length;

      cssBlocks.push(`/* ${spec.family} — ${subset} (${fontStyle} ${fontWeight}) */`);
      cssBlocks.push(`@font-face {`);
      cssBlocks.push(`  font-family: '${spec.family}';`);
      cssBlocks.push(`  font-style: ${fontStyle};`);
      cssBlocks.push(`  font-weight: ${fontWeight};`);
      cssBlocks.push(`  font-display: swap;`);
      cssBlocks.push(`  src: url('/fonts/${fileName}') format('woff2');`);
      if (unicodeRange) {
        cssBlocks.push(`  unicode-range: ${unicodeRange};`);
      }
      cssBlocks.push(`}`);
      cssBlocks.push("");
    }

    // Add metric-matched local fallback @font-face to eliminate swap CLS
    const fb = spec.fallback;
    const localSrc = fb.local.map((n) => `local('${n}')`).join(", ");
    cssBlocks.push(`/* Metric-matched fallback for ${spec.family} (0 CLS on slow/blocked network) */`);
    cssBlocks.push(`@font-face {`);
    cssBlocks.push(`  font-family: '${fb.name}';`);
    cssBlocks.push(`  src: ${localSrc};`);
    cssBlocks.push(`  size-adjust: ${fb.sizeAdjust};`);
    cssBlocks.push(`  ascent-override: ${fb.ascentOverride};`);
    cssBlocks.push(`  descent-override: ${fb.descentOverride};`);
    cssBlocks.push(`  line-gap-override: ${fb.lineGapOverride};`);
    cssBlocks.push(`}`);
    cssBlocks.push("");

    licenseRows.push(`| **${spec.family}** | ${savedFiles.join(", ")} | ${spec.license} |`);
    console.log(`[Fonts] Self-hosted ${spec.family}: ${savedFiles.length} WOFF2 subsets`);
  }

  fs.writeFileSync(CSS_OUT, cssBlocks.join("\n"), "utf8");
  fs.writeFileSync(path.join(FONTS_DIR, "LICENSES.md"), licenseRows.join("\n") + "\n", "utf8");
  console.log(
    `[Fonts] Complete: ${totalFiles} self-hosted WOFF2 files (${(totalBytes / 1024).toFixed(1)} KB total across all 12 families; active theme loads only 2-3 files)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
