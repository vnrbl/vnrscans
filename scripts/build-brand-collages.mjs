import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const BRAND_DIR = path.join(ROOT, "public", "brand");
const CHAR_2K = path.join(BRAND_DIR, "characters-2k");
const MANHWA_2K = path.join(BRAND_DIR, "manhwa-2k");

// 100% Pure Korean Manhwa mature heroines — ZERO Manga, ZERO Manhua, ZERO AI.
// Every image is already cached locally in public/brand/{characters-2k,manhwa-2k}/.
const HERO_ROSTER = [
  {
    name: "Cha Hae-In (Solo Leveling)",
    path: path.join(CHAR_2K, "chahaein-2k.png"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Roxana Agriche — Gothic (Roxana)",
    path: path.join(MANHWA_2K, "roxana-alt.jpg"),
    position: "top",
    topCropPct: 0.92,
  },
  {
    name: "Medea Solon (Your Throne)",
    path: path.join(CHAR_2K, "medea-2k.jpg"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Roxana Agriche — Crimson (Roxana)",
    path: path.join(CHAR_2K, "roxana-2k.jpg"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Hayan Park (Unholy Blood)",
    path: path.join(MANHWA_2K, "unholy-blood-v1.jpg"),
    position: "top",
    topCropPct: 0.64, // crop cleanly above bottom title text
  },
  {
    name: "Yoo Sangah (Omniscient Reader)",
    path: path.join(CHAR_2K, "yoosangah-2k.jpg"),
    position: "top",
    topCropPct: 1.0,
  },
];

const FOOTER_ROSTER = [
  {
    name: "Cha Hae-In (Solo Leveling)",
    path: path.join(CHAR_2K, "chahaein-2k.png"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Roxana Agriche — Gothic (Roxana)",
    path: path.join(MANHWA_2K, "roxana-alt.jpg"),
    position: "top",
    topCropPct: 0.92,
  },
  {
    name: "Penelope Eckhart (Villains Are Destined to Die)",
    path: path.join(MANHWA_2K, "marionette-v1.jpg"),
    position: "top",
    topCropPct: 0.62, // cleanly above bottom Korean logo
  },
  {
    name: "Medea Solon (Your Throne)",
    path: path.join(CHAR_2K, "medea-2k.jpg"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Roxana Agriche — Crimson (Roxana)",
    path: path.join(CHAR_2K, "roxana-2k.jpg"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Hayan Park (Unholy Blood)",
    path: path.join(MANHWA_2K, "unholy-blood-v1.jpg"),
    position: "top",
    topCropPct: 0.64,
  },
  {
    name: "Yoo Sangah (Omniscient Reader)",
    path: path.join(CHAR_2K, "yoosangah-2k.jpg"),
    position: "top",
    topCropPct: 1.0,
  },
  {
    name: "Empress Navier (The Remarried Empress)",
    path: path.join(MANHWA_2K, "remarried-empress-v1.jpg"),
    position: "top",
    topCropPct: 0.78,
    sideTrimPct: 0.16, // trim vertical Japanese text margins
  },
];

async function makeDiagonalSlice({
  imgPath,
  canvasWidth,
  canvasHeight,
  topLeftX,
  topRightX,
  slantPx,
  brightness = 1.0,
  saturation = 1.05,
  contrast = 1.06,
  position = "top",
  topCropPct = 1.0,
  sideTrimPct = 0.0,
}) {
  const minX = Math.max(0, Math.floor(Math.min(topLeftX, topLeftX - slantPx)));
  const maxX = Math.min(canvasWidth, Math.ceil(Math.max(topRightX, topRightX - slantPx)));
  const sliceW = Math.max(10, maxX - minX);

  const meta = await sharp(imgPath).metadata();
  const srcW = meta.width || 1000;
  const srcH = meta.height || 1400;

  // Optional clean crop to remove publisher title logos / side text
  let pipeline = sharp(imgPath);
  if (topCropPct < 0.999 || sideTrimPct > 0.001) {
    const left = Math.floor(srcW * sideTrimPct);
    const width = Math.max(100, Math.floor(srcW * (1 - sideTrimPct * 2)));
    const height = Math.max(100, Math.floor(srcH * topCropPct));
    pipeline = pipeline.extract({ left, top: 0, width, height });
  }

  pipeline = pipeline
    .resize(sliceW, canvasHeight, {
      fit: "cover",
      position,
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen({ sigma: 0.75 });

  if (brightness !== 1.0 || saturation !== 1.0) {
    pipeline = pipeline.modulate({ brightness, saturation });
  }
  if (contrast !== 1.0) {
    pipeline = pipeline.linear(contrast, -(128 * (contrast - 1)));
  }

  const resized = await pipeline.png().toBuffer();

  const p1 = `${(topLeftX - minX).toFixed(1)},0`;
  const p2 = `${(topRightX - minX).toFixed(1)},0`;
  const p3 = `${(topRightX - slantPx - minX).toFixed(1)},${canvasHeight}`;
  const p4 = `${(topLeftX - slantPx - minX).toFixed(1)},${canvasHeight}`;

  const maskSvg = Buffer.from(
    `<svg width="${sliceW}" height="${canvasHeight}" xmlns="http://www.w3.org/2000/svg">
      <polygon points="${p1} ${p2} ${p3} ${p4}" fill="#ffffff" />
    </svg>`
  );

  const masked = await sharp(resized)
    .ensureAlpha()
    .composite([{ input: maskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();

  return { input: masked, left: minX, top: 0 };
}

async function buildHeroBanner(characters) {
  const W = 2560;
  const H = 1140;
  const slant = 130;
  const startX = 480;
  const endX = W + slant;
  const step = (endX - startX) / characters.length;
  const overlap = 12;

  const layers = [];
  const dividerLines = [];

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    const tl = startX + i * step - overlap / 2;
    const tr = startX + (i + 1) * step + overlap / 2;
    layers.push(
      await makeDiagonalSlice({
        imgPath: ch.path,
        canvasWidth: W,
        canvasHeight: H,
        topLeftX: tl,
        topRightX: tr,
        slantPx: slant,
        brightness: 0.98,
        saturation: 1.07,
        contrast: 1.07,
        position: ch.position,
        topCropPct: ch.topCropPct,
        sideTrimPct: ch.sideTrimPct || 0,
      })
    );
    if (i > 0) {
      const x1 = tl.toFixed(1);
      const x2 = (tl - slant).toFixed(1);
      dividerLines.push(
        `<line x1="${x1}" y1="0" x2="${x2}" y2="${H}" stroke="#050508" stroke-width="10" />` +
          `<line x1="${x1}" y1="0" x2="${x2}" y2="${H}" stroke="rgba(168,85,247,0.45)" stroke-width="2.5" />`
      );
    }
  }

  const overlaySvg = Buffer.from(
    `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="leftFade" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#050508" stop-opacity="1" />
          <stop offset="17%" stop-color="#050508" stop-opacity="0.96" />
          <stop offset="28%" stop-color="#050508" stop-opacity="0.54" />
          <stop offset="40%" stop-color="#050508" stop-opacity="0.08" />
          <stop offset="100%" stop-color="#050508" stop-opacity="0.02" />
        </linearGradient>
        <linearGradient id="bottomFade" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#050508" stop-opacity="0.22" />
          <stop offset="25%" stop-color="#050508" stop-opacity="0" />
          <stop offset="76%" stop-color="#050508" stop-opacity="0.18" />
          <stop offset="100%" stop-color="#050508" stop-opacity="0.88" />
        </linearGradient>
        <radialGradient id="violetGlow" cx="60%" cy="35%" r="55%">
          <stop offset="0%" stop-color="#a855f7" stop-opacity="0.14" />
          <stop offset="100%" stop-color="#050508" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="crimsonGlow" cx="92%" cy="76%" r="42%">
          <stop offset="0%" stop-color="#e11d48" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#050508" stop-opacity="0" />
        </radialGradient>
      </defs>
      ${dividerLines.join("\n      ")}
      <rect width="${W}" height="${H}" fill="url(#violetGlow)" />
      <rect width="${W}" height="${H}" fill="url(#crimsonGlow)" />
      <rect width="${W}" height="${H}" fill="url(#leftFade)" />
      <rect width="${W}" height="${H}" fill="url(#bottomFade)" />
    </svg>`
  );

  layers.push({ input: overlaySvg, left: 0, top: 0 });
  const outPath = path.join(BRAND_DIR, "mommyscans-hero.jpg");
  await sharp({
    create: { width: W, height: H, channels: 4, background: { r: 5, g: 5, b: 8, alpha: 1 } },
  })
    .composite(layers)
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4", mozjpeg: true })
    .toFile(outPath);

  console.log(`Built ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(0)} KB, ${W}x${H})`);
}

async function buildFooterBg(characters) {
  const W = 2560;
  const H = 1200;
  const slant = 135;
  const startX = -12;
  const endX = W + slant + 12;
  const step = (endX - startX) / characters.length;
  const overlap = 10;

  const layers = [];
  const dividerLines = [];

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    const tl = startX + i * step - overlap / 2;
    const tr = startX + (i + 1) * step + overlap / 2;
    layers.push(
      await makeDiagonalSlice({
        imgPath: ch.path,
        canvasWidth: W,
        canvasHeight: H,
        topLeftX: tl,
        topRightX: tr,
        slantPx: slant,
        brightness: 0.82,
        saturation: 0.96,
        contrast: 1.07,
        position: ch.position,
        topCropPct: ch.topCropPct,
        sideTrimPct: ch.sideTrimPct || 0,
      })
    );
    if (i > 0) {
      const x1 = tl.toFixed(1);
      const x2 = (tl - slant).toFixed(1);
      dividerLines.push(
        `<line x1="${x1}" y1="0" x2="${x2}" y2="${H}" stroke="#050508" stroke-width="8" />` +
          `<line x1="${x1}" y1="0" x2="${x2}" y2="${H}" stroke="rgba(168,85,247,0.32)" stroke-width="2" />`
      );
    }
  }

  const overlaySvg = Buffer.from(
    `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="vShade" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#050508" stop-opacity="0.65" />
          <stop offset="26%" stop-color="#0a0612" stop-opacity="0.18" />
          <stop offset="72%" stop-color="#0a0612" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#050508" stop-opacity="0.86" />
        </linearGradient>
        <linearGradient id="tint" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3b0764" stop-opacity="0.18" />
          <stop offset="50%" stop-color="#050508" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#4c0519" stop-opacity="0.20" />
        </linearGradient>
      </defs>
      ${dividerLines.join("\n      ")}
      <rect width="${W}" height="${H}" fill="url(#tint)" />
      <rect width="${W}" height="${H}" fill="url(#vShade)" />
    </svg>`
  );

  layers.push({ input: overlaySvg, left: 0, top: 0 });
  const outPath = path.join(BRAND_DIR, "mommyscans-footer-bg.jpg");
  await sharp({
    create: { width: W, height: H, channels: 4, background: { r: 5, g: 5, b: 8, alpha: 1 } },
  })
    .composite(layers)
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true })
    .toFile(outPath);

  console.log(`Built ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(0)} KB, ${W}x${H})`);
}

async function main() {
  for (const entry of [...HERO_ROSTER, ...FOOTER_ROSTER]) {
    if (!fs.existsSync(entry.path)) {
      throw new Error(`Missing cached Korean Manhwa file: ${entry.path}`);
    }
  }
  console.log(`Building 100% pure Korean Manhwa 2K hero (${HERO_ROSTER.length}) & footer/BG (${FOOTER_ROSTER.length})...`);
  await buildHeroBanner(HERO_ROSTER);
  await buildFooterBg(FOOTER_ROSTER);
  console.log("Done!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
