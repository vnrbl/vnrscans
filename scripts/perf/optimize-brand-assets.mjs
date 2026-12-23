// Generates responsive, aggressively optimized brand assets into public/brand/opt/
// without modifying or deleting the original source files.
// Run: node scripts/perf/optimize-brand-assets.mjs
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const brandDir = path.resolve("public/brand");
const optDir = path.join(brandDir, "opt");
fs.mkdirSync(optDir, { recursive: true });

async function report(label, outPath) {
  const bytes = fs.statSync(outPath).size;
  console.log(`  ${label.padEnd(42)} ${(bytes / 1024).toFixed(1).padStart(7)} KB`);
}

console.log("Optimizing brand assets -> public/brand/opt/");

// 1. Logo crest (source ~514 KB PNG) -> 96 / 192 / 384 WebP
const crestSrc = path.join(brandDir, "logo-crest.png");
for (const size of [96, 192, 384]) {
  const out = path.join(optDir, `logo-crest-${size}.webp`);
  await sharp(crestSrc)
    .resize(size, size, { fit: "cover" })
    .webp({ quality: size === 96 ? 82 : 84, effort: 6 })
    .toFile(out);
  await report(`logo-crest-${size}.webp`, out);
}

// 2. Christmas snow mountains (source ~621 KB JPG) -> 960 & 1920 AVIF + WebP
const mountainSrc = path.join(brandDir, "christmas-snow-mountains-ai.jpg");
for (const w of [960, 1920]) {
  const outAvif = path.join(optDir, `christmas-snow-mountains-${w}.avif`);
  await sharp(mountainSrc)
    .resize(w, null, { withoutEnlargement: true })
    .avif({ quality: 52, effort: 5 })
    .toFile(outAvif);
  await report(`christmas-snow-mountains-${w}.avif`, outAvif);

  const outWebp = path.join(optDir, `christmas-snow-mountains-${w}.webp`);
  await sharp(mountainSrc)
    .resize(w, null, { withoutEnlargement: true })
    .webp({ quality: 76, effort: 6 })
    .toFile(outWebp);
  await report(`christmas-snow-mountains-${w}.webp`, outWebp);
}

// 3. Footer ambient background (source ~156 KB JPG) -> 960 & 1920 WebP
const footerSrc = path.join(brandDir, "mommyscans-footer-bg.jpg");
for (const w of [960, 1920]) {
  const outWebp = path.join(optDir, `mommyscans-footer-bg-${w}.webp`);
  await sharp(footerSrc)
    .resize(w, null, { withoutEnlargement: true })
    .webp({ quality: 74, effort: 6 })
    .toFile(outWebp);
  await report(`mommyscans-footer-bg-${w}.webp`, outWebp);
}

// 4. Optimize web-app-manifest-192x192.png (palette-quantized PNG)
const manifestSrc = path.resolve("public/web-app-manifest-192x192.png");
if (fs.existsSync(manifestSrc)) {
  const outManifest = path.join(optDir, "web-app-manifest-192x192.png");
  await sharp(manifestSrc)
    .resize(192, 192, { fit: "cover" })
    .png({ palette: true, quality: 85, compressionLevel: 9 })
    .toFile(outManifest);
  await report("web-app-manifest-192x192.png", outManifest);
}

// 5. Extract raster favicons from oversized public/favicon.svg (embeds 101 KB base64 PNG)
const favSvgPath = path.resolve("public/favicon.svg");
if (fs.existsSync(favSvgPath)) {
  const svg = fs.readFileSync(favSvgPath, "utf8");
  const m = svg.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  if (m) {
    const rawPng = Buffer.from(m[1], "base64");
    for (const sz of [32, 48]) {
      const outFav = path.join(optDir, `favicon-${sz}.png`);
      await sharp(rawPng)
        .resize(sz, sz, { fit: "cover" })
        .png({ palette: true, quality: 90, compressionLevel: 9 })
        .toFile(outFav);
      await report(`favicon-${sz}.png`, outFav);
    }
  }
}

console.log("Done.");
