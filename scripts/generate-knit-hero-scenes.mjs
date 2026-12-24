/**
 * Generates:
 *  1. High-DPI 2x Retina seamless WebP tiles (public/textures/knit/<id>/jacquard-band.webp, 576x864 -> 288x432 CSS px)
 *     for zero-CPU GPU texture blitting during 60fps scrolling.
 *  2. Five distinct cozy winter hero scenes (desktop 1280x640 + mobile 640x800 WebP posters + 6.0s silent VP9 WebM & H.264 MP4 loops)
 *     for red-knit, pine-knit, navy-knit, nordic-knit, and cream-knit, merged into public/hero-scenes/manifest.json.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const TEXTURE_ROOT = path.join(ROOT, "public", "textures", "knit");
const HERO_ROOT = path.join(ROOT, "public", "hero-scenes");

function resolveEdgePath() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Edge executable found");
}

function sha256Short(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);
}

const KNIT_SCENES = [
  {
    id: "red-knit",
    title: "Cranberry Fireside Cabin",
    mode: "dark",
    bg: "#48101A",
    bgOuter: "#2C0910",
    skyTop: "#1C1326",
    skyBot: "#422133",
    wood: "#35161B",
    woodHi: "#5E2630",
    blanket: "#8F2D3D",
    blanketStripe: "#F3E5D0",
    blanketAccent: "#2F6F52",
    glow: "#FF9E64",
    snow: "#FAF2E6",
    sceneKind: "fireside-cabin",
    provenance:
      "Original MommyScans cedar fireside cabin & Fair Isle wool throw illustration + periodic 6s hearth ember & window snowfall loop",
  },
  {
    id: "pine-knit",
    title: "Evergreen Timberline Lodge",
    mode: "dark",
    bg: "#0F291E",
    bgOuter: "#091912",
    skyTop: "#0B1D24",
    skyBot: "#1B3B32",
    wood: "#1C241B",
    woodHi: "#324434",
    blanket: "#245C45",
    blanketStripe: "#EFE5D2",
    blanketAccent: "#A83344",
    glow: "#F2C97D",
    snow: "#F4EFE4",
    sceneKind: "timberline-lodge",
    provenance:
      "Original MommyScans evergreen timberline library lodge & brass lantern matte + periodic 6s spruce snowfall & lantern glow loop",
  },
  {
    id: "navy-knit",
    title: "Midnight Nordic Chalet",
    mode: "dark",
    bg: "#0F1C31",
    bgOuter: "#08101E",
    skyTop: "#070E1F",
    skyBot: "#182D52",
    wood: "#162033",
    woodHi: "#283A5A",
    blanket: "#2B4E80",
    blanketStripe: "#E8EFFA",
    blanketAccent: "#D6685E",
    glow: "#F29B8E",
    snow: "#F0F5FC",
    sceneKind: "nordic-chalet",
    provenance:
      "Original MommyScans A-frame midnight alpine chalet & crescent moon vista + periodic 6s starlight & alpine snow loop",
  },
  {
    id: "nordic-knit",
    title: "Frost Fjord Reading Room",
    mode: "dark",
    bg: "#1E2935",
    bgOuter: "#141C25",
    skyTop: "#131E2B",
    skyBot: "#2A3E52",
    wood: "#25303C",
    woodHi: "#3D4F61",
    blanket: "#455F78",
    blanketStripe: "#E6EDF4",
    blanketAccent: "#86B6D0",
    glow: "#9AD2EC",
    snow: "#F0F4F8",
    sceneKind: "fjord-study",
    provenance:
      "Original MommyScans Scandinavian fjord study & glacier aurora matte + periodic 6s aurora ribbon & frost crystal loop",
  },
  {
    id: "cream-knit",
    title: "Ivory Cashmere Reading Nook",
    mode: "light",
    bg: "#EDE3D1",
    bgOuter: "#DDD0B9",
    skyTop: "#CEDCE8",
    skyBot: "#EFE9DD",
    wood: "#B9A182",
    woodHi: "#D6C3A8",
    blanket: "#F4ECE0",
    blanketStripe: "#9A8264",
    blanketAccent: "#8B2635",
    glow: "#E6A964",
    snow: "#FFFFFF",
    sceneKind: "cashmere-nook",
    provenance:
      "Original MommyScans sunlit ivory cashmere bay-window reading nook & steaming ceramic mug matte + periodic 6s steam wisp & daylight snow loop",
  },
];

async function rasterizeJacquardWebps(browser) {
  const out = {};
  for (const s of KNIT_SCENES) {
    const svgPath = path.join(TEXTURE_ROOT, s.id, "jacquard-band.svg");
    const svgRaw = fs.readFileSync(svgPath, "utf8");
    const page = await browser.newPage({
      viewport: { width: 288, height: 432 },
      deviceScaleFactor: 2, // 576x864 Retina tile!
    });
    await page.setContent(
      `<!doctype html><html><body style="margin:0;padding:0;overflow:hidden">${svgRaw}</body></html>`,
      { waitUntil: "load" }
    );
    const pngBuf = await page.screenshot({ type: "png" });
    // Convert PNG to high-craft WebP in canvas inside same page
    const webpB64 = await page.evaluate(async (b64) => {
      const img = new Image();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
        img.src = `data:image/png;base64,${b64}`;
      });
      const c = document.createElement("canvas");
      c.width = 576;
      c.height = 864;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 576, 864);
      return c.toDataURL("image/webp", 0.9).split(",")[1];
    }, pngBuf.toString("base64"));
    const webpBuf = Buffer.from(webpB64, "base64");
    fs.writeFileSync(path.join(TEXTURE_ROOT, s.id, "jacquard-band.webp"), webpBuf);
    out[s.id] = webpBuf.length;
    await page.close();
  }
  return out;
}

async function renderHeroVariant(browser, scene, variant) {
  const width = variant === "desktop" ? 1280 : 640;
  const height = variant === "desktop" ? 640 : 800;
  const webmBps = variant === "desktop" ? 880_000 : 480_000;
  const mp4Bps = variant === "desktop" ? 980_000 : 540_000;

  const page = await browser.newPage({ viewport: { width, height } });
  try {
    await page.setContent("<!doctype html><html><body style='margin:0;background:#000'></body></html>");
    const payload = await page.evaluate(
      async ({ scene, variant, width, height, webmBps, mp4Bps }) => {
        const TAU = Math.PI * 2;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        document.body.appendChild(canvas);
        const ctx = canvas.getContext("2d", { alpha: false });

        let seed = 0;
        for (let i = 0; i < scene.id.length; i++) seed = (seed * 33 + scene.id.charCodeAt(i)) >>> 0;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        function rgba(hex, a) {
          const c = hex.replace("#", "");
          return `rgba(${parseInt(c.slice(0, 2), 16)},${parseInt(c.slice(2, 4), 16)},${parseInt(c.slice(4, 6), 16)},${a})`;
        }

        const flakes = Array.from({ length: variant === "desktop" ? 56 : 40 }, () => ({
          x: rand(),
          y: rand(),
          r: 1.2 + rand() * 2.6,
          sway: 0.012 + rand() * 0.025,
          phase: rand() * TAU,
          cycles: rand() > 0.45 ? 1 : 2,
          alpha: 0.35 + rand() * 0.55,
        }));

        const books = Array.from({ length: 18 }, () => ({
          w: 14 + rand() * 12,
          h: 52 + rand() * 28,
          tone: rand(),
        }));

        // Window geometry located on right 58% on desktop (preserving clean low-detail reading zone on left!)
        const winX = variant === "desktop" ? width * 0.44 : width * 0.12;
        const winY = variant === "desktop" ? height * 0.09 : height * 0.1;
        const winW = variant === "desktop" ? width * 0.49 : width * 0.76;
        const winH = variant === "desktop" ? height * 0.68 : height * 0.54;

        function drawKnitStitchStrip(x0, y0, w, yStep, color, alpha) {
          ctx.save();
          ctx.strokeStyle = rgba(color, alpha);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let x = x0; x < x0 + w; x += 10) {
            ctx.moveTo(x + 1, y0);
            ctx.lineTo(x + 4.5, y0 + yStep);
            ctx.moveTo(x + 8.5, y0);
            ctx.lineTo(x + 5, y0 + yStep);
          }
          ctx.stroke();
          ctx.restore();
        }

        function drawFrame(progress) {
          const angle = progress * TAU;

          // 1. Cozy Interior Wall Base (left text area kept clean, calm, high-legibility!)
          const wallGrad = ctx.createLinearGradient(0, 0, width, height);
          wallGrad.addColorStop(0, scene.bgOuter);
          wallGrad.addColorStop(0.52, scene.bg);
          wallGrad.addColorStop(1, scene.bgOuter);
          ctx.fillStyle = wallGrad;
          ctx.fillRect(0, 0, width, height);

          // Subtle woven wool texture lines on interior wall
          for (let y = 18; y < height; y += 28) {
            drawKnitStitchStrip(0, y, width, 5, scene.blanketStripe, scene.mode === "light" ? 0.09 : 0.055);
          }

          // 2. Window View Outside (Distinct world per theme!)
          ctx.save();
          ctx.beginPath();
          if (scene.sceneKind === "nordic-chalet") {
            // Tall A-Frame Chalet Window!
            ctx.moveTo(winX + winW * 0.5, winY - 12);
            ctx.lineTo(winX + winW, winY + winH);
            ctx.lineTo(winX, winY + winH);
            ctx.closePath();
          } else if (scene.sceneKind === "cashmere-nook") {
            // Arched Sunlit Bay Window!
            ctx.roundRect(winX, winY, winW, winH, [winW * 0.24, winW * 0.24, 10, 10]);
          } else {
            ctx.roundRect(winX, winY, winW, winH, 12);
          }
          ctx.clip();

          const sky = ctx.createLinearGradient(0, winY, 0, winY + winH);
          sky.addColorStop(0, scene.skyTop);
          sky.addColorStop(1, scene.skyBot);
          ctx.fillStyle = sky;
          ctx.fillRect(winX, winY, winW, winH);

          // Theme-specific exterior landscape
          if (scene.sceneKind === "fireside-cabin") {
            // Rolling snow hills + warm distant village cabin light + pine silhouettes
            ctx.fillStyle = "#2A1826";
            ctx.beginPath();
            ctx.moveTo(winX, winY + winH * 0.72);
            ctx.quadraticCurveTo(winX + winW * 0.35, winY + winH * 0.56, winX + winW, winY + winH * 0.68);
            ctx.lineTo(winX + winW, winY + winH);
            ctx.lineTo(winX, winY + winH);
            ctx.fill();

            for (let i = 0; i < 6; i++) {
              const tx = winX + winW * (0.14 + i * 0.15);
              const ty = winY + winH * (0.48 + (i % 2) * 0.06);
              ctx.fillStyle = "#1D2E28";
              for (let tier = 0; tier < 3; tier++) {
                ctx.beginPath();
                ctx.moveTo(tx, ty + tier * 18);
                ctx.lineTo(tx - 18 - tier * 7, ty + 34 + tier * 20);
                ctx.lineTo(tx + 18 + tier * 7, ty + 34 + tier * 20);
                ctx.closePath();
                ctx.fill();
              }
            }
          } else if (scene.sceneKind === "timberline-lodge") {
            // Dense layered snow-laden evergreen forest ridges
            for (let layer = 0; layer < 3; layer++) {
              ctx.fillStyle = layer === 0 ? "#132C24" : layer === 1 ? "#0E221B" : "#091712";
              const base = winY + winH * (0.52 + layer * 0.15);
              ctx.fillRect(winX, base, winW, winH);
              const count = 9 + layer * 2;
              for (let i = 0; i <= count; i++) {
                const tx = winX + (i / count) * winW;
                const th = 48 + ((i * 19 + layer * 13) % 34);
                ctx.beginPath();
                ctx.moveTo(tx, base - th);
                ctx.lineTo(tx - 24, base + 8);
                ctx.lineTo(tx + 24, base + 8);
                ctx.closePath();
                ctx.fill();
              }
            }
          } else if (scene.sceneKind === "nordic-chalet") {
            // Crescent moon + twin snow-capped alpine peaks
            ctx.fillStyle = "#E8EFFA";
            ctx.beginPath();
            ctx.arc(winX + winW * 0.62, winY + winH * 0.28, 24, 0, TAU);
            ctx.fill();
            ctx.fillStyle = scene.skyTop;
            ctx.beginPath();
            ctx.arc(winX + winW * 0.65, winY + winH * 0.26, 21, 0, TAU);
            ctx.fill();

            ctx.fillStyle = "#1D3358";
            ctx.beginPath();
            ctx.moveTo(winX, winY + winH);
            ctx.lineTo(winX + winW * 0.34, winY + winH * 0.44);
            ctx.lineTo(winX + winW * 0.58, winY + winH * 0.72);
            ctx.lineTo(winX + winW * 0.76, winY + winH * 0.48);
            ctx.lineTo(winX + winW, winY + winH);
            ctx.closePath();
            ctx.fill();
          } else if (scene.sceneKind === "fjord-study") {
            // Animated glacier aurora borealis ribbon + dark fjord water reflections
            for (let b = 0; b < 3; b++) {
              const sway = Math.sin(angle + b * 1.4) * 18;
              const aurGrad = ctx.createLinearGradient(winX, winY + 20, winX, winY + winH * 0.58);
              aurGrad.addColorStop(0, "rgba(134,182,208,0)");
              aurGrad.addColorStop(0.5, `rgba(134,182,208,${0.18 - b * 0.04})`);
              aurGrad.addColorStop(1, "rgba(134,182,208,0)");
              ctx.fillStyle = aurGrad;
              ctx.beginPath();
              ctx.moveTo(winX, winY + winH * (0.28 + b * 0.07));
              ctx.bezierCurveTo(
                winX + winW * 0.33,
                winY + winH * 0.16 + sway,
                winX + winW * 0.66,
                winY + winH * 0.42 - sway,
                winX + winW,
                winY + winH * (0.25 + b * 0.06)
              );
              ctx.lineTo(winX + winW, winY + winH * 0.62);
              ctx.lineTo(winX, winY + winH * 0.62);
              ctx.closePath();
              ctx.fill();
            }
            // Fjord cliffs & water horizon
            ctx.fillStyle = "#14202C";
            ctx.fillRect(winX, winY + winH * 0.68, winW, winH * 0.32);
          } else if (scene.sceneKind === "cashmere-nook") {
            // Soft sunlit birch trees & snowy garden hills
            ctx.fillStyle = "#F7F4EC";
            ctx.beginPath();
            ctx.moveTo(winX, winY + winH * 0.72);
            ctx.quadraticCurveTo(winX + winW * 0.48, winY + winH * 0.58, winX + winW, winY + winH * 0.7);
            ctx.lineTo(winX + winW, winY + winH);
            ctx.lineTo(winX, winY + winH);
            ctx.fill();

            ctx.strokeStyle = "rgba(145,126,104,0.48)";
            ctx.lineWidth = 5;
            for (const bx of [0.24, 0.74, 0.86]) {
              ctx.beginPath();
              ctx.moveTo(winX + winW * bx, winY + winH * 0.75);
              ctx.lineTo(winX + winW * bx, winY + winH * 0.16);
              ctx.stroke();
            }
          }

          // Periodic seamless snowfall outside the window!
          for (const f of flakes) {
            const fy = winY + (((f.y + progress * f.cycles) % 1) * winH);
            const fx = winX + ((f.x + Math.sin(angle * f.cycles + f.phase) * f.sway + 1) % 1) * winW;
            ctx.fillStyle = rgba(scene.snow, f.alpha);
            ctx.beginPath();
            ctx.arc(fx, fy, f.r, 0, TAU);
            ctx.fill();
          }

          // Frosted corner glaze + timber window mullions
          ctx.strokeStyle = scene.wood;
          ctx.lineWidth = 9;
          if (scene.sceneKind !== "nordic-chalet") {
            ctx.beginPath();
            ctx.moveTo(winX + winW * 0.5, winY);
            ctx.lineTo(winX + winW * 0.5, winY + winH);
            ctx.moveTo(winX, winY + winH * 0.52);
            ctx.lineTo(winX + winW, winY + winH * 0.52);
            ctx.stroke();
          }
          ctx.restore();

          // Window frame border
          ctx.strokeStyle = scene.woodHi;
          ctx.lineWidth = 7;
          ctx.beginPath();
          if (scene.sceneKind === "nordic-chalet") {
            ctx.moveTo(winX + winW * 0.5, winY - 12);
            ctx.lineTo(winX + winW, winY + winH);
            ctx.lineTo(winX, winY + winH);
            ctx.closePath();
          } else if (scene.sceneKind === "cashmere-nook") {
            ctx.roundRect(winX, winY, winW, winH, [winW * 0.24, winW * 0.24, 10, 10]);
          } else {
            ctx.roundRect(winX, winY, winW, winH, 12);
          }
          ctx.stroke();

          // 3. Cozy Window Reading Bench + Stacked Manga Volumes + Folded Knitted Throw Blanket!
          const sillY = winY + winH;
          ctx.fillStyle = scene.wood;
          ctx.beginPath();
          ctx.roundRect(winX - 18, sillY - 4, winW + 36, height - sillY + 20, 8);
          ctx.fill();

          // Stacked manga books on left of bench
          let bookCursor = winX + 18;
          for (let i = 0; i < 6; i++) {
            const bk = books[i];
            ctx.fillStyle = i % 2 === 0 ? scene.blanket : scene.woodHi;
            ctx.fillRect(bookCursor, sillY - bk.h, bk.w, bk.h - 4);
            ctx.fillStyle = rgba(scene.blanketStripe, 0.65);
            ctx.fillRect(bookCursor + 2, sillY - bk.h + 8, bk.w - 4, 3);
            bookCursor += bk.w + 3;
          }

          // Folded Fair Isle / Cable Knitted Blanket Draped Over Bench!
          const blX = winX + winW * 0.44;
          const blW = winW * 0.42;
          const blH = Math.min(110, height - sillY + 14);
          ctx.fillStyle = scene.blanket;
          ctx.beginPath();
          ctx.roundRect(blX, sillY - 14, blW, blH, 10);
          ctx.fill();
          // Woven stripe & stitches on folded blanket
          ctx.fillStyle = scene.blanketStripe;
          ctx.fillRect(blX, sillY + 8, blW, 9);
          ctx.fillStyle = scene.blanketAccent;
          ctx.fillRect(blX, sillY + 22, blW, 5);
          drawKnitStitchStrip(blX + 6, sillY + 34, blW - 12, 6, scene.blanketStripe, 0.8);

          // Steaming Ceramic Mug + Periodic Warm Glow / Steam Wisps
          const mugX = winX + winW * 0.33;
          const mugY = sillY - 28;
          ctx.fillStyle = scene.blanketStripe;
          ctx.beginPath();
          ctx.roundRect(mugX, mugY, 22, 24, 4);
          ctx.fill();
          for (let s = 0; s < 3; s++) {
            const sp = (progress + s / 3) % 1;
            const sx = mugX + 11 + Math.sin(angle + s * 2) * 5;
            const sy = mugY - 6 - sp * 28;
            ctx.strokeStyle = rgba(scene.blanketStripe, (1 - sp) * 0.42);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sx, sy, 3 + sp * 4, 0, Math.PI);
            ctx.stroke();
          }

          // Ambient warm lamp/hearth glow pulse (periodic sin(angle))
          const pulse = 0.16 + Math.sin(angle) * 0.035;
          const glow = ctx.createRadialGradient(
            winX + winW * 0.35,
            sillY - 10,
            12,
            winX + winW * 0.35,
            sillY - 10,
            winW * 0.72
          );
          glow.addColorStop(0, rgba(scene.glow, pulse));
          glow.addColorStop(1, rgba(scene.glow, 0));
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, width, height);

          // Left readability scrim so Hero text always has clean, calm contrast
          const leftScrim = ctx.createLinearGradient(0, 0, width * 0.56, 0);
          leftScrim.addColorStop(0, rgba(scene.bgOuter, 0.92));
          leftScrim.addColorStop(0.68, rgba(scene.bgOuter, 0.68));
          leftScrim.addColorStop(1, rgba(scene.bgOuter, 0));
          ctx.fillStyle = leftScrim;
          ctx.fillRect(0, 0, width * 0.58, height);
        }

        // Exact frame-0 WebP poster
        drawFrame(0);
        const posterB64 = canvas.toDataURL("image/webp", 0.84).split(",")[1];

        // 6.0s silent WebM + MP4 capture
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
        recWebm.ondataavailable = (e) => e.data?.size && webmChunks.push(e.data);
        recMp4.ondataavailable = (e) => e.data?.size && mp4Chunks.push(e.data);

        const toB64 = (chunks, type) =>
          new Promise((res) => {
            const finish = async () => {
              const ab = await new Blob(chunks, { type }).arrayBuffer();
              const bytes = new Uint8Array(ab);
              let bin = "";
              for (let i = 0; i < bytes.length; i += 0x8000) {
                bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
              }
              res(btoa(bin));
            };
            if (type === "video/webm") recWebm.onstop = finish;
            else recMp4.onstop = finish;
          });

        const webmDone = toB64(webmChunks, "video/webm");
        const mp4Done = toB64(mp4Chunks, "video/mp4");

        const DURATION_MS = 6000;
        recWebm.start();
        recMp4.start();
        const t0 = performance.now();

        await new Promise((resolveLoop) => {
          function step() {
            const elapsed = performance.now() - t0;
            if (elapsed >= DURATION_MS) {
              drawFrame(0);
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
          posterB64,
          webmB64,
          mp4B64,
          audioTracks: stream.getAudioTracks().length,
        };
      },
      { scene, variant, width, height, webmBps, mp4Bps }
    );

    const dir = path.join(HERO_ROOT, scene.id);
    fs.mkdirSync(dir, { recursive: true });

    const posterBuf = Buffer.from(payload.posterB64, "base64");
    const webmBuf = Buffer.from(payload.webmB64, "base64");
    const mp4Buf = Buffer.from(payload.mp4B64, "base64");

    fs.writeFileSync(path.join(dir, `poster-${variant}.webp`), posterBuf);
    fs.writeFileSync(path.join(dir, `loop-${variant}.webm`), webmBuf);
    fs.writeFileSync(path.join(dir, `loop-${variant}.mp4`), mp4Buf);

    return {
      variant,
      width,
      height,
      durationSec: 6.0,
      fps: 24,
      audioTracks: payload.audioTracks,
      poster: {
        url: `/hero-scenes/${scene.id}/poster-${variant}.webp`,
        bytes: posterBuf.length,
        sha256: sha256Short(posterBuf),
      },
      webm: {
        url: `/hero-scenes/${scene.id}/loop-${variant}.webm`,
        bytes: webmBuf.length,
        codec: "vp9",
        sha256: sha256Short(webmBuf),
      },
      mp4: {
        url: `/hero-scenes/${scene.id}/loop-${variant}.mp4`,
        bytes: mp4Buf.length,
        codec: "avc1.42E01E",
        sha256: sha256Short(mp4Buf),
      },
    };
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({
  executablePath: resolveEdgePath(),
  headless: true,
});

try {
  const webpTileSizes = await rasterizeJacquardWebps(browser);
  console.log("[Knit Textiles] 2x Retina WebP tile bytes:", webpTileSizes);

  const jobs = [];
  for (const s of KNIT_SCENES) {
    jobs.push({ scene: s, variant: "desktop" });
    jobs.push({ scene: s, variant: "mobile" });
  }

  // Run all 10 scene jobs in parallel (takes ~6.5s total!)
  const results = await Promise.all(
    jobs.map(async ({ scene, variant }) => ({
      scene,
      info: await renderHeroVariant(browser, scene, variant),
    }))
  );

  const manifestPath = path.join(HERO_ROOT, "manifest.json");
  const existingManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  for (const { scene, info } of results) {
    if (!existingManifest.scenes[scene.id]) {
      existingManifest.scenes[scene.id] = {
        themeId: scene.id,
        title: scene.title,
        mode: scene.mode,
        provenance: scene.provenance,
        license: "First-party MommyScans original artwork (authorized commercial use)",
        revision: "2026.12.25-knit-v1",
      };
    }
    existingManifest.scenes[scene.id][info.variant] = info;
  }
  existingManifest.totalThemes = Object.keys(existingManifest.scenes).length;
  existingManifest.generatedAt = new Date().toISOString();

  fs.writeFileSync(manifestPath, JSON.stringify(existingManifest, null, 2));
  console.log(`[Knit Hero Scenes] SUCCESS! Manifest now covers ${existingManifest.totalThemes} themes.`);
} finally {
  await browser.close();
}
