import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");

function resolveEdgePath() {
  for (const c of [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ]) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Edge found");
}

const server = http.createServer((req, res) => {
  const clean = decodeURIComponent((req.url || "/").split("?")[0]);
  if (clean === "/page") {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<!doctype html><html><body></body></html>");
    return;
  }
  const fp = path.join(PUBLIC_DIR, clean);
  if (!fp.startsWith(PUBLIC_DIR) || !fs.existsSync(fp)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { "Access-Control-Allow-Origin": "*" });
  fs.createReadStream(fp).pipe(res);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const browser = await chromium.launch({ headless: true, executablePath: resolveEdgePath() });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${port}/page`);

const TARGETS = [
  { rel: "brand/opt/favicon-32.png", size: 32 },
  { rel: "brand/opt/favicon-48.png", size: 48 },
  { rel: "favicon-32x32.png", size: 32 },
  { rel: "favicon-96x96.png", size: 96 },
  { rel: "apple-touch-icon.png", size: 180 },
];

const HAT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 38" fill="none">
  <defs>
    <linearGradient id="v" x1="6" y1="5" x2="34" y2="26" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#DF344B"/>
      <stop offset="0.52" stop-color="#B41F35"/>
      <stop offset="1" stop-color="#7A1121"/>
    </linearGradient>
    <linearGradient id="f" x1="3" y1="21" x2="31" y2="30" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFFDF9"/>
      <stop offset="0.65" stop-color="#F5ECDC"/>
      <stop offset="1" stop-color="#E4D3B5"/>
    </linearGradient>
  </defs>
  <ellipse cx="17" cy="27.5" rx="13" ry="3.2" fill="rgba(0,0,0,0.28)"/>
  <path d="M5.8 25.2 C7.2 11.8, 16.8 3.6, 28.4 6.2 C34.6 7.6, 38.5 12.8, 37.2 18.8 C34.1 15.6, 29.8 14.8, 26.2 17.6 L30.2 24.4 Z" fill="url(#v)" stroke="#5E0D19" stroke-width="1" stroke-linejoin="round"/>
  <path d="M10.5 21.2 C12.6 13.2, 18.6 8.2, 26.5 8.5" stroke="#FF9AA8" stroke-width="1.35" stroke-linecap="round" opacity="0.65"/>
  <path d="M3.6 25.4 C3.2 22.8, 5.6 21.2, 8.4 21.5 C10.6 20.4, 13.8 20.3, 16.4 21.1 C19.2 20.1, 22.6 20.2, 25.1 21.2 C27.8 20.8, 30.6 22.2, 30.5 24.8 C30.4 27.3, 27.8 28.6, 24.8 28.2 C22.0 29.0, 18.6 29.0, 15.8 28.3 C12.9 29.1, 9.6 29.1, 7.1 28.3 C4.8 28.4, 3.8 27.1, 3.6 25.4 Z" transform="rotate(-9 17 24.5)" fill="url(#f)" stroke="#D9B674" stroke-width="0.85"/>
  <circle cx="37.4" cy="19.4" r="4.3" fill="url(#f)" stroke="#D9B674" stroke-width="0.85"/>
</svg>`;

const pngMap = await page.evaluate(
  async ({ port, targets, hatSvg }) => {
    const loadImg = (src) =>
      new Promise((res, rej) => {
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = src;
      });
    const crest = await loadImg(`http://127.0.0.1:${port}/brand/opt/logo-crest-384.webp`);
    const hat = await loadImg(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(hatSvg)}`);

    const out = {};
    for (const t of targets) {
      const c = document.createElement("canvas");
      c.width = t.size;
      c.height = t.size;
      const ctx = c.getContext("2d");
      // Fit circular crest slightly inset at bottom-right so top-left Santa cap fits inside icon bounds cleanly
      const crestSize = Math.round(t.size * 0.84);
      const cx = t.size - crestSize;
      const cy = t.size - crestSize;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx + crestSize / 2, cy + crestSize / 2, crestSize / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(crest, cx, cy, crestSize, crestSize);
      ctx.restore();

      const hatW = Math.round(t.size * 0.64);
      const hatH = Math.round(hatW * (38 / 44));
      ctx.drawImage(hat, 0, 0, hatW, hatH);
      out[t.rel] = c.toDataURL("image/png").split(",")[1];
    }
    return out;
  },
  { port, targets: TARGETS, hatSvg: HAT_SVG }
);

for (const [rel, b64] of Object.entries(pngMap)) {
  fs.writeFileSync(path.join(PUBLIC_DIR, rel), Buffer.from(b64, "base64"));
}

await browser.close();
server.close();
console.log("[Favicons] Applied Christmas Santa cap to all 5 favicon/touch-icon PNGs.");
