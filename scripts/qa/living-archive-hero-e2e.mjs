import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const PORT = Number(process.env.HERO_QA_PORT || 3425);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR =
  process.env.QA_OUT_DIR || path.resolve("docs/qa/living-archive-hero");

fs.mkdirSync(OUT_DIR, { recursive: true });

const ALL_19_THEMES = [
  "obsidian",
  "midnight-oled",
  "paper-light",
  "manga-sepia",
  "nord-frost",
  "catppuccin-mocha",
  "catppuccin-latte",
  "dracula",
  "tokyo-night",
  "gruvbox",
  "atsu-default",
  "christmas-noir",
  "christmas-ivory",
  "obsidian-violet",
  "midnight-cyan",
  "crimson-noir",
  "murim-jade",
  "solar-amber",
  "monochrome-studio",
];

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
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function gotoSettled(page, url, waitMs = 500) {
  const t0 = Date.now();
  const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("main", { timeout: 15000 });
  if (waitMs > 0) await page.waitForTimeout(waitMs);
  return { resp, navMs: Date.now() - t0 };
}

async function main() {
  console.log(`[HeroQA] Starting Next.js production server on ${BASE}...`);
  const nextCli = path.resolve("node_modules/next/dist/bin/next");
  const srv = spawn(
    process.execPath,
    [nextCli, "start", "-p", String(PORT), "-H", "127.0.0.1"],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NODE_ENV: "production" },
    }
  );

  const report = {
    startedAt: new Date().toISOString(),
    timings: {},
    themeVerificationCount: 0,
    rapidSwitchVideoRequests: 0,
    pausePersistenceVerified: false,
    reducedMotionZeroVideoVerified: false,
    media404FallbackVerified: false,
    continueReadingHistoryVerified: false,
    christmasCapsEverywhere: {},
    viewports: [],
    consoleErrors: [],
  };

  try {
    await waitForServer(`${BASE}/api/template/status`);
    const browser = await chromium.launch({
      headless: true,
      executablePath: resolveEdgePath(),
    });

    try {
      // 0. Render Figma Design & Motion Spec SVG to high-res PNG for visual review
      const specPage = await browser.newPage({ viewport: { width: 2240, height: 1360 } });
      const svgUrl = pathToFileURL(
        path.resolve("docs/design/living-archive-figma-board.svg")
      ).href;
      await specPage.goto(svgUrl);
      await specPage.waitForTimeout(300);
      await specPage.screenshot({
        path: path.join(OUT_DIR, "living-archive-figma-spec.png"),
      });
      await specPage.close();

      // 1. Desktop Hero Anatomy, Single Semantic Tree & Christmas Logo Caps
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      page.on("pageerror", (err) => report.consoleErrors.push(err.message));

      const { navMs: coldHomeMs } = await gotoSettled(page, `${BASE}/home`, 800);
      const { navMs: warmHomeMs } = await gotoSettled(page, `${BASE}/home`, 600);
      report.timings = { coldHomeNavMs: coldHomeMs, warmHomeNavMs: warmHomeMs };

      await page.waitForSelector('[data-testid="living-archive-hero"]', { timeout: 15000 });

      const heroDom = await page.evaluate(() => {
        const h1s = Array.from(document.querySelectorAll("h1")).map((h) =>
          (h.textContent || "").trim()
        );
        const heroSections = document.querySelectorAll('[data-testid="living-archive-hero"]').length;
        const heroRect = document
          .querySelector('[data-testid="living-archive-hero"]')
          ?.getBoundingClientRect();
        const caps = Array.from(
          document.querySelectorAll('[data-testid="brand-christmas-cap"]')
        ).filter((el) => {
          const cs = window.getComputedStyle(el);
          return cs.display !== "none" && cs.visibility !== "hidden";
        });
        return {
          h1s,
          heroSections,
          heroHeight: Math.round(heroRect?.height || 0),
          capsCountOnHome: caps.length,
        };
      });

      assert.equal(heroDom.heroSections, 1, "Must render strictly ONE semantic hero component");
      assert.equal(heroDom.h1s.length, 1, `Expected 1 H1 on /home, got ${heroDom.h1s.length}`);
      assert.equal(heroDom.h1s[0], "Beyond Every Page");
      assert.ok(
        heroDom.heroHeight >= 450 && heroDom.heroHeight <= 680,
        `Desktop hero height (${heroDom.heroHeight}px) must stay compact and balanced`
      );
      assert.ok(
        heroDom.capsCountOnHome >= 2,
        `Expected visible Christmas caps on /home logos in default Obsidian theme, got ${heroDom.capsCountOnHome}`
      );
      report.christmasCapsEverywhere.homeObsidian = heroDom.capsCountOnHome;

      // Verify Secondary CTA defaults to "Discover a Story" when no reading history exists
      const secTextInitial = await page
        .locator('[data-testid="hero-secondary-cta"]')
        .innerText();
      assert.match(secTextInitial, /discover a story/i);

      // Verify curator strip has <= 5 items and manual selection works without changing theme
      const stripButtons = page.locator('[data-testid="hero-curator-strip"] button[aria-pressed]');
      const stripCount = await stripButtons.count();
      assert.ok(stripCount >= 3 && stripCount <= 5, `Curator strip must have 3–5 items, got ${stripCount}`);
      const firstTitle = await page.locator('[data-testid="hero-featured-folio"] h2').innerText();
      await page.click('button[aria-label="Next featured series"]');
      await page.waitForTimeout(250);
      const secondTitle = await page.locator('[data-testid="hero-featured-folio"] h2').innerText();
      assert.notEqual(firstTitle, secondTitle, "Manual curator strip Next button must advance featured series");

      await page.screenshot({ path: path.join(OUT_DIR, "hero-obsidian-desktop.png") });

      // 2. Simulate valid local reading history -> verify Secondary CTA becomes "Continue Reading · Ch. 185"
      const firstSeriesId = await page.evaluate(async () => {
        const res = await fetch("/api/home/latest-updates?limit=5").then((r) => r.json());
        const solo = (res.series || []).find((s) => s.slug === "solo-leveling") || res.series?.[0];
        return solo ? { id: solo.id, slug: solo.slug } : null;
      });
      if (firstSeriesId?.slug) {
        await page.evaluate(({ sSlug }) => {
          localStorage.setItem(
            `vnr-last-read-guest:${sSlug}`,
            JSON.stringify({ slug: "chapter-185", chapter_number: 185, timestamp: Date.now() })
          );
        }, { sSlug: firstSeriesId.slug });
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForTimeout(700);
        const secAfterHistory = await page
          .locator('[data-testid="hero-secondary-cta"]')
          .innerText();
        assert.match(secAfterHistory, /continue reading.*ch\.\s*185/i);
        report.continueReadingHistoryVerified = true;
      }

      // 3. Verify Christmas Caps on /auth and /status as well
      await gotoSettled(page, `${BASE}/auth`, 500);
      const authCaps = await page.locator('[data-testid="brand-christmas-cap"]:visible').count();
      assert.ok(authCaps >= 1, "Auth page logo must wear Christmas cap");
      report.christmasCapsEverywhere.auth = authCaps;

      await gotoSettled(page, `${BASE}/status`, 500);
      const statusCaps = await page.locator('[data-testid="brand-christmas-cap"]:visible').count();
      assert.ok(statusCaps >= 1, "Status page logo must wear Christmas cap");
      report.christmasCapsEverywhere.status = statusCaps;

      // 4. Verify ALL 19 Themes map to their own distinct poster & scene ID
      await gotoSettled(page, `${BASE}/home`, 600);
      const seenPosters = new Set();
      for (const themeKey of ALL_19_THEMES) {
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
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector(`[data-testid="hero-background"][data-theme-id="${themeKey}"]`, {
          timeout: 10000,
        });
        const posterSrc = await page
          .locator('[data-testid="hero-background"] picture img')
          .first()
          .getAttribute("src");
        assert.equal(posterSrc, `/hero-scenes/${themeKey}/poster-desktop.webp`);
        seenPosters.add(posterSrc);
        report.themeVerificationCount++;

        if (["paper-light", "christmas-noir", "murim-jade", "crimson-noir", "tokyo-night"].includes(themeKey)) {
          await page.waitForTimeout(450);
          await page.screenshot({
            path: path.join(OUT_DIR, `hero-${themeKey}-desktop.png`),
          });
        }
      }
      assert.equal(seenPosters.size, 19, "All 19 themes must render 19 distinct posters");

      // 5. Rapid Theme Switching Debounce Test (6 rapid switches -> cancels intermediate video loads)
      let videoFetches = 0;
      const countVideoReq = (req) => {
        if (/\/hero-scenes\/.+\/loop-(desktop|mobile)\.(webm|mp4)/.test(req.url())) {
          videoFetches++;
        }
      };
      page.on("request", countVideoReq);
      await page.evaluate(async () => {
        const seq = ["obsidian", "dracula", "nord-frost", "gruvbox", "tokyo-night", "murim-jade"];
        for (const tk of seq) {
          localStorage.setItem(
            "readerSettings",
            JSON.stringify({ themeMode: "custom", colorTheme: tk, animatedBackgrounds: true })
          );
          window.dispatchEvent(new StorageEvent("storage", { key: "readerSettings" }));
          await new Promise((r) => setTimeout(r, 25));
        }
      });
      await page.waitForTimeout(600);
      page.off("request", countVideoReq);
      report.rapidSwitchVideoRequests = videoFetches;
      assert.ok(videoFetches <= 2, `Rapid theme switching must not download all intermediate videos (got ${videoFetches})`);

      // 6. Accessible Pause / Play Control Persistence (WCAG 2.2.2)
      await page.evaluate(() => {
        localStorage.setItem(
          "readerSettings",
          JSON.stringify({ themeMode: "custom", colorTheme: "obsidian", animatedBackgrounds: true })
        );
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      const toggleBtn = page.locator('[data-testid="hero-motion-toggle"]');
      assert.match(await toggleBtn.innerText(), /pause scene/i);
      await toggleBtn.click();
      await page.waitForTimeout(250);
      assert.match(await toggleBtn.innerText(), /play scene/i);
      assert.equal(await page.locator('[data-testid="hero-background"] video').count(), 0);

      // Reload & confirm pause preference persisted
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(450);
      assert.match(await page.locator('[data-testid="hero-motion-toggle"]').innerText(), /play scene/i);
      report.pausePersistenceVerified = true;

      // Re-enable for viewport matrix
      await page.locator('[data-testid="hero-motion-toggle"]').click();
      await page.waitForTimeout(250);

      // 7. All 7 Required Responsive Viewports (320, 375, 430, 768, 1024, 1440, 1920px)
      for (const width of [320, 375, 430, 768, 1024, 1440, 1920]) {
        const height = width < 768 ? 812 : 900;
        await page.setViewportSize({ width, height });
        await gotoSettled(page, `${BASE}/home`, 450);
        const vpCheck = await page.evaluate(() => ({
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          h1Count: document.querySelectorAll("h1").length,
          heroHeight: Math.round(
            document
              .querySelector('[data-testid="living-archive-hero"]')
              ?.getBoundingClientRect().height || 0
          ),
        }));
        assert.ok(vpCheck.overflowPx <= 1, `Horizontal overflow ${vpCheck.overflowPx}px at ${width}px`);
        assert.equal(vpCheck.h1Count, 1, `Expected 1 H1 at ${width}px`);
        report.viewports.push({ width, height, ...vpCheck });

        if (width === 375 || width === 768) {
          await page.screenshot({
            path: path.join(OUT_DIR, `hero-obsidian-${width}px.png`),
          });
        }
      }
      await ctx.close();

      // 8. prefers-reduced-motion: reduce Context (Must download 0 videos and default to static poster)
      const rmCtx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: "reduce",
      });
      const rmPage = await rmCtx.newPage();
      let rmVideoRequests = 0;
      rmPage.on("request", (req) => {
        if (/\.(webm|mp4)(\?|$)/.test(req.url())) rmVideoRequests++;
      });
      await gotoSettled(rmPage, `${BASE}/home`, 800);
      assert.equal(rmVideoRequests, 0, "prefers-reduced-motion must fetch 0 video files");
      assert.equal(await rmPage.locator('[data-testid="hero-background"] video').count(), 0);
      report.reducedMotionZeroVideoVerified = true;
      await rmCtx.close();

      // 9. Video 404 Error Resilience (Graceful poster fallback, 0 page errors)
      const errCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const errPage = await errCtx.newPage();
      const errList = [];
      errPage.on("pageerror", (e) => errList.push(e.message));
      await errPage.route("**/hero-scenes/**/loop-*", (route) =>
        route.fulfill({ status: 404, body: "Not Found" })
      );
      await gotoSettled(errPage, `${BASE}/home`, 800);
      assert.equal(errList.length, 0, "Video 404 must degrade silently to static poster");
      assert.equal(
        await errPage.locator('[data-testid="living-archive-hero"] h1').innerText(),
        "Beyond Every Page"
      );
      report.media404FallbackVerified = true;
      await errCtx.close();
    } finally {
      await browser.close();
    }

    assert.equal(report.consoleErrors.length, 0, `Console errors: ${report.consoleErrors.join("; ")}`);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT_DIR, "hero-qa-report.json"), JSON.stringify(report, null, 2));
    console.log("[HeroQA] ALL 19-THEME, 7-VIEWPORT, REDUCED-MOTION, 404 & LOGO-CAP CHECKS PASSED!");
    console.log(JSON.stringify(report));
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error("[HeroQA FAILED]", err);
  process.exitCode = 1;
});
