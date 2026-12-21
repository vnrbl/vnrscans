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
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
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

  const meta = await sharp(SOURCE).metadata();
  const srcW = meta.width ?? 736;
  const srcH = meta.height ?? 863;
  console.log(`Source portrait: ${srcW}x${srcH} (${meta.format})`);

  // 1. Frame her crimson wavy hair, molten-gold eyes, red lips, and pearl necklace faithfully.
  // Keep original artwork untouched — only gentle saturation & crispness polish.
  const desiredSize = Math.min(700, srcW, srcH);
  const left = Math.max(0, Math.min(srcW - desiredSize, Math.round((srcW - desiredSize) / 2)));
  const top = Math.max(0, Math.min(srcH - desiredSize, 12));

  const portrait512 = await sharp(SOURCE)
    .extract({ left, top, width: desiredSize, height: desiredSize })
    .resize(512, 512, { kernel: sharp.kernel.lanczos3 })
    .modulate({ saturation: 1.06 })
    .sharpen({ sigma: 0.7 })
    .ensureAlpha()
    .png()
    .toBuffer();

  // 2. Official Circular Medallion Crest (`logo-crest.png`, 512x512)
  // Clean circle clip (NO hexagon, NO linear wireframe) + rich crimson-to-champagne-gold rim.
  const circleMaskSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <circle cx="256" cy="256" r="246" fill="#ffffff" />
    </svg>`
  );

  const circleRimSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="crimsonGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#e11d48" />
          <stop offset="50%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#be123c" />
        </linearGradient>
      </defs>
      <circle cx="256" cy="256" r="246" fill="none" stroke="url(#crimsonGoldRim)" stroke-width="10" />
      <circle cx="256" cy="256" r="239" fill="none" stroke="rgba(255,244,214,0.35)" stroke-width="2" />
    </svg>`
  );

  const maskedCircle = await sharp(portrait512)
    .composite([{ input: circleMaskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();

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
      { input: maskedCircle, left: 0, top: 0 },
      { input: circleRimSvg, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
  fs.writeFileSync(crestPath, crestBuf);
  console.log(`Built ${crestPath} (${(crestBuf.length / 1024).toFixed(1)} KB)`);

  // 3. Full-Bleed Rounded-Square App Icon & Tab Badge (`logo-crest-badge.png`, 512x512)
  // Fills the entire badge edge-to-edge so her crimson hair & gold eyes pop at 16px & 32px.
  const roundedMaskSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="6" width="500" height="500" rx="108" fill="#ffffff" />
    </svg>`
  );

  const roundedRimSvg = Buffer.from(
    `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="badgeRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fb7185" />
          <stop offset="50%" stop-color="#e11d48" />
          <stop offset="100%" stop-color="#fbbf24" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="500" height="500" rx="108" fill="none" stroke="url(#badgeRim)" stroke-width="10" />
      <rect x="13" y="13" width="486" height="486" rx="102" fill="none" stroke="rgba(255,244,214,0.32)" stroke-width="2" />
    </svg>`
  );

  const maskedBadge = await sharp(portrait512)
    .composite([{ input: roundedMaskSvg, blend: "dest-in" }])
    .png()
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
      { input: maskedBadge, left: 0, top: 0 },
      { input: roundedRimSvg, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();

  const badgePath = path.join(BRAND_DIR, "logo-crest-badge.png");
  fs.writeFileSync(badgePath, badgeBuf);
  console.log(`Built ${badgePath} (${(badgeBuf.length / 1024).toFixed(1)} KB)`);

  // 4. Generate full Favicon & PWA icon suite
  const writeResized = async (size, outFile) => {
    const out = await sharp(badgeBuf)
      .resize(size, size, { kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: size <= 48 ? 1.05 : 0.6 })
      .png({ compressionLevel: 9 })
      .toBuffer();
    fs.writeFileSync(path.join(PUBLIC_DIR, outFile), out);
    console.log(`Built public/${outFile} (${size}x${size}, ${(out.length / 1024).toFixed(1)} KB)`);
    return out;
  };

  const png16 = await sharp(badgeBuf)
    .resize(16, 16, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 1.1 })
    .png()
    .toBuffer();
  const png32 = await writeResized(32, "favicon-32x32.png");
  const png48 = await sharp(badgeBuf)
    .resize(48, 48, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.85 })
    .png()
    .toBuffer();
  await writeResized(96, "favicon-96x96.png");
  await writeResized(180, "apple-touch-icon.png");
  const png192 = await writeResized(192, "web-app-manifest-192x192.png");
  await writeResized(512, "web-app-manifest-512x512.png");

  const icoBuf = buildIcoFromPngs([
    { size: 16, data: png16 },
    { size: 32, data: png32 },
    { size: 48, data: png48 },
  ]);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.ico"), icoBuf);
  console.log(`Built public/favicon.ico (${(icoBuf.length / 1024).toFixed(1)} KB)`);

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
