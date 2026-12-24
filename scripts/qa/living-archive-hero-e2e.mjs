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

async function gotoSettled(page, url, waitMs = 550) {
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
    homeDeckRestored: null,
    threeWebglStage: null,
    themeVerificationCount: 0,
    pausePersistenceVerified: false,
    reducedMotionZero3dAndVideoVerified: false,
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
      args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle"],
    });

    try {
      // 0. Render Figma Design & Motion Spec SVG to high-res PNG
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

      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      page.on("pageerror", (err) => report.consoleErrors.push(err.message));

      // 1A. VERIFY /home RESTORED TO OLD 20-SERIES BIG CARD DECK (HiveEditorialHero)
      const { navMs: homeDeckMs } = await gotoSettled(page, `${BASE}/home`, 900);
      const homeDeckCheck = await page.evaluate(() => {
        const livingHeroCount = document.querySelectorAll(
          '[data-testid="living-archive-hero"]'
        ).length;
        const bodyText = document.body.innerText || "";
        const hasFindNextStory = /find\s+your\s+next\s+story/i.test(bodyText);
        const hasDeckCounter20 = /01\s*\/\s*(1\d|20)/.test(bodyText);
        const hasRollYourFate = /roll your fate/i.test(bodyText);
        const overflowPx = Math.max(
          0,
          document.documentElement.scrollWidth - window.innerWidth
        );
        const caps = Array.from(
          document.querySelectorAll('[data-testid="brand-christmas-cap"]')
        ).filter((el) => {
          const cs = window.getComputedStyle(el);
          return cs.display !== "none" && cs.visibility !== "hidden";
        }).length;
        return {
          livingHeroCount,
          hasFindNextStory,
          hasDeckCounter20,
          hasRollYourFate,
          overflowPx,
          caps,
        };
      });

      assert.equal(
        homeDeckCheck.livingHeroCount,
        0,
        "/home must NOT render LivingArchiveHero — it must render the restored 20-series Big Card Deck"
      );
      assert.ok(homeDeckCheck.hasFindNextStory, "/home must render 'FIND YOUR NEXT STORY' deck strip");
      assert.ok(homeDeckCheck.hasDeckCounter20, "/home must render 20-series deck counter (01 / 20)");
      assert.ok(homeDeckCheck.hasRollYourFate, "/home must render Roll Your Fate banner");
      assert.ok(homeDeckCheck.overflowPx <= 1, `/home overflow ${homeDeckCheck.overflowPx}px`);
      assert.ok(homeDeckCheck.caps >= 1, "/home logos must wear Christmas caps");
      report.homeDeckRestored = homeDeckCheck;
      report.christmasCapsEverywhere.homeDeck = homeDeckCheck.caps;
      await page.screenshot({
        path: path.join(OUT_DIR, "home-restored-20-card-deck.png"),
      });

      // 1B. VERIFY ROOT / RENDERS LIVING ARCHIVE HERO + INTERACTIVE THREE.JS 3D WEBGL SCENE
      const { navMs: coldRootMs } = await gotoSettled(page, `${BASE}/`, 1100);
      const { navMs: warmRootMs } = await gotoSettled(page, `${BASE}/`, 850);
      report.timings = {
        homeDeckNavMs: homeDeckMs,
        coldRootNavMs: coldRootMs,
        warmRootNavMs: warmRootMs,
      };

      await page.waitForSelector('[data-testid="living-archive-hero"]', { timeout: 15000 });
      await page.waitForSelector('[data-testid="hero-three-canvas"]', { timeout: 15000 });

      // Move pointer across the 3D scene to exercise cursor parallax & particle repulsion
      await page.mouse.move(420, 260);
      await page.waitForTimeout(120);
      await page.mouse.move(980, 320);
      await page.waitForTimeout(250);

      const heroDom = await page.evaluate(() => {
        const h1s = Array.from(document.querySelectorAll("h1")).map((h) =>
          (h.textContent || "").trim()
        );
        const heroSections = document.querySelectorAll('[data-testid="living-archive-hero"]').length;
        const heroRect = document
          .querySelector('[data-testid="living-archive-hero"]')
          ?.getBoundingClientRect();
        const canvas = document.querySelector('[data-testid="hero-three-canvas"]');
        const canvasRect = canvas?.getBoundingClientRect();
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
          capsCountOnRoot: caps.length,
          canvasPresent: Boolean(canvas),
          canvasWidth: Math.round(canvasRect?.width || 0),
          canvasHeight: Math.round(canvasRect?.height || 0),
          canvasEngine: canvas?.getAttribute("data-engine"),
          canvasArchetype: canvas?.getAttribute("data-archetype"),
          canvasDrift: canvas?.getAttribute("data-drift"),
          canvasPlaying: canvas?.getAttribute("data-playing"),
          canvasFrames: Number(canvas?.getAttribute("data-frames") || "0"),
        };
      });

      assert.equal(heroDom.heroSections, 1, "Must render strictly ONE semantic hero component on /");
      assert.equal(heroDom.h1s.length, 1, `Expected 1 H1 on /, got ${heroDom.h1s.length}`);
      assert.equal(heroDom.h1s[0], "Beyond Every Page");
      assert.ok(
        heroDom.heroHeight >= 450 && heroDom.heroHeight <= 680,
        `Desktop hero height (${heroDom.heroHeight}px) must stay compact and balanced`
      );
      assert.equal(heroDom.canvasPresent, true, "Three.js WebGL <canvas> must mount on /");
      assert.match(heroDom.canvasEngine || "", /^three/i, "Three.js WebGLRenderer must stamp data-engine");
      assert.equal(heroDom.canvasPlaying, "true");
      assert.ok(
        heroDom.canvasWidth >= 900 && heroDom.canvasHeight >= 400,
        `Three.js canvas must fill hero stage (${heroDom.canvasWidth}x${heroDom.canvasHeight})`
      );
      assert.ok(
        heroDom.canvasFrames >= 1,
        `Expected Three.js WebGL to render active frames, got ${heroDom.canvasFrames}`
      );
      assert.ok(
        heroDom.capsCountOnRoot >= 2,
        `Expected visible Christmas caps on / logos, got ${heroDom.capsCountOnRoot}`
      );
      report.threeWebglStage = heroDom;
      report.christmasCapsEverywhere.rootObsidian = heroDom.capsCountOnRoot;

      // Verify Secondary CTA defaults to "Discover a Story" when no reading history exists
      const secTextInitial = await page
        .locator('[data-testid="hero-secondary-cta"]')
        .innerText();
      assert.match(secTextInitial, /discover a story/i);

      // Verify curator strip has <= 5 items and manual selection triggers 3D orbital bay rotation without changing theme
      const stripButtons = page.locator('[data-testid="hero-curator-strip"] button[aria-pressed]');
      const stripCount = await stripButtons.count();
      assert.ok(stripCount >= 3 && stripCount <= 5, `Curator strip must have 3–5 items, got ${stripCount}`);
      const firstTitle = await page.locator('[data-testid="hero-featured-folio"] h2').innerText();
      await page.click('button[aria-label="Next featured series"]');
      await page.waitForTimeout(320);
      const secondTitle = await page.locator('[data-testid="hero-featured-folio"] h2').innerText();
      assert.notEqual(firstTitle, secondTitle, "Manual curator strip Next button must advance featured series");

      await page.screenshot({ path: path.join(OUT_DIR, "hero-threejs-obsidian-desktop.png") });

      // 2. Simulate valid local reading history -> verify Secondary CTA becomes "Continue Reading · Ch. 185"
      const firstSeriesId = await page.evaluate(async () => {
        const res = await fetch("/api/home/latest-updates?limit=5").then((r) => r.json());
        const solo = (res.series || []).find((s) => s.slug === "solo-leveling") || res.series?.[0];
        return solo ? { id: solo.id, slug: solo.slug } : null;
      });
      if (firstSeriesId?.slug) {
        await page.evaluate(
          ({ sSlug }) => {
            localStorage.setItem(
              `vnr-last-read-guest:${sSlug}`,
              JSON.stringify({ slug: "chapter-185", chapter_number: 185, timestamp: Date.now() })
            );
          },
          { sSlug: firstSeriesId.slug }
        );
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForTimeout(750);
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

      // 4. Verify ALL 19 Themes map to their own distinct poster & 3D WebGL archetype on /
      await gotoSettled(page, `${BASE}/`, 750);
      const seenPosters = new Set();
      const seenArchetypes = new Set();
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
        await page.waitForSelector(
          `[data-testid="hero-three-canvas"][data-theme-id="${themeKey}"]`,
          { timeout: 10000 }
        );
        const posterSrc = await page
          .locator('[data-testid="hero-background"] picture img')
          .first()
          .getAttribute("src");
        const archetype = await page
          .locator('[data-testid="hero-three-canvas"]')
          .getAttribute("data-archetype");
        assert.equal(posterSrc, `/hero-scenes/${themeKey}/poster-desktop.webp`);
        seenPosters.add(posterSrc);
        if (archetype) seenArchetypes.add(archetype);
        report.themeVerificationCount++;

        if (
          ["paper-light", "christmas-noir", "murim-jade", "crimson-noir", "tokyo-night"].includes(
            themeKey
          )
        ) {
          await page.waitForTimeout(550);
          await page.screenshot({
            path: path.join(OUT_DIR, `hero-threejs-${themeKey}-desktop.png`),
          });
        }
      }
      assert.equal(seenPosters.size, 19, "All 19 themes must render 19 distinct posters");
      assert.equal(
        seenArchetypes.size,
        5,
        `Expected all 5 3D sculptural archetypes across 19 themes, got ${seenArchetypes.size}`
      );

      // 5. Accessible Pause / Play Control Persistence (WCAG 2.2.2)
      await page.evaluate(() => {
        localStorage.setItem(
          "readerSettings",
          JSON.stringify({ themeMode: "custom", colorTheme: "obsidian", animatedBackgrounds: true })
        );
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(600);
      const toggleBtn = page.locator('[data-testid="hero-motion-toggle"]');
      assert.match(await toggleBtn.innerText(), /pause scene/i);
      await toggleBtn.click();
      await page.waitForTimeout(280);
      assert.match(await toggleBtn.innerText(), /play scene/i);
      assert.equal(await page.locator('[data-testid="hero-three-canvas"]').count(), 0);

      // Reload & confirm pause preference persisted
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      assert.match(await page.locator('[data-testid="hero-motion-toggle"]').innerText(), /play scene/i);
      assert.equal(await page.locator('[data-testid="hero-three-canvas"]').count(), 0);
      report.pausePersistenceVerified = true;

      // Re-enable for viewport matrix
      await page.locator('[data-testid="hero-motion-toggle"]').click();
      await page.waitForTimeout(350);

      // 6. All 7 Required Responsive Viewports on / (320, 375, 430, 768, 1024, 1440, 1920px) + mobile check on /home
      for (const width of [320, 375, 430, 768, 1024, 1440, 1920]) {
        const height = width < 768 ? 812 : 900;
        await page.setViewportSize({ width, height });
        await gotoSettled(page, `${BASE}/`, 500);
        const vpCheck = await page.evaluate(() => ({
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          h1Count: document.querySelectorAll("h1").length,
          heroHeight: Math.round(
            document
              .querySelector('[data-testid="living-archive-hero"]')
              ?.getBoundingClientRect().height || 0
          ),
          threeCanvasCount: document.querySelectorAll('[data-testid="hero-three-canvas"]').length,
        }));
        assert.ok(vpCheck.overflowPx <= 1, `Horizontal overflow ${vpCheck.overflowPx}px at ${width}px on /`);
        assert.equal(vpCheck.h1Count, 1, `Expected 1 H1 at ${width}px on /`);
        assert.equal(vpCheck.threeCanvasCount, 1, `Expected Three.js canvas at ${width}px on /`);
        report.viewports.push({ width, height, ...vpCheck });

        if (width === 375 || width === 768) {
          await page.screenshot({
            path: path.join(OUT_DIR, `hero-threejs-obsidian-${width}px.png`),
          });
        }
      }

      // Also verify /home mobile 375px restored deck screenshot
      await page.setViewportSize({ width: 375, height: 812 });
      await gotoSettled(page, `${BASE}/home`, 600);
      const homeMobileOverflow = await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
      );
      assert.ok(homeMobileOverflow <= 1, `/home mobile overflow ${homeMobileOverflow}px`);
      await page.screenshot({
        path: path.join(OUT_DIR, "home-restored-20-card-deck-375px.png"),
      });

      await ctx.close();

      // 7. prefers-reduced-motion: reduce Context (Must mount 0 WebGL canvases and fetch 0 videos)
      const rmCtx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: "reduce",
      });
      const rmPage = await rmCtx.newPage();
      let rmVideoRequests = 0;
      rmPage.on("request", (req) => {
        if (/\.(webm|mp4)(\?|$)/.test(req.url())) rmVideoRequests++;
      });
      await gotoSettled(rmPage, `${BASE}/`, 800);
      assert.equal(rmVideoRequests, 0, "prefers-reduced-motion must fetch 0 video files");
      assert.equal(
        await rmPage.locator('[data-testid="hero-three-canvas"]').count(),
        0,
        "prefers-reduced-motion must mount 0 WebGL 3D canvases"
      );
      assert.equal(await rmPage.locator('[data-testid="hero-background"] video').count(), 0);
      report.reducedMotionZero3dAndVideoVerified = true;
      await rmCtx.close();
    } finally {
      await browser.close();
    }

    assert.equal(
      report.consoleErrors.length,
      0,
      `Console errors: ${report.consoleErrors.join("; ")}`
    );
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT_DIR, "hero-qa-report.json"), JSON.stringify(report, null, 2));
    console.log(
      "[HeroQA] ALL /home 20-CARD DECK + / THREE.JS 3D 19-THEME, 7-VIEWPORT, REDUCED-MOTION & LOGO-CAP CHECKS PASSED!"
    );
    console.log(JSON.stringify(report));
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error("[HeroQA FAILED]", err);
  process.exitCode = 1;
});
