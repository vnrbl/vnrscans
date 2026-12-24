import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const phase = process.argv.includes("--after") ? "after" : "before";
const PORT = Number(process.env.TYPO_QA_PORT || 3431);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.resolve(`docs/qa/typography-${phase}`);
fs.mkdirSync(OUT_DIR, { recursive: true });

function resolveEdgePath() {
  for (const c of [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ]) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function measureRoute(page, routePath, label, themeKey = "obsidian", viewport = { width: 1440, height: 900 }) {
  await page.setViewportSize(viewport);
  await page.addInitScript(() => {
    window.__cwv = { lcp: 0, cls: 0 };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__cwv.lcp = Math.max(window.__cwv.lcp, e.startTime);
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__cwv.cls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
  });

  await page.goto(`${BASE}${routePath}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.evaluate((tk) => {
    localStorage.setItem(
      "readerSettings",
      JSON.stringify({
        themeMode: "custom",
        colorTheme: tk,
        animatedBackgrounds: true,
        reducedMotion: false,
      })
    );
  }, themeKey);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("main", { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(650);

  const metrics = await page.evaluate(() => {
    const sample = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = window.getComputedStyle(el);
      return {
        text: (el.textContent || "").trim().slice(0, 48),
        fontFamily: cs.fontFamily,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        lineHeight: cs.lineHeight,
        letterSpacing: cs.letterSpacing,
        textTransform: cs.textTransform,
      };
    };

    // Count visible text-bearing elements whose computed font-size is < 12px
    let sub12Visible = 0;
    let totalTextNodes = 0;
    const sub12Samples = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    while (node) {
      const el = node;
      const cs = window.getComputedStyle(el);
      if (cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0) {
        const directText = Array.from(el.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => (n.textContent || "").trim())
          .join("");
        if (directText.length > 0) {
          totalTextNodes++;
          const px = parseFloat(cs.fontSize);
          if (px < 11.95) {
            sub12Visible++;
            if (sub12Samples.length < 6) {
              sub12Samples.push({
                tag: el.tagName.toLowerCase(),
                text: directText.slice(0, 32),
                px: Number(px.toFixed(2)),
              });
            }
          }
        }
      }
      node = walker.nextNode();
    }

    const fontLinks = performance
      .getEntriesByType("resource")
      .filter((r) => /\.woff2(\?|$)/i.test(r.name))
      .map((r) => ({
        file: r.name.split("/").pop(),
        bytes: r.transferSize || r.encodedBodySize || 0,
      }));

    return {
      cwv: {
        lcpMs: Math.round(window.__cwv?.lcp || 0),
        cls: Number((window.__cwv?.cls || 0).toFixed(4)),
      },
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      h1: sample("h1"),
      h2: sample("h2"),
      h3: sample("h3"),
      body: sample("p"),
      nav: sample("aside a, nav a"),
      button: sample("button, a.bg-primary"),
      sub12Visible,
      totalTextNodes,
      sub12Samples,
      woff2Count: fontLinks.length,
      woff2Resources: fontLinks,
    };
  });

  await page.screenshot({
    path: path.join(OUT_DIR, `${phase}-${label}-${themeKey}-${viewport.width}px.png`),
  });

  return { routePath, label, themeKey, viewportWidth: viewport.width, ...metrics };
}

async function main() {
  console.log(`[TypoCapture:${phase}] Starting Next.js production server on ${BASE}...`);
  const nextCli = path.resolve("node_modules/next/dist/bin/next");
  const srv = spawn(process.execPath, [nextCli, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "production" },
  });

  try {
    await waitForServer(`${BASE}/api/template/status`);
    const browser = await chromium.launch({
      headless: true,
      executablePath: resolveEdgePath(),
      args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle"],
    });

    const results = [];
    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();

      results.push(await measureRoute(page, "/", "landing", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "crimson-noir", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "christmas-noir", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "paper-light", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "murim-jade", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "tokyo-night", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "catppuccin-latte", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/", "landing", "midnight-oled", { width: 1440, height: 900 }));

      results.push(await measureRoute(page, "/home", "home", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/home", "home", "obsidian", { width: 375, height: 812 }));
      results.push(await measureRoute(page, "/browse", "browse", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/title/solo-leveling", "series", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/title/solo-leveling/chapter-181", "reader", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/leaderboard", "leaderboard", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/collections", "collections", "obsidian", { width: 1440, height: 900 }));
      results.push(await measureRoute(page, "/vip", "vip", "obsidian", { width: 1440, height: 900 }));

      await ctx.close();
    } finally {
      await browser.close();
    }

    const outPath = path.join(OUT_DIR, `typography-${phase}-metrics.json`);
    fs.writeFileSync(outPath, JSON.stringify({ phase, capturedAt: new Date().toISOString(), results }, null, 2));
    console.log(`[TypoCapture:${phase}] Saved ${results.length} route measurements to ${outPath}`);
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
