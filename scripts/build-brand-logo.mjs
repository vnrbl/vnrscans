import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const BRAND_DIR = path.join(ROOT, "public", "brand");
const PUBLIC_DIR = path.join(ROOT, "public");
const SOURCE = path.join(BRAND_DIR, "logo-source.jpg");

/**
 * Builds a valid multi-size ICO file wrapping PNG buffers (16/32/48px).
 * Supported natively by all modern desktop & mobile browsers.
 */
function buildIcoFromPngs(entries) {
  // Header: 6 bytes
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bit count
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error(`Missing source logo at ${SOURCE}`);
  }

  // 1. Tightly trim excess matte-black margins around the Empress Crest + flowing hair + petals
  const trimmed = await sharp(SOURCE)
    .trim({ threshold: 20 })
    .toBuffer();

  const meta = await sharp(trimmed).metadata();
  console.log(`Trimmed crest bounds: ${meta.width}x${meta.height}`);

  // 2. Enhance crispness & violet/crimson contrast so it reads clearly at 16px up to 512px
  const resized = await sharp(trimmed)
    .resize(488, 488, {
      fit: "contain",
      background: { r: 6, g: 6, b: 10, alpha: 1 },
      kernel: sharp.kernel.lanczos3,
    })
    .modulate({ brightness: 1.07, saturation: 1.16 })
    .linear(1.08, -(128 * 0.08))
    .sharpen({ sigma: 0.9 })
    .ensureAlpha()
    .png()
    .toBuffer();

  // 3. Apply a clean regular-hexagon clip mask so the outer corners are 100% transparent
  // while keeping the rich obsidian interior, flowing hair, and crescent glow completely intact!
  const hexMaskSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <polygon points="256,14 468,136 468,376 256,498 44,376 44,136" fill="#ffffff" />
    </svg>`
  );

  // Subtle glow edge ring hugging the hexagon
  const hexRimSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="hexRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#c084fc" stop-opacity="0.7" />
          <stop offset="55%" stop-color="#a855f7" stop-opacity="0.3" />
          <stop offset="100%" stop-color="#e11d48" stop-opacity="0.65" />
        </linearGradient>
      </defs>
      <polygon points="256,14 468,136 468,376 256,498 44,376 44,136" fill="none" stroke="url(#hexRim)" stroke-width="6" />
    </svg>`
  );

  const centered512 = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 6, g: 6, b: 10, alpha: 1 },
    },
  })
    .composite([{ input: resized, gravity: "center" }])
    .png()
    .toBuffer();

  const maskedHex = await sharp(centered512)
    .ensureAlpha()
    .composite([{ input: hexMaskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();

  // Center onto 512x512 transparent canvas with crisp rim accent
  const crestPath = path.join(BRAND_DIR, "logo-crest.png");
  const crestBuf = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: maskedHex, left: 0, top: 0 },
      { input: hexRimSvg, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
  fs.writeFileSync(crestPath, crestBuf);
  console.log(`Built ${crestPath} (${(crestBuf.length / 1024).toFixed(1)} KB)`);

  // 4. Rounded-square Obsidian App Icon / Browser Tab Badge (512x512)
  const badgeBgSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="g" cx="50%" cy="46%" r="55%">
          <stop offset="0%" stop-color="#2e1065" stop-opacity="0.72" />
          <stop offset="62%" stop-color="#09070f" stop-opacity="1" />
          <stop offset="100%" stop-color="#050508" stop-opacity="1" />
        </radialGradient>
        <linearGradient id="rim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#c084fc" stop-opacity="0.85" />
          <stop offset="50%" stop-color="#a855f7" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#e11d48" stop-opacity="0.7" />
        </linearGradient>
      </defs>
      <rect x="8" y="8" width="496" height="496" rx="108" fill="url(#g)" stroke="url(#rim)" stroke-width="10" />
    </svg>`
  );

  // Scale crest generously (452px) inside badge so it pops vividly in tiny 16x16/32x32 tabs
  const badgeCrest = await sharp(crestBuf)
    .resize(458, 458, { fit: "contain", kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.7 })
    .toBuffer();

  const badgeBuf = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: badgeBgSvg, left: 0, top: 0 },
      { input: badgeCrest, gravity: "center" },
    ])
    .png()
    .toBuffer();

  const badgePath = path.join(BRAND_DIR, "logo-crest-badge.png");
  fs.writeFileSync(badgePath, badgeBuf);
  console.log(`Built ${badgePath} (${(badgeBuf.length / 1024).toFixed(1)} KB)`);

  // 5. Generate full Favicon & PWA icon suite
  const writeResized = async (size, outFile) => {
    const out = await sharp(badgeBuf)
      .resize(size, size, { kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: size <= 48 ? 1.1 : 0.6 })
      .png({ compressionLevel: 9 })
      .toBuffer();
    fs.writeFileSync(path.join(PUBLIC_DIR, outFile), out);
    console.log(`Built public/${outFile} (${size}x${size}, ${(out.length / 1024).toFixed(1)} KB)`);
    return out;
  };

  const png16 = await sharp(badgeBuf)
    .resize(16, 16, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 1.2 })
    .png()
    .toBuffer();
  const png32 = await writeResized(32, "favicon-32x32.png");
  const png48 = await sharp(badgeBuf)
    .resize(48, 48, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.9 })
    .png()
    .toBuffer();
  await writeResized(96, "favicon-96x96.png");
  await writeResized(180, "apple-touch-icon.png");
  const png192 = await writeResized(192, "web-app-manifest-192x192.png");
  await writeResized(512, "web-app-manifest-512x512.png");

  // Multi-resolution favicon.ico (16, 32, 48)
  const icoBuf = buildIcoFromPngs([
    { size: 16, data: png16 },
    { size: 32, data: png32 },
    { size: 48, data: png48 },
  ]);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.ico"), icoBuf);
  console.log(`Built public/favicon.ico (${(icoBuf.length / 1024).toFixed(1)} KB)`);

  // Clean SVG wrapper embedding the crisp 192px PNG badge
  const b64 = png192.toString("base64");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <image href="data:image/png;base64,${b64}" width="512" height="512" />
</svg>
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.svg"), svg, "utf8");
  console.log(`Built public/favicon.svg (${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
