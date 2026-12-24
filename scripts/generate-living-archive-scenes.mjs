import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import http from "node:http";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const OUT_ROOT = path.join(ROOT, "public", "hero-scenes");
fs.mkdirSync(OUT_ROOT, { recursive: true });

function resolveEdgePath() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No local Chromium/Edge executable found");
}

function sha256Short(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);
}

/**
 * All 19 canonical ResolvedThemeKey scenes from src/config/themes.ts
 */
const SCENES = [
  {
    id: "obsidian",
    title: "Grand Obsidian Archive",
    mode: "dark",
    bg: "#0D0E11",
    bgMid: "#14161B",
    accent: "#C93A28",
    secondary: "#F2705C",
    highlight: "#EAB308",
    fg: "#F2F3F5",
    sourceImg: "/hero-scenes/_sources/obsidian.jpg",
    arch: "painted-cathedral",
    particles: "lantern-dust",
    provenance: "Original Nano Banana hand-painted architectural illustration + periodic 6s lantern & dust compositor",
  },
  {
    id: "midnight-oled",
    title: "Abyssal Starlit Vault",
    mode: "dark",
    bg: "#000000",
    bgMid: "#080A10",
    accent: "#C93A28",
    secondary: "#CBD5E1",
    highlight: "#94A3B8",
    fg: "#ECEEF2",
    sourceImg: null,
    arch: "oled-astrolabe",
    particles: "stardust",
    provenance: "Original MommyScans multi-plane celestial observatory vector-canvas matte + periodic 6s astrolabe loop",
  },
  {
    id: "paper-light",
    title: "Sunlit Hinoki Reading Hall",
    mode: "light",
    bg: "#F7F5F0",
    bgMid: "#ECE7DC",
    accent: "#B83322",
    secondary: "#C46A3B",
    highlight: "#D4A359",
    fg: "#18191D",
    sourceImg: null,
    arch: "hinoki-shoji",
    particles: "maple-leaves",
    provenance: "Original MommyScans Japanese timber & shoji pavilion matte + periodic 6s drifting maple leaves loop",
  },
  {
    id: "manga-sepia",
    title: "Antiquarian Tankobon Atelier",
    mode: "light",
    bg: "#F3EAD8",
    bgMid: "#E4D4B7",
    accent: "#9E3524",
    secondary: "#87530E",
    highlight: "#C88A2E",
    fg: "#2B2118",
    sourceImg: null,
    arch: "sepia-atelier",
    particles: "sunbeam-dust",
    provenance: "Original MommyScans walnut bookcase & brass reading lamp matte + periodic 6s sunbeam dust loop",
  },
  {
    id: "nord-frost",
    title: "Polar Fjord Scriptorium",
    mode: "dark",
    bg: "#2E3440",
    bgMid: "#353C4A",
    accent: "#88C0D0",
    secondary: "#81A1C1",
    highlight: "#A3BE8C",
    fg: "#ECEFF4",
    sourceImg: "/brand/opt/christmas-snow-mountains-1920.webp",
    arch: "nord-archway",
    particles: "frost-aurora",
    provenance: "Original MommyScans alpine winter valley painting framed in Nordic stone scriptorium arches + periodic 6s aurora & frost loop",
  },
  {
    id: "catppuccin-mocha",
    title: "Velvet Twilight Conservatory",
    mode: "dark",
    bg: "#1E1E2E",
    bgMid: "#27273C",
    accent: "#CBA6F7",
    secondary: "#89B4FA",
    highlight: "#F9E2AF",
    fg: "#CDD6F4",
    sourceImg: null,
    arch: "conservatory-night",
    particles: "fireflies",
    provenance: "Original MommyScans wrought-iron twilight glasshouse matte + periodic 6s lantern & firefly loop",
  },
  {
    id: "catppuccin-latte",
    title: "Morning Wisteria Orangery",
    mode: "light",
    bg: "#EFF1F5",
    bgMid: "#E3E7F0",
    accent: "#7A2CE0",
    secondary: "#5B7CE6",
    highlight: "#C084FC",
    fg: "#383B52",
    sourceImg: null,
    arch: "conservatory-day",
    particles: "blossom-petals",
    provenance: "Original MommyScans sunlit botanical reading orangery matte + periodic 6s wisteria petal breeze loop",
  },
  {
    id: "dracula",
    title: "Nocturne Gothic Athenaeum",
    mode: "dark",
    bg: "#21222C",
    bgMid: "#2B2D3C",
    accent: "#BD93F9",
    secondary: "#FF8AC8",
    highlight: "#F1FA8C",
    fg: "#F8F8F2",
    sourceImg: null,
    arch: "gothic-rose",
    particles: "candle-mist",
    provenance: "Original MommyScans gothic rose-window & candelabra gallery matte + periodic 6s moonbeam & taper flicker loop",
  },
  {
    id: "tokyo-night",
    title: "Rain-Washed Shibuya Sky-Library",
    mode: "dark",
    bg: "#1A1B26",
    bgMid: "#222538",
    accent: "#7AA2F7",
    secondary: "#BB9AF7",
    highlight: "#7DCFFF",
    fg: "#C8D3F5",
    sourceImg: null,
    arch: "tokyo-rain",
    particles: "rain-glass",
    provenance: "Original MommyScans nocturnal Tokyo penthouse lounge matte + periodic 6s rain-on-glass & skyline shimmer loop",
  },
  {
    id: "gruvbox",
    title: "Amber Hearth Chronicle Hall",
    mode: "dark",
    bg: "#1D2021",
    bgMid: "#2A2826",
    accent: "#D79921",
    secondary: "#FE8019",
    highlight: "#FABD2F",
    fg: "#EBDBB2",
    sourceImg: null,
    arch: "hearth-guild",
    particles: "hearth-embers",
    provenance: "Original MommyScans dark-oak chronicle hall & iron brazier matte + periodic 6s warm hearth ember loop",
  },
  {
    id: "atsu-default",
    title: "Astral Indigo Sanctum",
    mode: "dark",
    bg: "#0E0E11",
    bgMid: "#171720",
    accent: "#818CF8",
    secondary: "#38BDF8",
    highlight: "#C7D2FE",
    fg: "#F4F4F5",
    sourceImg: "/brand/mommyscans-hero.webp",
    arch: "astral-gallery",
    particles: "stardust",
    provenance: "Original MommyScans archive showcase framed in astral indigo colonnade + periodic 6s astrolabe & mote loop",
  },
  {
    id: "christmas-noir",
    title: "Midnight Pine Winter Library",
    mode: "dark",
    bg: "#0B201A",
    bgMid: "#103C2F",
    accent: "#A52639",
    secondary: "#D9B674",
    highlight: "#F7F0E2",
    fg: "#F7F0E2",
    sourceImg: "/brand/opt/christmas-snow-mountains-1920.webp",
    arch: "winter-library-dark",
    particles: "winter-snow",
    provenance: "Original MommyScans winter alpine village painting framed in candlelit evergreen library arches + periodic 6s snowfall & candle loop",
  },
  {
    id: "christmas-ivory",
    title: "Candlelit Yuletide Reading Room",
    mode: "light",
    bg: "#F7F0E2",
    bgMid: "#ECE1CB",
    accent: "#A52639",
    secondary: "#103C2F",
    highlight: "#D9B674",
    fg: "#0B201A",
    sourceImg: null,
    arch: "winter-library-light",
    particles: "winter-snow-day",
    provenance: "Original MommyScans ivory evergreen & cranberry yuletide reading hall matte + periodic 6s gentle snowfall loop",
  },
  {
    id: "obsidian-violet",
    title: "Royal Amethyst Citadel",
    mode: "dark",
    bg: "#07070B",
    bgMid: "#131122",
    accent: "#A855F7",
    secondary: "#818CF8",
    highlight: "#F472B6",
    fg: "#F8FAFC",
    sourceImg: null,
    arch: "amethyst-spire",
    particles: "rune-motes",
    provenance: "Original MommyScans obsidian & faceted amethyst spire archive matte + periodic 6s arcane dust loop",
  },
  {
    id: "midnight-cyan",
    title: "Moonlit Abyssal Coastline",
    mode: "dark",
    bg: "#040812",
    bgMid: "#0B172B",
    accent: "#22D3EE",
    secondary: "#60A5FA",
    highlight: "#E0F2FE",
    fg: "#F0F9FF",
    sourceImg: null,
    arch: "coastal-pavilion",
    particles: "ocean-shimmer",
    provenance: "Original MommyScans moonlit cliffside pavilion & bioluminescent tide matte + periodic 6s wave reflection loop",
  },
  {
    id: "crimson-noir",
    title: "Scarlet Eclipse Temple",
    mode: "dark",
    bg: "#0B0608",
    bgMid: "#180D12",
    accent: "#E11D48",
    secondary: "#FB7185",
    highlight: "#FB923C",
    fg: "#FFF1F2",
    sourceImg: "/hero-scenes/_sources/crimson-noir.jpg",
    arch: "painted-eclipse",
    particles: "eclipse-embers",
    provenance: "Original Nano Banana hand-painted scarlet eclipse shrine illustration + periodic 6s mist, water ripple & ember compositor",
  },
  {
    id: "murim-jade",
    title: "Cloud-Peak Jade Sect",
    mode: "dark",
    bg: "#050B09",
    bgMid: "#0D1E18",
    accent: "#10B981",
    secondary: "#2DD4BF",
    highlight: "#F59E0B",
    fg: "#ECFDF5",
    sourceImg: null,
    arch: "murim-pagoda",
    particles: "valley-clouds",
    provenance: "Original MommyScans high-mountain jade pagoda & bamboo ink-wash matte + periodic 6s valley cloud & bamboo sway loop",
  },
  {
    id: "solar-amber",
    title: "Sunken Sun-Dial Vault",
    mode: "dark",
    bg: "#0B0905",
    bgMid: "#1B150B",
    accent: "#F59E0B",
    secondary: "#FB923C",
    highlight: "#FDE68A",
    fg: "#FFFBEB",
    sourceImg: null,
    arch: "sundial-vault",
    particles: "golden-sand",
    provenance: "Original MommyScans sandstone rotunda & bronze oculus sun-dial matte + periodic 6s golden light-shaft & sand mote loop",
  },
  {
    id: "monochrome-studio",
    title: "Silverplate Architectural Gallery",
    mode: "dark",
    bg: "#09090B",
    bgMid: "#16161B",
    accent: "#E4E4E7",
    secondary: "#94A3B8",
    highlight: "#FAFAFA",
    fg: "#FAFAFA",
    sourceImg: null,
    arch: "brutalist-gallery",
    particles: "silver-dust",
    provenance: "Original MommyScans concrete skylight manga exhibition hall matte + periodic 6s chiaroscuro beam & silver dust loop",
  },
];

