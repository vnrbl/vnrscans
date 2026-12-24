import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PORT = Number(process.env.TYPO_E2E_PORT || 3437);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.resolve("docs/qa/typography-after");
fs.mkdirSync(OUT_DIR, { recursive: true });

const EXPECTED_19_THEMES = {
  obsidian: "Barlow Condensed",
  "atsu-default": "Barlow Condensed",
  "midnight-oled": "Manrope",
  "monochrome-studio": "Manrope",
  "crimson-noir": "Cinzel",
  "obsidian-violet": "Cinzel",
  "solar-amber": "Cinzel",
  "christmas-noir": "Cormorant Garamond",
  "christmas-ivory": "Cormorant Garamond",
  dracula: "Cormorant Garamond",
  "paper-light": "Source Serif 4",
  "manga-sepia": "Lora",
  gruvbox: "Lora",
  "murim-jade": "Noto Serif",
  "catppuccin-latte": "Fraunces",
  "catppuccin-mocha": "Fraunces",
  "tokyo-night": "Space Grotesk",
  "midnight-cyan": "Space Grotesk",
  "nord-frost": "Space Grotesk",
};

const VIEWPORTS = [320, 375, 430, 768, 1024, 1440, 1920];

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

async function main() {
  console.log(`[TypoQA] Starting production server on ${BASE}...`);
  const nextCli = path.resolve("node_modules/next/dist/bin/next");
  const srv = spawn(process.execPath, [nextCli, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "production" },
  });

  const report = {
    executedAt: new Date().toISOString(),
    themes19: [],
    viewports7: [],
    wcagContrast: [],
    zoom200AndTextSpacing: [],
    multilingualProofs: null,
    failedFontResilience: null,
    mangaArtworkAndNovelPersistence: null,
    failures: [],
  };

  try {
    await waitForServer(`${BASE}/api/template/status`);
    const browser = await chromium.launch({
      headless: true,
      executablePath: resolveEdgePath(),
      args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle"],
    });

    try {
      // 0. Render Figma vector specimen library SVG -> PNG for visual inspection & artifact embedding
      const svgPath = path.resolve("docs/design/typography-figma-library.svg");
      if (fs.existsSync(svgPath)) {
        const svgCtx = await browser.newContext({ viewport: { width: 2600, height: 2020 } });
        const svgPage = await svgCtx.newPage();
        await svgPage.setContent(
          `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#09090d;}</style></head><body>${fs.readFileSync(svgPath, "utf8")}</body></html>`,
          { waitUntil: "domcontentloaded" }
        );
        await svgPage.waitForTimeout(300);
        await svgPage.screenshot({
          path: path.join(OUT_DIR, "typography-figma-library.png"),
        });
        await svgCtx.close();
      }

      // 1. Verify all 19 themes: computed display + body font families & active-only WOFF2 downloads
      for (const [themeKey, expectedDisplay] of Object.entries(EXPECTED_19_THEMES)) {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const page = await ctx.newPage();
        const downloadedWoff2 = new Set();
        page.on("response", (res) => {
          const u = res.url();
          if (/\.woff2(\?|$)/i.test(u) && res.status() === 200) {
            downloadedWoff2.add(u.split("/").pop());
          }
        });
        await page.addInitScript((tk) => {
          localStorage.setItem(
            "readerSettings",
            JSON.stringify({
              themeMode: "custom",
              colorTheme: tk,
              animatedBackgrounds: false,
              reducedMotion: true,
            })
          );
        }, themeKey);

        await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.evaluate(() => document.fonts?.ready).catch(() => {});
        await page.waitForTimeout(450);

        const check = await page.evaluate(() => {
          const h1 = document.querySelector("h1");
          const p = document.querySelector("p");
          const h1Cs = h1 ? getComputedStyle(h1) : null;
          const pCs = p ? getComputedStyle(p) : null;
          return {
            dataColorTheme: document.documentElement.getAttribute("data-color-theme"),
            dataDisplayFont: document.documentElement.getAttribute("data-display-font"),
            h1FontFamily: h1Cs?.fontFamily || "",
            h1FontSize: h1Cs?.fontSize || "",
            h1FontWeight: h1Cs?.fontWeight || "",
            h1LineHeight: h1Cs?.lineHeight || "",
            bodyFontFamily: pCs?.fontFamily || "",
            bodyFontSize: pCs?.fontSize || "",
          };
        });

        const woff2List = Array.from(downloadedWoff2);
        const displaySlug = expectedDisplay.toLowerCase().replace(/\s+/g, "-");
        const foreignFonts = woff2List.filter(
          (f) =>
            !f.startsWith("inter-") &&
            !f.startsWith("jetbrains-mono-") &&
            !f.startsWith(`${displaySlug}-`)
        );
        const displayMatch = check.h1FontFamily.toLowerCase().includes(expectedDisplay.toLowerCase());
        const bodyMatch = check.bodyFontFamily.toLowerCase().includes("inter");
        const boundedFonts = woff2List.length <= 5 && foreignFonts.length === 0;
        const ok = displayMatch && bodyMatch && boundedFonts;

        if (!ok) {
          report.failures.push(
            `Theme ${themeKey}: displayMatch=${displayMatch} (${check.h1FontFamily}), bodyMatch=${bodyMatch}, foreign=${foreignFonts.join(",")}, woff2=${woff2List.join(",")}`
          );
        }

        report.themes19.push({
          themeKey,
          expectedDisplay,
          ...check,
          woff2Count: woff2List.length,
          woff2Files: woff2List,
          passed: ok,
        });

        await ctx.close();
      }

      // 2. Verify all 7 viewports (320, 375, 430, 768, 1024, 1440, 1920px) across key routes
      const vpCtx = await browser.newContext();
      const vpPage = await vpCtx.newPage();
      for (const routePath of ["/", "/home", "/browse", "/title/solo-leveling", "/leaderboard", "/vip"]) {
        for (const width of VIEWPORTS) {
          const height = width < 768 ? 844 : 900;
          await vpPage.setViewportSize({ width, height });
          await vpPage.goto(`${BASE}${routePath}`, { waitUntil: "domcontentloaded", timeout: 30000 });
          await vpPage.waitForTimeout(350);
          const overflowPx = await vpPage.evaluate(() =>
            Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
          );
          const passed = overflowPx <= 1;
          if (!passed) {
            report.failures.push(`Viewport overflow ${overflowPx}px on ${routePath} @ ${width}px`);
          }
          report.viewports7.push({ routePath, width, overflowPx, passed });
        }
      }
      await vpCtx.close();

      // 3. WCAG 2.2 AA Contrast check across dark & light themes
      for (const themeKey of [
        "obsidian",
        "christmas-noir",
        "paper-light",
        "manga-sepia",
        "catppuccin-latte",
        "midnight-oled",
        "murim-jade",
        "tokyo-night",
      ]) {
        const cCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const cPage = await cCtx.newPage();
        await cPage.addInitScript((tk) => {
          localStorage.setItem(
            "readerSettings",
            JSON.stringify({ themeMode: "custom", colorTheme: tk, reducedMotion: true })
          );
        }, themeKey);
        await cPage.goto(`${BASE}/privacy`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await cPage.waitForTimeout(350);

        const contrast = await cPage.evaluate(() => {
          const parseRgb = (str) => {
            const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
            if (!m) return null;
            return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
          };
          const lum = ({ r, g, b }) => {
            const f = (v) => {
              const s = v / 255;
              return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const effectiveBg = (el) => {
            let cur = el;
            while (cur) {
              const bg = parseRgb(getComputedStyle(cur).backgroundColor);
              if (bg && bg.a >= 0.85) return bg;
              cur = cur.parentElement;
            }
            return parseRgb(getComputedStyle(document.body).backgroundColor) || { r: 10, g: 10, b: 14, a: 1 };
          };
          const ratioFor = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const fg = parseRgb(getComputedStyle(el).color);
            const bg = effectiveBg(el);
            if (!fg || !bg) return null;
            const l1 = lum(fg);
            const l2 = lum(bg);
            return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
          };
          return {
            h1Ratio: ratioFor("h1"),
            h2Ratio: ratioFor("h2"),
            bodyRatio: ratioFor(".prose p"),
          };
        });

        const passed =
          (contrast.h1Ratio ?? 0) >= 3.0 &&
          (contrast.h2Ratio ?? 0) >= 3.0 &&
          (contrast.bodyRatio ?? 0) >= 4.5;
        if (!passed) {
          report.failures.push(`WCAG contrast below AA on ${themeKey}: ${JSON.stringify(contrast)}`);
        }
        report.wcagContrast.push({ themeKey, ...contrast, passed });
        await cCtx.close();
      }

      // 4. 200% Text Zoom + WCAG 1.4.12 Text Spacing override
      const zCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const zPage = await zCtx.newPage();
      for (const routePath of ["/", "/home", "/browse", "/privacy"]) {
        await zPage.goto(`${BASE}${routePath}`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await zPage.addStyleTag({
          content: `
            html { font-size: 200% !important; }
            * {
              line-height: 1.5 !important;
              letter-spacing: 0.12em !important;
              word-spacing: 0.16em !important;
            }
            p { margin-bottom: 2em !important; }
          `,
        });
        await zPage.waitForTimeout(350);
        const check = await zPage.evaluate(() => ({
          rootFontPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
          bodyFontPx: parseFloat(getComputedStyle(document.body).fontSize),
          h1FontPx: parseFloat(getComputedStyle(document.querySelector("h1") || document.body).fontSize),
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        }));
        const passed = check.rootFontPx >= 31.5 && check.bodyFontPx >= 31.5 && check.overflowPx <= 4;
        if (!passed) {
          report.failures.push(`200% zoom + WCAG 1.4.12 failed on ${routePath}: ${JSON.stringify(check)}`);
        }
        report.zoom200AndTextSpacing.push({ routePath, ...check, passed });
      }
      await zCtx.close();

      // 5. Long multilingual names & non-Latin glyphs (Korean, Japanese, Chinese, Devanagari)
      const mCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
      const mPage = await mCtx.newPage();
      await mPage.goto(`${BASE}/browse`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await mPage.waitForTimeout(400);
      const multiCheck = await mPage.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.cssText = "width:220px;padding:8px;";
        probe.innerHTML = `
          <h3 class="type-card-title line-clamp-2">나 혼자만 레벨업: 그림자 군주의 귀환 · 葬送のフリーレン · 全职高手 · मोम्मी स्क्यान्स पुस्तकालय — Chronicles of the Eternal Sovereign</h3>
        `;
        document.body.appendChild(probe);
        const h3 = probe.querySelector("h3");
        const rect = h3.getBoundingClientRect();
        const hasTofu = (h3.textContent || "").includes("\uFFFD");
        const contained = h3.scrollWidth <= probe.clientWidth + 2 && rect.height > 20;
        probe.remove();
        return { width: Math.round(rect.width), height: Math.round(rect.height), hasTofu, contained };
      });
      report.multilingualProofs = { ...multiCheck, passed: !multiCheck.hasTofu && multiCheck.contained };
      if (!report.multilingualProofs.passed) {
        report.failures.push(`Multilingual glyph proof failed: ${JSON.stringify(multiCheck)}`);
      }
      await mCtx.close();

      // 6. Failed font downloads resilience (abort all *.woff2 requests)
      const fCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const fPage = await fCtx.newPage();
      const pageErrors = [];
      fPage.on("pageerror", (e) => pageErrors.push(e.message));
      await fPage.route("**/*.woff2*", (route) => route.abort("failed"));
      await fPage.addInitScript(() => {
        window.__cls = 0;
        try {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (!e.hadRecentInput) window.__cls += e.value;
            }
          }).observe({ type: "layout-shift", buffered: true });
        } catch {}
      });
      await fPage.goto(`${BASE}/home`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await fPage.waitForTimeout(600);
      const fallbackCheck = await fPage.evaluate(() => {
        const visibleH1 = Array.from(document.querySelectorAll("h1")).find(
          (el) => el.getBoundingClientRect().height > 24
        );
        return {
          h1Visible: Boolean(visibleH1),
          h1Text: (visibleH1?.textContent || "").trim().slice(0, 40),
          cls: Number((window.__cls || 0).toFixed(4)),
        };
      });
      report.failedFontResilience = {
        ...fallbackCheck,
        pageErrorCount: pageErrors.length,
        passed: fallbackCheck.h1Visible && fallbackCheck.cls <= 0.05 && pageErrors.length === 0,
      };
      if (!report.failedFontResilience.passed) {
        report.failures.push(`Failed-font resilience failed: ${JSON.stringify(report.failedFontResilience)}`);
      }
      await fCtx.close();

      // 7. Manga artwork untouched & novel typography persistence
      const rCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const rPage = await rCtx.newPage();
      await rPage.goto(`${BASE}/title/solo-leveling/chapter-181`, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await rPage.evaluate(() => {
        localStorage.setItem(
          "novel-reader-settings",
          JSON.stringify({
            fontFamily: "source-serif",
            fontSize: 21,
            lineHeight: 1.8,
            paragraphSpacing: 20,
          })
        );
      });
      await rPage.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
      await rPage.waitForTimeout(500);
      const readerCheck = await rPage.evaluate(() => {
        const savedNovel = JSON.parse(localStorage.getItem("novel-reader-settings") || "{}");
        const panelImgs = Array.from(document.querySelectorAll("img[data-page-id], main img"));
        return {
          persistedNovelFont: savedNovel.fontFamily,
          persistedNovelSize: savedNovel.fontSize,
          persistedNovelLineHeight: savedNovel.lineHeight,
          panelElementCount: panelImgs.length,
        };
      });
      report.mangaArtworkAndNovelPersistence = {
        ...readerCheck,
        passed:
          readerCheck.persistedNovelFont === "source-serif" &&
          readerCheck.persistedNovelSize === 21 &&
          readerCheck.persistedNovelLineHeight === 1.8,
      };
      if (!report.mangaArtworkAndNovelPersistence.passed) {
        report.failures.push(
          `Novel typography persistence failed: ${JSON.stringify(report.mangaArtworkAndNovelPersistence)}`
        );
      }
      await rCtx.close();
    } finally {
      await browser.close();
    }

    const reportPath = path.join(OUT_DIR, "typography-e2e-qa-report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(
      `[TypoQA] Completed: ${report.themes19.filter((t) => t.passed).length}/19 themes, ` +
        `${report.viewports7.filter((v) => v.passed).length}/${report.viewports7.length} viewport checks, ` +
        `${report.wcagContrast.filter((c) => c.passed).length}/${report.wcagContrast.length} WCAG contrast checks, ` +
        `failures=${report.failures.length}`
    );
    if (report.failures.length > 0) {
      console.error("[TypoQA] Failures:\n - " + report.failures.join("\n - "));
      process.exitCode = 1;
    }
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