// Minimal local static HTTP server to serve public/ images into headless Chromium canvas cleanly with CORS
function startStaticServer() {
  const publicDir = path.join(ROOT, "public");
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || "/").split("?")[0]);
    if (cleanUrl === "/renderer") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><body style='margin:0;background:#000'></body></html>");
      return;
    }
    const filePath = path.join(publicDir, cleanUrl);
    if (!filePath.startsWith(publicDir) || !fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === ".webp"
        ? "image/webp"
        : ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".png"
            ? "image/png"
            : "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": mime,
      "Access-Control-Allow-Origin": "*",
    });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

/**
 * Browser-side scene renderer & simultaneous WebP + VP9 WebM + H.264 MP4 encoder.
 * Runs entirely inside a headless Chromium page for one (scene, variant) pair.
 */
async function renderSceneVariant(browser, port, scene, variant) {
  const width = variant === "desktop" ? 1280 : 640;
  const height = variant === "desktop" ? 640 : 800;
  const webmBps = variant === "desktop" ? 950_000 : 520_000;
  const mp4Bps = variant === "desktop" ? 1_050_000 : 580_000;

  const page = await browser.newPage({ viewport: { width, height } });
  try {
    await page.goto(`http://127.0.0.1:${port}/renderer`, { waitUntil: "domcontentloaded" });
    const payload = await page.evaluate(
      async ({ scene, variant, width, height, webmBps, mp4Bps, port }) => {
        const TAU = Math.PI * 2;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        document.body.appendChild(canvas);
        const ctx = canvas.getContext("2d", { alpha: false });

        // Deterministic PRNG per scene so particles & shelf books are stable and artistic
        let seed = 0;
        for (let i = 0; i < scene.id.length; i++) {
          seed = (seed * 31 + scene.id.charCodeAt(i)) >>> 0;
        }
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        let bgImg = null;
        if (scene.sourceImg) {
          bgImg = await new Promise((resolve) => {
            const im = new Image();
            im.crossOrigin = "anonymous";
            im.onload = () => resolve(im);
            im.onerror = () => resolve(null);
            im.src = `http://127.0.0.1:${port}${scene.sourceImg}`;
          });
        }

        // Pre-generate deterministic book spines, stars, particles, rain, snow, clouds
        const particles = Array.from({ length: variant === "desktop" ? 68 : 46 }, () => ({
          x: 0.34 + rand() * 0.65,
          y: rand(),
          r: 1.0 + rand() * 2.6,
          ampX: 0.008 + rand() * 0.022,
          ampY: 0.01 + rand() * 0.03,
          phase: rand() * TAU,
          cycles: rand() > 0.5 ? 1 : 2,
          alpha: 0.25 + rand() * 0.6,
        }));

        const books = Array.from({ length: 48 }, () => ({
          h: 0.62 + rand() * 0.34,
          w: 0.65 + rand() * 0.6,
          tint: rand(),
          band: rand() > 0.45,
        }));

        const stars = Array.from({ length: 75 }, () => ({
          x: 0.3 + rand() * 0.68,
          y: 0.04 + rand() * 0.54,
          r: 0.6 + rand() * 1.45,
          twinklePhase: rand() * TAU,
        }));

        // Pre-bake subtle paper/stone fine grain pattern once (fast blit every frame)
        const grainCanvas = document.createElement("canvas");
        grainCanvas.width = 160;
        grainCanvas.height = 160;
        const gctx = grainCanvas.getContext("2d");
        const gData = gctx.createImageData(160, 160);
        for (let i = 0; i < gData.data.length; i += 4) {
          const v = (rand() * 255) | 0;
          gData.data[i] = v;
          gData.data[i + 1] = v;
          gData.data[i + 2] = v;
          gData.data[i + 3] = scene.mode === "light" ? 9 : 11;
        }
        gctx.putImageData(gData, 0, 0);
        const grainPattern = ctx.createPattern(grainCanvas, "repeat");

        function hexToRgba(h, a) {
          const c = h.replace("#", "");
          const r = parseInt(c.slice(0, 2), 16);
          const g = parseInt(c.slice(2, 4), 16);
          const b = parseInt(c.slice(4, 6), 16);
          return `rgba(${r},${g},${b},${a})`;
        }

        function drawBookcaseBay(bx, by, bw, bh, shelfRows, woodDark, woodLine, spineAccent) {
          ctx.fillStyle = woodDark;
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = woodLine;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, bw, bh);

          const rowH = bh / shelfRows;
          let bi = 0;
          for (let r = 0; r < shelfRows; r++) {
            const sy = by + r * rowH;
            ctx.fillStyle = "rgba(0,0,0,0.28)";
            ctx.fillRect(bx + 3, sy + 3, bw - 6, rowH - 6);
            let cx = bx + 5;
            while (cx < bx + bw - 9) {
              const bk = books[bi++ % books.length];
              const sw = Math.max(4, bk.w * (variant === "desktop" ? 8 : 6.5));
              if (cx + sw > bx + bw - 5) break;
              const sh = (rowH - 9) * bk.h;
              const topY = sy + rowH - 4 - sh;
              ctx.fillStyle =
                bk.tint > 0.82
                  ? hexToRgba(spineAccent, 0.72)
                  : bk.tint > 0.45
                    ? hexToRgba(woodLine, 0.65)
                    : hexToRgba(scene.fg, scene.mode === "light" ? 0.18 : 0.14);
              ctx.fillRect(cx, topY, sw - 1.2, sh);
              if (bk.band) {
                ctx.fillStyle = hexToRgba(scene.highlight, 0.45);
                ctx.fillRect(cx, topY + sh * 0.22, sw - 1.2, 1.5);
              }
              cx += sw;
            }
            ctx.fillStyle = woodLine;
            ctx.fillRect(bx + 1, sy + rowH - 4, bw - 2, 4);
          }
        }

        function drawCoverImageFramed(img, phase, focalBiasX = 0.62, zoomBase = 1.025) {
          // Subtle 6s periodic breathing camera drift (0.8% scale, zero boundary jump)
          const zoom = zoomBase + Math.sin(phase * TAU) * 0.009;
          const panX = Math.cos(phase * TAU) * (width * 0.007);
          const iw = img.naturalWidth || 1920;
          const ih = img.naturalHeight || 1080;
          const scale = Math.max(width / iw, height / ih) * zoom;
          const dw = iw * scale;
          const dh = ih * scale;
          const dx = (width - dw) * focalBiasX + panX;
          const dy = (height - dh) * 0.46;
          ctx.drawImage(img, dx, dy, dw, dh);
        }

        function drawFrame(phase) {
          const isDesktop = variant === "desktop";
          const focalX = isDesktop ? width * 0.71 : width * 0.58;
          const focalY = isDesktop ? height * 0.46 : height * 0.44;
          const breathe = 0.5 + 0.5 * Math.sin(phase * TAU);

          // 1. Base Sky / Wall Canvas
          const baseGrad = ctx.createLinearGradient(0, 0, width, height);
          baseGrad.addColorStop(0, scene.bg);
          baseGrad.addColorStop(0.45, scene.bg);
          baseGrad.addColorStop(1, scene.bgMid);
          ctx.fillStyle = baseGrad;
          ctx.fillRect(0, 0, width, height);

          // 2. Architectural World Per Theme
          switch (scene.arch) {
            case "painted-cathedral": {
              if (bgImg) {
                drawCoverImageFramed(bgImg, phase, isDesktop ? 0.85 : 0.78, 1.02);
              }
              // Breathing warm vermilion lantern glow pools on the right cathedral ceiling
              const lg = ctx.createRadialGradient(
                width * 0.78,
                height * 0.24,
                10,
                width * 0.78,
                height * 0.28,
                width * 0.34
              );
              lg.addColorStop(0, hexToRgba("#FF6B4A", 0.14 + breathe * 0.08));
              lg.addColorStop(0.5, hexToRgba(scene.accent, 0.06 + breathe * 0.04));
              lg.addColorStop(1, "rgba(0,0,0,0)");
              ctx.fillStyle = lg;
              ctx.fillRect(0, 0, width, height);
              break;
            }

            case "painted-eclipse": {
              if (bgImg) {
                drawCoverImageFramed(bgImg, phase, isDesktop ? 0.86 : 0.76, 1.022);
              }
              // Scarlet eclipse corona pulse + water reflection shimmer
              const eg = ctx.createRadialGradient(
                width * (isDesktop ? 0.68 : 0.64),
                height * 0.22,
                12,
                width * (isDesktop ? 0.68 : 0.64),
                height * 0.22,
                width * 0.26
              );
              eg.addColorStop(0, hexToRgba("#FF3B5C", 0.16 + breathe * 0.09));
              eg.addColorStop(1, "rgba(0,0,0,0)");
              ctx.fillStyle = eg;
              ctx.fillRect(0, 0, width, height);

              // Periodic low mist drifting across temple water
              for (let m = 0; m < 3; m++) {
                const mx = width * (0.45 + 0.18 * Math.sin(phase * TAU + m * 2.1));
                const my = height * (0.72 + m * 0.07);
                const mg = ctx.createRadialGradient(mx, my, 10, mx, my, width * 0.32);
                mg.addColorStop(0, "rgba(225,215,225,0.08)");
                mg.addColorStop(1, "rgba(0,0,0,0)");
                ctx.fillStyle = mg;
                ctx.fillRect(0, height * 0.5, width, height * 0.5);
              }
              break;
            }

            case "winter-library-dark": {
              // Exterior snow-covered alpine village & aurora seen through tall arched library windows
              if (bgImg) {
                ctx.save();
                ctx.globalAlpha = 0.85;
                drawCoverImageFramed(bgImg, phase, 0.7, 1.02);
                ctx.restore();
              }
              // Interior midnight-pine library pillars & arched window mullions
              const winStart = isDesktop ? width * 0.44 : width * 0.18;
              ctx.fillStyle = "#081914";
              ctx.fillRect(0, 0, winStart, height);
              // Far right carved evergreen bookcase
              drawBookcaseBay(
                width * 0.84,
                height * 0.08,
                width * 0.15,
                height * 0.88,
                5,
                "#0B221B",
                "#244B3D",
                "#A52639"
              );
              // Gothic wooden mullion bars across window
              ctx.strokeStyle = "#0A1F18";
              ctx.lineWidth = isDesktop ? 14 : 10;
              for (const frac of [0.46, 0.64, 0.83]) {
                ctx.beginPath();
                ctx.moveTo(width * frac, 0);
                ctx.lineTo(width * frac, height);
                ctx.stroke();
              }
              ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.moveTo(winStart, height * 0.48);
              ctx.lineTo(width * 0.84, height * 0.48);
              ctx.stroke();

              // Window sill with warm flickering beeswax candles
              ctx.fillStyle = "#0D261E";
              ctx.fillRect(winStart, height * 0.83, width * 0.42, height * 0.17);
              for (const cxFrac of [0.52, 0.55, 0.71, 0.74]) {
                const cx = width * cxFrac;
                const cy = height * 0.83;
                ctx.fillStyle = "#F7F0E2";
                ctx.fillRect(cx - 4, cy - 22, 8, 22);
                const flick = Math.sin(phase * TAU * 2 + cxFrac * 19) * 1.8;
                const cg = ctx.createRadialGradient(cx + flick * 0.4, cy - 28, 2, cx, cy - 28, 54);
                cg.addColorStop(0, "rgba(255,228,168,0.92)");
                cg.addColorStop(0.35, "rgba(217,182,116,0.34)");
                cg.addColorStop(1, "rgba(217,182,116,0)");
                ctx.fillStyle = cg;
                ctx.beginPath();
                ctx.arc(cx, cy - 28, 54, 0, TAU);
                ctx.fill();
              }
              // Sculpted evergreen garland & golden bells draped across top window arch
              ctx.strokeStyle = "#144938";
              ctx.lineWidth = 18;
              ctx.beginPath();
              ctx.moveTo(winStart, 18);
              ctx.quadraticCurveTo(width * 0.55, 58, width * 0.64, 20);
              ctx.quadraticCurveTo(width * 0.73, 58, width * 0.84, 18);
              ctx.stroke();
              for (const bxFrac of [0.55, 0.64, 0.73]) {
                ctx.fillStyle = "#A52639";
                ctx.beginPath();
                ctx.arc(width * bxFrac, 34, 7, 0, TAU);
                ctx.fill();
                ctx.fillStyle = "#D9B674";
                ctx.beginPath();
                ctx.arc(width * bxFrac, 44, 5 + Math.sin(phase * TAU + bxFrac * 10) * 0.4, 0, TAU);
                ctx.fill();
              }
              break;
            }

            case "winter-library-light": {
              // Bright warm-ivory winter conservatory reading room
              const skyG = ctx.createLinearGradient(width * 0.4, 0, width, height);
              skyG.addColorStop(0, "#DCE8E6");
              skyG.addColorStop(0.65, "#C7D8D4");
              skyG.addColorStop(1, "#EFE6D4");
              ctx.fillStyle = skyG;
              ctx.fillRect(width * 0.38, 0, width * 0.62, height);

              // Snow-dusted pine silhouettes outside window
              for (let p = 0; p < 6; p++) {
                const px = width * (0.45 + p * 0.085);
                const py = height * 0.78;
                ctx.fillStyle = "#2E5A4B";
                for (let tier = 0; tier < 3; tier++) {
                  ctx.beginPath();
                  ctx.moveTo(px, py - 130 + tier * 28);
                  ctx.lineTo(px - 34 - tier * 10, py - 50 + tier * 32);
                  ctx.lineTo(px + 34 + tier * 10, py - 50 + tier * 32);
                  ctx.closePath();
                  ctx.fill();
                }
              }
              // Cream-painted bookshelves & arched mullions
              drawBookcaseBay(
                width * 0.81,
                height * 0.1,
                width * 0.17,
                height * 0.84,
                5,
                "#EDE2CE",
                "#C8B79A",
                "#A52639"
              );
              ctx.strokeStyle = "#EFE6D4";
              ctx.lineWidth = 14;
              for (const frac of [0.44, 0.62, 0.8]) {
                ctx.beginPath();
                ctx.moveTo(width * frac, 0);
                ctx.lineTo(width * frac, height);
                ctx.stroke();
              }
              // Evergreen & cranberry garland across top arch
              ctx.strokeStyle = "#164A3B";
              ctx.lineWidth = 16;
              ctx.beginPath();
              ctx.moveTo(width * 0.44, 22);
              ctx.quadraticCurveTo(width * 0.53, 56, width * 0.62, 22);
              ctx.quadraticCurveTo(width * 0.71, 56, width * 0.8, 22);
              ctx.stroke();
              for (const rx of [0.53, 0.62, 0.71]) {
                ctx.fillStyle = "#A52639";
                ctx.beginPath();
                ctx.arc(width * rx, 36, 6.5, 0, TAU);
                ctx.fill();
                ctx.fillStyle = "#D9B674";
                ctx.beginPath();
                ctx.arc(width * rx, 45, 4.5, 0, TAU);
                ctx.fill();
              }
              break;
            }

            case "nord-archway": {
              if (bgImg) {
                ctx.save();
                ctx.globalAlpha = 0.78;
                drawCoverImageFramed(bgImg, phase, 0.66, 1.02);
                ctx.restore();
              }
              // Undulating icy-blue Nord aurora ribbon
              const ag = ctx.createLinearGradient(width * 0.4, height * 0.08, width * 0.95, height * 0.45);
              ag.addColorStop(0, "rgba(136,192,208,0)");
              ag.addColorStop(0.5, hexToRgba("#88C0D0", 0.22 + breathe * 0.1));
              ag.addColorStop(1, hexToRgba("#A3BE8C", 0.14));
              ctx.fillStyle = ag;
              ctx.beginPath();
              ctx.moveTo(width * 0.38, height * 0.28);
              for (let x = 0.38; x <= 1.02; x += 0.04) {
                const y =
                  height *
                  (0.22 + 0.055 * Math.sin(x * 9 + phase * TAU) + 0.025 * Math.cos(x * 15 - phase * TAU));
                ctx.lineTo(width * x, y);
              }
              ctx.lineTo(width, height * 0.46);
              ctx.lineTo(width * 0.38, height * 0.46);
              ctx.closePath();
              ctx.fill();

              // Slate stone scriptorium pillars & bookcase
              drawBookcaseBay(
                width * 0.82,
                height * 0.1,
                width * 0.16,
                height * 0.85,
                5,
                "#292E39",
                "#4C566A",
                "#88C0D0"
              );
              ctx.fillStyle = "#262B36";
              ctx.fillRect(width * 0.43, 0, 18, height);
              ctx.fillRect(width * 0.63, 0, 14, height);
              break;
            }

            case "oled-astrolabe": {
              // Crisp starfield on right 62%
              for (const st of stars) {
                const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(phase * TAU + st.twinklePhase));
                ctx.fillStyle = `rgba(226,232,240,${tw * 0.85})`;
                ctx.beginPath();
                ctx.arc(width * st.x, height * st.y, st.r, 0, TAU);
                ctx.fill();
              }
              // Obsidian colonnade shelves
              drawBookcaseBay(
                width * 0.82,
                height * 0.12,
                width * 0.15,
                height * 0.82,
                5,
                "#06070B",
                "#1E2330",
                "#C93A28"
              );
              // Giant silver & crimson celestial armillary astrolabe rotating smoothly
              ctx.save();
              ctx.translate(focalX * 0.96, focalY);
              for (let ring = 0; ring < 4; ring++) {
                ctx.save();
                const dir = ring % 2 === 0 ? 1 : -1;
                ctx.rotate(dir * (ring * 0.55 + Math.sin(phase * TAU + ring) * 0.14));
                ctx.scale(1, 0.48 + ring * 0.16);
                ctx.strokeStyle =
                  ring === 2 ? hexToRgba("#C93A28", 0.62) : `rgba(203,213,225,${0.38 - ring * 0.06})`;
                ctx.lineWidth = ring === 0 ? 2.2 : 1.4;
                ctx.beginPath();
                ctx.arc(0, 0, (isDesktop ? 175 : 135) - ring * 26, 0, TAU);
                ctx.stroke();
                ctx.restore();
              }
              // Pale silver crescent moon core
              const mg = ctx.createRadialGradient(0, 0, 4, 0, 0, 72);
              mg.addColorStop(0, "rgba(241,245,249,0.92)");
              mg.addColorStop(0.35, "rgba(201,58,40,0.22)");
              mg.addColorStop(1, "rgba(0,0,0,0)");
              ctx.fillStyle = mg;
              ctx.beginPath();
              ctx.arc(0, 0, 72, 0, TAU);
              ctx.fill();
              ctx.restore();
              break;
            }

            case "hinoki-shoji": {
              // Warm sunlit courtyard beyond shoji veranda
              const sunG = ctx.createRadialGradient(
                width * 0.76,
                height * 0.2,
                20,
                width * 0.76,
                height * 0.25,
                width * 0.48
              );
              sunG.addColorStop(0, "rgba(255,248,225,0.98)");
              sunG.addColorStop(0.55, "rgba(242,226,196,0.65)");
              sunG.addColorStop(1, "rgba(247,245,240,0)");
              ctx.fillStyle = sunG;
              ctx.fillRect(0, 0, width, height);

              // Translucent shoji lattice panels
              const sx0 = width * 0.46;
              const sw = width * 0.3;
              ctx.fillStyle = "rgba(255,253,247,0.72)";
              ctx.fillRect(sx0, height * 0.08, sw, height * 0.76);
              ctx.strokeStyle = "#C9B38C";
              ctx.lineWidth = 2;
              for (let gx = 0; gx <= 6; gx++) {
                const x = sx0 + (sw / 6) * gx;
                ctx.beginPath();
                ctx.moveTo(x, height * 0.08);
                ctx.lineTo(x, height * 0.84);
                ctx.stroke();
              }
              for (let gy = 0; gy <= 5; gy++) {
                const y = height * 0.08 + ((height * 0.76) / 5) * gy;
                ctx.beginPath();
                ctx.moveTo(sx0, y);
                ctx.lineTo(sx0 + sw, y);
                ctx.stroke();
              }
              // Hinoki timber posts & low manga shelves
              ctx.fillStyle = "#B89768";
              ctx.fillRect(sx0 - 10, 0, 12, height);
              ctx.fillRect(sx0 + sw, 0, 12, height);
              drawBookcaseBay(
                width * 0.79,
                height * 0.22,
                width * 0.18,
                height * 0.68,
                4,
                "#E7DBC6",
                "#B89B72",
                "#B83322"
              );
              //Diagonal morning sunbeams breathing gently
              ctx.save();
              ctx.globalAlpha = 0.22 + breathe * 0.08;
              const rayG = ctx.createLinearGradient(width * 0.75, 0, width * 0.45, height);
              rayG.addColorStop(0, "rgba(255,235,185,0.8)");
              rayG.addColorStop(1, "rgba(255,235,185,0)");
              ctx.fillStyle = rayG;
              ctx.beginPath();
              ctx.moveTo(width * 0.62, 0);
              ctx.lineTo(width * 0.84, 0);
              ctx.lineTo(width * 0.54, height);
              ctx.lineTo(width * 0.36, height);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
              break;
            }

            case "sepia-atelier": {
              // Honey-walnut floor-to-ceiling archive bays on right
              drawBookcaseBay(
                width * 0.54,
                height * 0.08,
                width * 0.2,
                height * 0.84,
                5,
                "#D8C3A0",
                "#9C7C52",
                "#9E3524"
              );
              drawBookcaseBay(
                width * 0.76,
                height * 0.08,
                width * 0.2,
                height * 0.84,
                5,
                "#CFB892",
                "#8E6E46",
                "#87530E"
              );
              // Warm brass reading lamp pool on foreground desk
              ctx.fillStyle = "#8C6840";
              ctx.fillRect(width * 0.48, height * 0.84, width * 0.5, height * 0.16);
              const lampX = width * 0.68;
              const lampY = height * 0.68;
              const lg = ctx.createRadialGradient(lampX, lampY + 12, 6, lampX, lampY + 30, 170);
              lg.addColorStop(0, `rgba(255,224,150,${0.62 + breathe * 0.12})`);
              lg.addColorStop(0.5, "rgba(216,158,68,0.22)");
              lg.addColorStop(1, "rgba(243,234,216,0)");
              ctx.fillStyle = lg;
              ctx.fillRect(width * 0.42, height * 0.38, width * 0.56, height * 0.6);
              // Brass lamp shade silhouette
              ctx.fillStyle = "#9E3524";
              ctx.beginPath();
              ctx.moveTo(lampX - 28, lampY + 10);
              ctx.lineTo(lampX + 28, lampY + 10);
              ctx.lineTo(lampX + 16, lampY - 12);
              ctx.lineTo(lampX - 16, lampY - 12);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = "#7C5828";
              ctx.fillRect(lampX - 2.5, lampY + 10, 5, height * 0.84 - lampY - 10);
              break;
            }

            case "conservatory-night":
            case "conservatory-day": {
              const isDay = scene.arch === "conservatory-day";
              const archX = width * 0.66;
              const archW = width * 0.28;
              // Arched conservatory glass window
              const glassG = ctx.createLinearGradient(archX, 0, archX, height);
              glassG.addColorStop(0, isDay ? "#DDE5F8" : "#2D2A4A");
              glassG.addColorStop(1, isDay ? "#F3E8FF" : "#1A1929");
              ctx.fillStyle = glassG;
              ctx.beginPath();
              ctx.arc(archX, height * 0.36, archW * 0.5, Math.PI, 0);
              ctx.lineTo(archX + archW * 0.5, height * 0.9);
              ctx.lineTo(archX - archW * 0.5, height * 0.9);
              ctx.closePath();
              ctx.fill();

              // Ironwork ribs
              ctx.strokeStyle = isDay ? "#B9C0D4" : "#45475A";
              ctx.lineWidth = 3;
              ctx.stroke();
              for (const dx of [-0.25, 0, 0.25]) {
                ctx.beginPath();
                ctx.moveTo(archX + archW * dx, height * 0.16);
                ctx.lineTo(archX + archW * dx, height * 0.9);
                ctx.stroke();
              }

              // Bookcase bay beside conservatory arch
              drawBookcaseBay(
                width * 0.82,
                height * 0.16,
                width * 0.15,
                height * 0.78,
                5,
                isDay ? "#E6E9EF" : "#242437",
                isDay ? "#B8C0D0" : "#45475A",
                scene.accent
              );

              // Hanging lantern or swaying wisteria clusters
              if (isDay) {
                for (let w = 0; w < 7; w++) {
                  const wx = archX - archW * 0.38 + w * (archW * 0.13);
                  const sway = Math.sin(phase * TAU + w * 0.7) * 5;
                  const wg = ctx.createLinearGradient(wx, height * 0.14, wx + sway, height * 0.44);
                  wg.addColorStop(0, "rgba(122,44,224,0.48)");
                  wg.addColorStop(1, "rgba(192,132,252,0.08)");
                  ctx.fillStyle = wg;
                  ctx.beginPath();
                  ctx.ellipse(wx + sway, height * 0.28 + (w % 2) * 18, 12, 48, 0, 0, TAU);
                  ctx.fill();
                }
              } else {
                for (const lx of [archX - 46, archX + 44]) {
                  const lg = ctx.createRadialGradient(lx, height * 0.3, 4, lx, height * 0.3, 95);
                  lg.addColorStop(0, hexToRgba("#CBA6F7", 0.65 + breathe * 0.15));
                  lg.addColorStop(0.5, hexToRgba("#89B4FA", 0.2));
                  lg.addColorStop(1, "rgba(0,0,0,0)");
                  ctx.fillStyle = lg;
                  ctx.beginPath();
                  ctx.arc(lx, height * 0.3, 95, 0, TAU);
                  ctx.fill();
                }
              }
              break;
            }

            case "gothic-rose": {
              // Pointed gothic rose window + stained-glass moonbeams
              const rx = width * 0.67;
              const ry = height * 0.32;
              const rad = isDesktop ? 132 : 102;
              const rg = ctx.createRadialGradient(rx, ry, 10, rx, ry, rad * 1.6);
              rg.addColorStop(0, hexToRgba("#BD93F9", 0.44 + breathe * 0.1));
              rg.addColorStop(0.45, hexToRgba("#FF8AC8", 0.18));
              rg.addColorStop(1, "rgba(0,0,0,0)");
              ctx.fillStyle = rg;
              ctx.fillRect(width * 0.36, 0, width * 0.64, height);

              ctx.save();
              ctx.translate(rx, ry);
              ctx.strokeStyle = "#44475A";
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(0, 0, rad, 0, TAU);
              ctx.stroke();
              for (let k = 0; k < 12; k++) {
                const a = (k / 12) * TAU;
                ctx.fillStyle = k % 2 === 0 ? hexToRgba("#BD93F9", 0.26) : hexToRgba("#FF8AC8", 0.2);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, rad * 0.92, a, a + TAU / 14);
                ctx.closePath();
                ctx.fill();
              }
              ctx.restore();

              drawBookcaseBay(
                width * 0.82,
                height * 0.14,
                width * 0.15,
                height * 0.8,
                5,
                "#1C1D26",
                "#44475A",
                "#BD93F9"
              );
              // Silver candelabra with flickering flames
              const cx = width * 0.56;
              const cy = height * 0.76;
              ctx.strokeStyle = "#AEB4CF";
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(cx, cy + 70);
              ctx.lineTo(cx, cy - 20);
              ctx.moveTo(cx - 26, cy - 10);
              ctx.quadraticCurveTo(cx, cy + 12, cx + 26, cy - 10);
              ctx.stroke();
              for (const tx of [cx - 26, cx, cx + 26]) {
                const ty = tx === cx ? cy - 26 : cy - 16;
                const fg = ctx.createRadialGradient(tx, ty, 2, tx, ty, 38);
                fg.addColorStop(0, `rgba(241,250,140,${0.85 + 0.14 * Math.sin(phase * TAU * 2 + tx)})`);
                fg.addColorStop(0.4, "rgba(255,138,200,0.22)");
                fg.addColorStop(1, "rgba(0,0,0,0)");
                ctx.fillStyle = fg;
                ctx.beginPath();
                ctx.arc(tx, ty, 38, 0, TAU);
                ctx.fill();
              }
              break;
            }

            case "tokyo-rain": {
              // Nocturnal Tokyo skyline towers outside penthouse glass
              const towers = [
                { x: 0.48, w: 0.055, h: 0.52 },
                { x: 0.55, w: 0.07, h: 0.68 },
                { x: 0.64, w: 0.05, h: 0.6 },
                { x: 0.71, w: 0.08, h: 0.76 },
                { x: 0.81, w: 0.06, h: 0.58 },
              ];
              const skyGlow = ctx.createLinearGradient(0, height * 0.15, 0, height);
              skyGlow.addColorStop(0, "#1D2238");
              skyGlow.addColorStop(0.6, "#2A3256");
              skyGlow.addColorStop(1, "#16161E");
              ctx.fillStyle = skyGlow;
              ctx.fillRect(width * 0.42, 0, width * 0.58, height);

              for (let ti = 0; ti < towers.length; ti++) {
                const t = towers[ti];
                const tx = width * t.x;
                const tw = width * t.w;
                const th = height * t.h;
                const ty = height * 0.88 - th;
                ctx.fillStyle = "#141726";
                ctx.fillRect(tx, ty, tw, th);
                // Calm lit apartment/office windows
                for (let wy = ty + 14; wy < height * 0.84; wy += 14) {
                  for (let wx = tx + 6; wx < tx + tw - 8; wx += 11) {
                    if (((wx * 13 + wy * 7 + ti) % 5) === 0) {
                      ctx.fillStyle =
                        (wx + wy) % 2 === 0
                          ? hexToRgba("#7AA2F7", 0.45 + 0.15 * Math.sin(phase * TAU + wx))
                          : hexToRgba("#BB9AF7", 0.36);
                      ctx.fillRect(wx, wy, 5, 3);
                    }
                  }
                }
              }
              // Penthouse window mullions & low modern bookshelf
              ctx.strokeStyle = "#12131C";
              ctx.lineWidth = 10;
              for (const fx of [0.46, 0.68, 0.88]) {
                ctx.beginPath();
                ctx.moveTo(width * fx, 0);
                ctx.lineTo(width * fx, height);
                ctx.stroke();
              }
              drawBookcaseBay(
                width * 0.84,
                height * 0.44,
                width * 0.14,
                height * 0.5,
                3,
                "#181A28",
                "#3B4261",
                "#7AA2F7"
              );
              break;
            }

            case "hearth-guild": {
              drawBookcaseBay(
                width * 0.58,
                height * 0.1,
                width * 0.18,
                height * 0.82,
                5,
                "#262220",
                "#504945",
                "#D79921"
              );
              drawBookcaseBay(
                width * 0.78,
                height * 0.1,
                width * 0.18,
                height * 0.82,
                5,
                "#221F1D",
                "#504945",
                "#8EC07C"
              );
              // Warm iron hearth brazier glow
              const hx = width * 0.66;
              const hy = height * 0.82;
              const hg = ctx.createRadialGradient(hx, hy - 18, 8, hx, hy - 25, width * 0.32);
              hg.addColorStop(0, `rgba(250,189,47,${0.74 + breathe * 0.16})`);
              hg.addColorStop(0.4, "rgba(254,128,25,0.26)");
              hg.addColorStop(1, "rgba(29,32,33,0)");
              ctx.fillStyle = hg;
              ctx.fillRect(width * 0.35, height * 0.3, width * 0.65, height * 0.7);
              ctx.fillStyle = "#181615";
              ctx.beginPath();
              ctx.ellipse(hx, hy, 44, 14, 0, 0, TAU);
              ctx.fill();
              break;
            }

            case "astral-gallery": {
              if (bgImg) {
                ctx.save();
                ctx.globalAlpha = 0.42;
                drawCoverImageFramed(bgImg, phase, 0.8, 1.02);
                ctx.restore();
              }
              const ag = ctx.createRadialGradient(focalX, focalY, 12, focalX, focalY, width * 0.36);
              ag.addColorStop(0, hexToRgba("#818CF8", 0.26 + breathe * 0.08));
              ag.addColorStop(0.55, hexToRgba("#38BDF8", 0.1));
              ag.addColorStop(1, "rgba(14,14,17,0)");
              ctx.fillStyle = ag;
              ctx.fillRect(0, 0, width, height);
              ctx.save();
              ctx.translate(focalX, focalY);
              ctx.rotate(Math.sin(phase * TAU) * 0.08);
              ctx.strokeStyle = hexToRgba("#818CF8", 0.34);
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.arc(0, 0, isDesktop ? 180 : 130, 0, TAU);
              ctx.stroke();
              ctx.restore();
              break;
            }

            case "murim-pagoda": {
              // Ink-wash mountain peaks + jade Scripture Pavilion pagoda + sea of clouds
              const mGrad = ctx.createLinearGradient(0, 0, 0, height);
              mGrad.addColorStop(0, "#081713");
              mGrad.addColorStop(0.55, "#0F2922");
              mGrad.addColorStop(1, "#050B09");
              ctx.fillStyle = mGrad;
              ctx.fillRect(width * 0.35, 0, width * 0.65, height);

              // Pale jade moon glow
              const jg = ctx.createRadialGradient(width * 0.75, height * 0.22, 10, width * 0.75, height * 0.22, 190);
              jg.addColorStop(0, "rgba(167,243,208,0.65)");
              jg.addColorStop(0.4, "rgba(16,185,129,0.22)");
              jg.addColorStop(1, "rgba(5,11,9,0)");
              ctx.fillStyle = jg;
              ctx.fillRect(width * 0.4, 0, width * 0.6, height * 0.7);

              // Distant mountain ridges
              ctx.fillStyle = "#091B16";
              ctx.beginPath();
              ctx.moveTo(width * 0.38, height * 0.85);
              ctx.lineTo(width * 0.56, height * 0.36);
              ctx.lineTo(width * 0.7, height * 0.62);
              ctx.lineTo(width * 0.86, height * 0.28);
              ctx.lineTo(width, height * 0.54);
              ctx.lineTo(width, height);
              ctx.lineTo(width * 0.38, height);
              ctx.closePath();
              ctx.fill();

              // 3-tier Jade Scripture Pagoda silhouette on cliff peak
              const px = width * 0.72;
              const py = height * 0.58;
              for (let tier = 0; tier < 3; tier++) {
                const tw = (isDesktop ? 132 : 98) - tier * 26;
                const ty = py - tier * 46;
                ctx.fillStyle = "#071410";
                ctx.fillRect(px - tw * 0.34, ty - 28, tw * 0.68, 28);
                // Glowing jade paper screen window inside pagoda
                ctx.fillStyle = hexToRgba("#34D399", 0.52 + breathe * 0.16);
                ctx.fillRect(px - 10, ty - 20, 20, 14);
                // Curved pagoda eaves
                ctx.fillStyle = "#11382C";
                ctx.beginPath();
                ctx.moveTo(px - tw * 0.62, ty - 26);
                ctx.quadraticCurveTo(px, ty - 46, px + tw * 0.62, ty - 26);
                ctx.lineTo(px + tw * 0.44, ty - 20);
                ctx.lineTo(px - tw * 0.44, ty - 20);
                ctx.closePath();
                ctx.fill();
              }

              // Swaying bamboo stalks in foreground right
              ctx.strokeStyle = "#0A221B";
              ctx.lineWidth = 4;
              for (let b = 0; b < 5; b++) {
                const bx = width * (0.86 + b * 0.028);
                const sway = Math.sin(phase * TAU + b) * 7;
                ctx.beginPath();
                ctx.moveTo(bx, height);
                ctx.quadraticCurveTo(bx + sway * 0.5, height * 0.5, bx + sway, height * 0.08);
                ctx.stroke();
              }
              break;
            }

            case "amethyst-spire": {
              drawBookcaseBay(
                width * 0.81,
                height * 0.12,
                width * 0.16,
                height * 0.82,
                5,
                "#0E0E18",
                "#2D2846",
                "#A855F7"
              );
              // Faceted amethyst crystal pillars
              for (const cxFrac of [0.58, 0.71]) {
                const cx = width * cxFrac;
                const cg = ctx.createLinearGradient(cx - 24, height * 0.12, cx + 24, height * 0.88);
                cg.addColorStop(0, hexToRgba("#C084FC", 0.55 + breathe * 0.15));
                cg.addColorStop(0.5, hexToRgba("#7E22CE", 0.35));
                cg.addColorStop(1, "rgba(7,7,11,0.1)");
                ctx.fillStyle = cg;
                ctx.beginPath();
                ctx.moveTo(cx, height * 0.1);
                ctx.lineTo(cx + 24, height * 0.24);
                ctx.lineTo(cx + 18, height * 0.88);
                ctx.lineTo(cx - 18, height * 0.88);
                ctx.lineTo(cx - 24, height * 0.24);
                ctx.closePath();
                ctx.fill();
              }
              break;
            }

            case "coastal-pavilion": {
              // Moonlit ocean horizon + periodic bioluminescent cyan wave lines
              const moonX = width * 0.73;
              const moonY = height * 0.24;
              const mg = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 170);
              mg.addColorStop(0, "rgba(224,242,254,0.92)");
              mg.addColorStop(0.35, "rgba(34,211,238,0.28)");
              mg.addColorStop(1, "rgba(4,8,18,0)");
              ctx.fillStyle = mg;
              ctx.fillRect(width * 0.36, 0, width * 0.64, height * 0.65);

              // Sea surface below 58%
              const seaG = ctx.createLinearGradient(0, height * 0.58, 0, height);
              seaG.addColorStop(0, "#081B33");
              seaG.addColorStop(1, "#040812");
              ctx.fillStyle = seaG;
              ctx.fillRect(width * 0.36, height * 0.58, width * 0.64, height * 0.42);

              for (let w = 0; w < 14; w++) {
                const wy = height * (0.6 + w * 0.027);
                const spread = 24 + w * 9;
                const shift = Math.sin(phase * TAU + w * 0.65) * 12;
                ctx.strokeStyle = hexToRgba("#67E8F9", 0.52 - w * 0.028);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(moonX - spread + shift, wy);
                ctx.lineTo(moonX + spread + shift, wy);
                ctx.stroke();
              }
              // Cliffside pavilion columns
              ctx.fillStyle = "#060E1C";
              ctx.fillRect(width * 0.48, 0, 14, height);
              ctx.fillRect(width * 0.9, 0, 16, height);
              break;
            }

            case "sundial-vault": {
              drawBookcaseBay(
                width * 0.8,
                height * 0.16,
                width * 0.17,
                height * 0.78,
                5,
                "#18120A",
                "#3E2F1B",
                "#F59E0B"
              );
              // Bronze oculus dome pouring golden god-rays
              const ox = width * 0.67;
              const oy = height * 0.14;
              const ray = ctx.createLinearGradient(ox, oy, width * 0.52, height);
              ray.addColorStop(0, `rgba(253,230,138,${0.62 + breathe * 0.15})`);
              ray.addColorStop(0.45, "rgba(245,158,11,0.22)");
              ray.addColorStop(1, "rgba(11,9,5,0)");
              ctx.fillStyle = ray;
              ctx.beginPath();
              ctx.moveTo(ox - 38, 0);
              ctx.lineTo(ox + 48, 0);
              ctx.lineTo(width * 0.76, height);
              ctx.lineTo(width * 0.44, height);
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = hexToRgba("#F59E0B", 0.45);
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(width * 0.64, height * 0.5, isDesktop ? 128 : 94, 0, TAU);
              ctx.stroke();
              break;
            }

            case "brutalist-gallery": {
              // Tadao Ando concrete gallery wall + crisp architectural skylight beam
              ctx.fillStyle = "#141418";
              ctx.fillRect(width * 0.46, height * 0.08, width * 0.48, height * 0.84);
              drawBookcaseBay(
                width * 0.78,
                height * 0.18,
                width * 0.15,
                height * 0.7,
                4,
                "#101014",
                "#2E2E38",
                "#E4E4E7"
              );
              const beam = ctx.createLinearGradient(width * 0.7, 0, width * 0.52, height);
              beam.addColorStop(0, `rgba(250,250,250,${0.36 + breathe * 0.1})`);
              beam.addColorStop(1, "rgba(9,9,11,0)");
              ctx.fillStyle = beam;
              ctx.beginPath();
              ctx.moveTo(width * 0.65, 0);
              ctx.lineTo(width * 0.75, 0);
              ctx.lineTo(width * 0.6, height);
              ctx.lineTo(width * 0.46, height);
              ctx.closePath();
              ctx.fill();
              break;
            }
          }

          // 3. Strictly Periodic (T = 6.0s) Environmental Motion Layer
          if (scene.particles === "rain-glass") {
            ctx.strokeStyle = "rgba(186, 210, 255, 0.34)";
            ctx.lineWidth = 1.2;
            for (const p of particles) {
              const u = (p.y + phase * p.cycles) % 1;
              const fade = Math.sin(u * Math.PI);
              const rx = width * (p.x - u * 0.06);
              const ry = height * u;
              ctx.globalAlpha = fade * p.alpha;
              ctx.beginPath();
              ctx.moveTo(rx, ry);
              ctx.lineTo(rx - 7, ry + 22);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          } else if (scene.particles === "winter-snow" || scene.particles === "winter-snow-day") {
            const snowColor = scene.particles === "winter-snow-day" ? "#FFFFFF" : "#F7F0E2";
            for (const p of particles) {
              const u = (p.y + phase) % 1;
              const fade = Math.sin(u * Math.PI);
              const sx = width * (p.x + Math.sin(phase * TAU + p.phase) * p.ampX);
              const sy = height * u;
              ctx.fillStyle = hexToRgba(snowColor, fade * (0.45 + p.alpha * 0.45));
              ctx.beginPath();
              ctx.arc(sx, sy, p.r * 1.15, 0, TAU);
              ctx.fill();
            }
          } else if (scene.particles === "valley-clouds") {
            for (let c = 0; c < 4; c++) {
              const cx = width * (0.62 + 0.14 * Math.sin(phase * TAU + c * 1.55));
              const cy = height * (0.64 + c * 0.075);
              const cg = ctx.createRadialGradient(cx, cy, 12, cx, cy, width * 0.28);
              cg.addColorStop(0, "rgba(209,250,229,0.13)");
              cg.addColorStop(1, "rgba(5,11,9,0)");
              ctx.fillStyle = cg;
              ctx.fillRect(width * 0.35, height * 0.42, width * 0.65, height * 0.58);
            }
          } else if (scene.particles === "maple-leaves" || scene.particles === "blossom-petals") {
            const leafColor = scene.particles === "maple-leaves" ? "#C94A29" : "#A855F7";
            for (let i = 0; i < 24; i++) {
              const p = particles[i];
              const u = (p.y + phase) % 1;
              const fade = Math.sin(u * Math.PI);
              const lx = width * (p.x + Math.sin(phase * TAU + p.phase) * 0.03);
              const ly = height * u;
              ctx.save();
              ctx.translate(lx, ly);
              ctx.rotate(phase * TAU + p.phase);
              ctx.fillStyle = hexToRgba(leafColor, fade * 0.58);
              ctx.beginPath();
              ctx.ellipse(0, 0, p.r * 2.1, p.r * 1.05, 0, 0, TAU);
              ctx.fill();
              ctx.restore();
            }
          } else {
            // Lantern dust, embers, fireflies, stardust, sand motes — strictly periodic elliptic orbits
            const moteColor =
              scene.particles.includes("ember")
                ? "#FB7185"
                : scene.particles === "fireflies"
                  ? "#F9E2AF"
                  : scene.mode === "light"
                    ? "#B07D3B"
                    : scene.highlight;
            for (const p of particles) {
              const mx = width * (p.x + Math.cos(phase * TAU * p.cycles + p.phase) * p.ampX);
              const my = height * (p.y + Math.sin(phase * TAU * p.cycles + p.phase) * p.ampY);
              const pulse = 0.55 + 0.45 * Math.sin(phase * TAU + p.phase);
              ctx.fillStyle = hexToRgba(moteColor, p.alpha * pulse * 0.78);
              ctx.beginPath();
              ctx.arc(mx, my, p.r, 0, TAU);
              ctx.fill();
            }
          }

          // 4. Left & Bottom Readability Safe-Area Vignette (guarantees low-detail quiet negative space behind text!)
          if (isDesktop) {
            const leftSafe = ctx.createLinearGradient(0, 0, width * 0.64, 0);
            leftSafe.addColorStop(0, scene.bg);
            leftSafe.addColorStop(0.46, hexToRgba(scene.bg, 0.94));
            leftSafe.addColorStop(0.76, hexToRgba(scene.bg, 0.48));
            leftSafe.addColorStop(1, hexToRgba(scene.bg, 0));
            ctx.fillStyle = leftSafe;
            ctx.fillRect(0, 0, width * 0.66, height);
          } else {
            const topBottomSafe = ctx.createLinearGradient(0, 0, 0, height);
            topBottomSafe.addColorStop(0, hexToRgba(scene.bg, 0.88));
            topBottomSafe.addColorStop(0.38, hexToRgba(scene.bg, 0.42));
            topBottomSafe.addColorStop(0.76, hexToRgba(scene.bg, 0.75));
            topBottomSafe.addColorStop(1, scene.bg);
            ctx.fillStyle = topBottomSafe;
            ctx.fillRect(0, 0, width, height);
          }

          const bottomJoin = ctx.createLinearGradient(0, height * 0.78, 0, height);
          bottomJoin.addColorStop(0, hexToRgba(scene.bg, 0));
          bottomJoin.addColorStop(1, scene.bg);
          ctx.fillStyle = bottomJoin;
          ctx.fillRect(0, height * 0.78, width, height * 0.22);

          // 5. Fine tactile grain
          if (grainPattern) {
            ctx.fillStyle = grainPattern;
            ctx.fillRect(0, 0, width, height);
          }
        }

        // Draw exact t = 0 frame & capture WebP poster first (100% frame-0 match!)
        drawFrame(0);
        const posterDataUrl = canvas.toDataURL("image/webp", 0.84);

        // Simultaneously record 6.000s (144 frames @ 24fps) into silent VP9 WebM + H.264 MP4
        const stream = canvas.captureStream(24);
        const webmChunks = [];
        const mp4Chunks = [];

        const recWebm = new MediaRecorder(stream, {
          mimeType: "video/webm;codecs=vp9",
          videoBitsPerSecond: webmBps,
        });
        const recMp4 = new MediaRecorder(stream, {
          mimeType: "video/mp4;codecs=avc1.42E01E",
          videoBitsPerSecond: mp4Bps,
        });

        recWebm.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) webmChunks.push(e.data);
        };
        recMp4.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) mp4Chunks.push(e.data);
        };

        const webmDone = new Promise((res) => {
          recWebm.onstop = async () => {
            const blob = new Blob(webmChunks, { type: "video/webm" });
            const ab = await blob.arrayBuffer();
            const bytes = new Uint8Array(ab);
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) {
              bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            }
            res(btoa(bin));
          };
        });
        const mp4Done = new Promise((res) => {
          recMp4.onstop = async () => {
            const blob = new Blob(mp4Chunks, { type: "video/mp4" });
            const ab = await blob.arrayBuffer();
            const bytes = new Uint8Array(ab);
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) {
              bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            }
            res(btoa(bin));
          };
        });

        const DURATION_MS = 6000;
        recWebm.start();
        recMp4.start();
        const t0 = performance.now();

        await new Promise((resolveLoop) => {
          function step() {
            const elapsed = performance.now() - t0;
            if (elapsed >= DURATION_MS) {
              drawFrame(0); // exact loop closure frame
              recWebm.stop();
              recMp4.stop();
              resolveLoop();
              return;
            }
            drawFrame((elapsed % DURATION_MS) / DURATION_MS);
            requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        });

        const [webmB64, mp4B64] = await Promise.all([webmDone, mp4Done]);
        stream.getTracks().forEach((t) => t.stop());

        return {
          posterB64: posterDataUrl.split(",")[1],
          webmB64,
          mp4B64,
          audioTracks: stream.getAudioTracks().length,
        };
      },
      { scene, variant, width, height, webmBps, mp4Bps, port }
    );

    const dir = path.join(OUT_ROOT, scene.id);
    fs.mkdirSync(dir, { recursive: true });

    const posterBuf = Buffer.from(payload.posterB64, "base64");
    const webmBuf = Buffer.from(payload.webmB64, "base64");
    const mp4Buf = Buffer.from(payload.mp4B64, "base64");

    const posterFile = `poster-${variant}.webp`;
    const webmFile = `loop-${variant}.webm`;
    const mp4File = `loop-${variant}.mp4`;

    fs.writeFileSync(path.join(dir, posterFile), posterBuf);
    fs.writeFileSync(path.join(dir, webmFile), webmBuf);
    fs.writeFileSync(path.join(dir, mp4File), mp4Buf);

    return {
      variant,
      width,
      height,
      durationSec: 6.0,
      fps: 24,
      audioTracks: payload.audioTracks,
      poster: {
        url: `/hero-scenes/${scene.id}/${posterFile}`,
        bytes: posterBuf.length,
        sha256: sha256Short(posterBuf),
      },
      webm: {
        url: `/hero-scenes/${scene.id}/${webmFile}`,
        bytes: webmBuf.length,
        codec: "vp9",
        sha256: sha256Short(webmBuf),
      },
      mp4: {
        url: `/hero-scenes/${scene.id}/${mp4File}`,
        bytes: mp4Buf.length,
        codec: "avc1.42E01E",
        sha256: sha256Short(mp4Buf),
      },
    };
  } finally {
    await page.close();
  }
}

async function main() {
  const { server, port } = await startStaticServer();
  const browser = await chromium.launch({
    headless: true,
    executablePath: resolveEdgePath(),
  });

  const jobs = [];
  for (const scene of SCENES) {
    jobs.push({ scene, variant: "desktop" });
    jobs.push({ scene, variant: "mobile" });
  }

  const resultsByTheme = {};
  const CONCURRENCY = 8;
  console.log(`[Scenes] Generating ${jobs.length} variants across ${SCENES.length} themes (concurrency=${CONCURRENCY})...`);

  try {
    for (let i = 0; i < jobs.length; i += CONCURRENCY) {
      const batch = jobs.slice(i, i + CONCURRENCY);
      const batchOut = await Promise.all(
        batch.map(async ({ scene, variant }) => {
          const info = await renderSceneVariant(browser, port, scene, variant);
          return { scene, info };
        })
      );
      for (const { scene, info } of batchOut) {
        if (!resultsByTheme[scene.id]) {
          resultsByTheme[scene.id] = {
            themeId: scene.id,
            title: scene.title,
            mode: scene.mode,
            provenance: scene.provenance,
            license: "First-party MommyScans original artwork (authorized commercial use)",
            revision: "2026.12.24-v1",
          };
        }
        resultsByTheme[scene.id][info.variant] = info;
      }
      console.log(`[Scenes] Completed ${Math.min(i + CONCURRENCY, jobs.length)} / ${jobs.length}`);
    }

    const manifest = {
      generatedAt: new Date().toISOString(),
      totalThemes: SCENES.length,
      loopDurationSec: 6.0,
      fps: 24,
      audioIncluded: false,
      scenes: resultsByTheme,
    };
    fs.writeFileSync(path.join(OUT_ROOT, "manifest.json"), JSON.stringify(manifest, null, 2));
    console.log(`[Scenes] SUCCESS! Wrote 114 files + public/hero-scenes/manifest.json`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("[Scenes FAILED]", err);
  process.exitCode = 1;
});
