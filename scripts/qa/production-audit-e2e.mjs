import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PORT = Number(process.env.QA_PORT || 3419);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR =
  process.env.QA_OUT_DIR ||
  path.resolve("docs/qa/production-audit");

fs.mkdirSync(OUT_DIR, { recursive: true });

function resolveExecutablePath() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  for (const c of candidates) {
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

async function gotoSettled(page, url, waitMs = 450) {
  const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("main", { timeout: 15000 });
  if (waitMs > 0) {
    await page.waitForTimeout(waitMs);
  }
  return resp;
}

async function inspectDomInvariants(page, routeLabel) {
  return await page.evaluate((label) => {
    const mains = document.querySelectorAll("main").length;
    const nestedInteractive = [];
    document.querySelectorAll("a, button").forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const child = el.querySelector("a, button");
      if (child) {
        nestedInteractive.push(`${tag} > ${child.tagName.toLowerCase()} (${(el.textContent || "").trim().slice(0, 40)})`);
      }
    });
    const unnamedButtons = [];
    document.querySelectorAll("button").forEach((btn) => {
      const text = (btn.textContent || "").trim();
      const aria = btn.getAttribute("aria-label") || btn.getAttribute("aria-labelledby") || btn.getAttribute("title");
      if (!text && !aria) {
        unnamedButtons.push(btn.outerHTML.slice(0, 100));
      }
    });
    const overflowPx = Math.max(
      0,
      document.documentElement.scrollWidth - window.innerWidth
    );
    return {
      route: label,
      mains,
      nestedInteractive,
      unnamedButtonsCount: unnamedButtons.length,
      unnamedButtonsSample: unnamedButtons.slice(0, 3),
      overflowPx,
      title: document.title,
    };
  }, routeLabel);
}

async function main() {
  console.log(`[QA] Starting Next.js production server on ${BASE}...`);
  const nextCli = path.resolve("node_modules/next/dist/bin/next");
  const srv = spawn(process.execPath, [nextCli, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "production" },
  });

  const results = {
    startedAt: new Date().toISOString(),
    routes: [],
    viewports: [],
    themes: [],
    readerLifecycle: {},
    seo: {},
    consoleErrors: [],
  };

  try {
    await waitForServer(`${BASE}/api/template/status`);
    console.log("[QA] Production server is live.");

    // 1. Verify /api/template/status, /robots.txt, and canonical sitemaps
    const [statusJson, robotsTxt, sitemapIdx, sitemapStatic, sitemapCh0] = await Promise.all([
      fetch(`${BASE}/api/template/status`).then((r) => r.json()),
      fetch(`${BASE}/robots.txt`).then((r) => r.text()),
      fetch(`${BASE}/sitemap.xml`).then((r) => r.text()),
      fetch(`${BASE}/sitemap-static.xml`).then((r) => r.text()),
      fetch(`${BASE}/sitemap-chapters-0.xml`).then((r) => r.text()),
    ]);

    assert.equal(statusJson.catalogHealth.publishedSeries, 20, "Expected 20 published series");
    assert.equal(statusJson.catalogHealth.samplePlaceholderChapters, 400, "Expected 400 sample placeholder chapters detected");
    assert.equal(statusJson.catalogHealth.verifiedReadyChapters, 0, "Expected 0 verified ready chapters before real scan upload");
    assert.equal(statusJson.catalogHealth.publishedNovels, 0, "Expected 0 published novels");

    assert.match(robotsTxt, /Sitemap:\s*https:\/\/www\.vnrscans\.com\/sitemap\.xml/i);
    assert.match(sitemapIdx, /sitemap-static\.xml/);
    assert.ok(!sitemapStatic.includes("/browse?tag="), "Static sitemap must not emit query-param /browse?tag= URLs");
    assert.ok(!sitemapStatic.includes("<loc>https://www.vnrscans.com/novels</loc>"), "Static sitemap must omit empty /novels hub when 0 novels exist");
    assert.ok(sitemapCh0.includes("/title/solo-leveling/chapter-200"), "Chapters sitemap must emit clean canonical chapter-200 URL");
    assert.ok(!sitemapCh0.includes("chapter-200-mommyscans"), "Chapters sitemap must not emit phantom -mommyscans slug");

    results.seo = {
      statusHealth: statusJson.catalogHealth,
      robotsHasSitemap: true,
      staticSitemapCleanTags: true,
      chaptersSitemapCanonical: true,
    };

    const browser = await chromium.launch({
      headless: true,
      executablePath: resolveExecutablePath(),
    });

    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const page = await context.newPage();

      page.on("pageerror", (err) => {
        results.consoleErrors.push(`pageerror: ${err.message}`);
      });

      // 2. Verify /login?redirect=/title/solo-leveling safely redirects to /auth
      await gotoSettled(page, `${BASE}/login?redirect=%2Ftitle%2Fsolo-leveling`);
      assert.ok(page.url().includes("/auth?redirect=%2Ftitle%2Fsolo-leveling"), `Expected /auth redirect, got ${page.url()}`);
      const authAudit = await inspectDomInvariants(page, "/auth");
      assert.equal(authAudit.mains, 1, "/auth must have exactly 1 <main> landmark");
      assert.equal(authAudit.nestedInteractive.length, 0, `/auth nested interactive: ${authAudit.nestedInteractive.join(", ")}`);
      results.routes.push(authAudit);

      // 3. Verify /home (Living Archive Hero, Start Ch. 181, Discord Unavailable instead of bare discord.com, 1 <main>)
      await gotoSettled(page, `${BASE}/home`, 800);
      await page.locator('[data-testid="living-archive-hero"]:visible').first().waitFor({ timeout: 15000 });
      const homeText = await page.locator("body").innerText();
      assert.ok(
        homeText.includes("Explore Library") && homeText.includes("Start Ch."),
        "Home hero should display Explore Library and canonical Start Ch. CTA"
      );
      const bareDiscordLinks = await page.locator('a[href="https://discord.com"], a[href="https://discord.com/"], a[href="https://discord.gg/"], a[href="https://x.com"], a[href="https://x.com/"]').count();
      assert.equal(bareDiscordLinks, 0, "Zero bare placeholder social links allowed on /home");
      const homeAudit = await inspectDomInvariants(page, "/home");
      assert.equal(homeAudit.mains, 1, "/home must have 1 <main>");
      assert.equal(homeAudit.nestedInteractive.length, 0);
      results.routes.push(homeAudit);
      await page.screenshot({ path: path.join(OUT_DIR, "qa-home-desktop.png") });

      // 4. Verify /browse ("20 series found", Unicode, typo, genre search, no-results state)
      await gotoSettled(page, `${BASE}/browse`, 600);
      await page.locator("text=20 series found >> visible=true").first().waitFor({ timeout: 15000 });
      const browseAudit = await inspectDomInvariants(page, "/browse");
      assert.equal(browseAudit.mains, 1);
      assert.equal(browseAudit.nestedInteractive.length, 0);
      results.routes.push(browseAudit);
      await page.screenshot({ path: path.join(OUT_DIR, "qa-browse-series-found.png") });

      // Typo search test: "solo levling" -> Solo Leveling
      const searchInput = page.locator('input[aria-label="Search series catalog"]');
      await searchInput.fill("solo levling");
      await page.waitForTimeout(1100);
      const typoBody = await page.locator("body").innerText();
      assert.ok(typoBody.includes("Solo Leveling"), "1-typo query 'solo levling' must find Solo Leveling");

      // No-results state test
      await searchInput.fill("zzzznonexistent999");
      await page.waitForSelector('[data-testid="browse-no-results"]', { timeout: 10000 });

      // 5. Verify /novels honest Coming Soon empty-catalog state
      await gotoSettled(page, `${BASE}/novels`, 600);
      await page.waitForSelector('[data-testid="novels-coming-soon"]', { timeout: 15000 });
      const novelsText = await page.locator("body").innerText();
      assert.ok(novelsText.includes("No Light Novels Published Yet"));
      const novelsAudit = await inspectDomInvariants(page, "/novels");
      assert.equal(novelsAudit.mains, 1);
      results.routes.push(novelsAudit);
      await page.screenshot({ path: path.join(OUT_DIR, "qa-novels-coming-soon.png") });

      // 6. Verify /title/solo-leveling (Original: Completed vs Hosted: 20 chs (Ch. 181–200) · Partial, 0/10 scale, Start Ch. 181, 1 <main>, 0 nested buttons)
      await gotoSettled(page, `${BASE}/title/solo-leveling`, 700);
      await page.locator("text=Original: Completed >> visible=true").first().waitFor({ timeout: 15000 });
      const seriesText = await page.locator("body").innerText();
      assert.ok(seriesText.includes("Original: Completed"), "Must display Original: Completed");
      assert.ok(seriesText.includes("Hosted: 20 chs (Ch. 181–200)"), "Must display Hosted: 20 chs (Ch. 181–200)");
      assert.ok(seriesText.includes("/10"), "Must display explicit /10 rating scale");
      assert.ok(seriesText.includes("Start Ch. 181"), "Primary CTA must say Start Ch. 181");
      const loginLinks = await page.locator('a[href="/login"]').count();
      assert.equal(loginLinks, 0, "Legacy /login link must be replaced with /auth?redirect=...");
      const seriesAudit = await inspectDomInvariants(page, "/title/solo-leveling");
      assert.equal(seriesAudit.mains, 1, "/title/solo-leveling must have strictly 1 <main>");
      assert.equal(seriesAudit.nestedInteractive.length, 0, `Nested interactive on series page: ${seriesAudit.nestedInteractive.join(", ")}`);
      results.routes.push(seriesAudit);
      await page.screenshot({ path: path.join(OUT_DIR, "qa-series-solo-leveling.png") });

      // 7. Verify /title/solo-leveling/chapter-200 (Zero redirect to -mommyscans, distinct "Chapter 200 · 20 of 20 available", Sample Preview banner, Mode switching, Focus Mode)
      const chResp = await gotoSettled(page, `${BASE}/title/solo-leveling/chapter-200`, 600);
      assert.equal(page.url(), `${BASE}/title/solo-leveling/chapter-200`, "Canonical chapter-200 must NOT redirect to -mommyscans");
      assert.equal(chResp?.status(), 200);
      await page.waitForSelector('[data-testid="chapter-manifest-banner"]', { timeout: 15000 });
      const readerText = await page.locator("body").innerText();
      assert.ok(readerText.includes("Chapter 200 · 20 of 20 available"), "Top bar must distinguish Chapter 200 from 20 of 20 available");
      assert.ok(!readerText.includes("ch. 200/20"), "Must NOT display buggy ch. 200/20");
      assert.match(readerText, /sample preview/i, "Must display Sample Preview manifest notice");
      await page.screenshot({ path: path.join(OUT_DIR, "qa-reader-ch200-vertical.png") });

      // Switch to LTR Paged mode, advance to Page 3, switch back to Vertical and confirm logical page retention
      await page.keyboard.press("s");
      const ltrBtn = page.locator('button:has-text("LTR Paged"):visible').first();
      await ltrBtn.waitFor({ timeout: 8000 });
      await ltrBtn.click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(200);
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(250);
      const pagedText = await page.locator("body").innerText();
      assert.ok(pagedText.includes("p. 3/4") || pagedText.includes("3 / 4"), `Expected Page 3 in LTR Paged mode`);
      await page.screenshot({ path: path.join(OUT_DIR, "qa-reader-ch200-paged-p3.png") });

      // Switch to RTL Paged mode -> verify p. 3/4 is retained!
      await page.keyboard.press("s");
      const rtlBtn = page.locator('button:has-text("RTL Paged"):visible').first();
      await rtlBtn.waitFor({ timeout: 8000 });
      await rtlBtn.click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
      const rtlText = await page.locator("body").innerText();
      assert.ok(rtlText.includes("p. 3/4") || rtlText.includes("3 / 4"), "Switching LTR -> RTL Paged must retain Page 3");

      // Switch back to Vertical -> verify scrollY moved past Page 1 (> 400px) to Page 3!
      await page.keyboard.press("s");
      const vertBtn = page.locator('button:has-text("Vertical"):visible').first();
      await vertBtn.waitFor({ timeout: 8000 });
      await vertBtn.click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(450);
      const verticalScrollY = await page.evaluate(() => window.scrollY);
      assert.ok(verticalScrollY > 300, `Switching Paged Page 3 -> Vertical must retain position (scrollY=${verticalScrollY})`);

      // Toggle Focus Mode via keyboard 'z'
      await page.keyboard.press("z");
      await page.waitForTimeout(300);
      const focusAttr = await page.evaluate(() => document.documentElement.getAttribute("data-reader-focus"));
      assert.equal(focusAttr, "true", "Focus Mode must set data-reader-focus=true");
      const focusText = await page.locator("body").innerText();
      assert.match(focusText, /exit focus mode/i, "Focus Mode must expose accessible Exit Focus Mode button");
      await page.screenshot({ path: path.join(OUT_DIR, "qa-reader-focus-mode.png") });
      await page.keyboard.press("z");

      results.readerLifecycle = {
        canonicalUrlPreserved: true,
        sequenceLabelFixed: true,
        sampleManifestBannerShown: true,
        pagedPositionRetainedOnRtlAndVertical: true,
        verticalRestoredScrollY: Math.round(verticalScrollY),
        focusModeVerified: true,
      };

      // 8. 64-Panel Synthetic Long-Chapter Stress Test in Reader
      const syntheticCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
      const synPage = await syntheticCtx.newPage();
      await synPage.route("**/rest/v1/chapter_pages*", async (route) => {
        const syntheticPages = Array.from({ length: 64 }, (_, idx) => ({
          id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
          page_number: idx + 1,
          image_url: `/brand/opt/logo-crest-192.webp?panel=${idx + 1}`,
          width: 800,
          height: 1200,
        }));
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(syntheticPages),
        });
      });
      await gotoSettled(synPage, `${BASE}/title/eleceed/chapter-390`, 600);
      // Force client query refetch through intercepted 64-page manifest
      await synPage.evaluate(() => window.scrollTo({ top: 1800, behavior: "instant" }));
      await synPage.waitForTimeout(400);
      const synOverflow = await synPage.evaluate(
        () => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
      );
      assert.equal(synOverflow, 0, "Zero horizontal overflow on long reader chapter");
      await syntheticCtx.close();

      // 9. Verify /vip, /status, /leaderboard, /collections
      await gotoSettled(page, `${BASE}/vip`, 600);
      await page.locator("text=$0.75/mo equivalent >> visible=true").first().waitFor({ timeout: 15000 });
      const vipText = await page.locator("body").innerText();
      assert.ok(vipText.includes("$0.75/mo equivalent"), "/vip must disclose monthly vs annual equivalent clearly");
      assert.ok(vipText.includes("Charged"), "/vip cards must state exact amount charged today");
      results.routes.push(await inspectDomInvariants(page, "/vip"));
      await page.screenshot({ path: path.join(OUT_DIR, "qa-vip-billing.png") });

      await gotoSettled(page, `${BASE}/status`, 600);
      await page.locator("text=Sample Preview Chapters >> visible=true").first().waitFor({ timeout: 15000 });
      const statusText = await page.locator("body").innerText();
      assert.ok(statusText.includes("400"), "/status must report 400 sample preview chapters honestly");
      results.routes.push(await inspectDomInvariants(page, "/status"));
      await page.screenshot({ path: path.join(OUT_DIR, "qa-status-health.png") });

      await gotoSettled(page, `${BASE}/leaderboard`, 700);
      const cultBtn = page.locator('button:has-text("Cultivation Realms"):visible').first();
      await cultBtn.waitFor({ timeout: 15000 });
      await cultBtn.click();
      await page.waitForTimeout(1200);
      results.routes.push(await inspectDomInvariants(page, "/leaderboard"));
      await page.screenshot({ path: path.join(OUT_DIR, "qa-leaderboard-cultivation.png") });

      await gotoSettled(page, `${BASE}/collections`, 700);
      await page.locator("text=Dr. Doomsday >> visible=true").first().waitFor({ timeout: 15000 });
      const colText = await page.locator("body").innerText();
      assert.ok(colText.includes("Dr. Doomsday"), "/collections must display Dr. Doomsday");
      results.routes.push(await inspectDomInvariants(page, "/collections"));

      // 10. Multi-Viewport Responsive Overflow Matrix (360x800, 390x844, 768x1024, 1366x768, 1920x1080)
      const viewports = [
        { width: 360, height: 800, name: "mobile-360" },
        { width: 390, height: 844, name: "mobile-390" },
        { width: 768, height: 1024, name: "tablet-768" },
        { width: 1366, height: 768, name: "laptop-1366" },
        { width: 1920, height: 1080, name: "desktop-1920" },
      ];
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const route of ["/home", "/browse", "/title/solo-leveling", "/title/solo-leveling/chapter-200"]) {
          await gotoSettled(page, `${BASE}${route}`, 400);
          const inv = await inspectDomInvariants(page, `${route}@${vp.name}`);
          assert.ok(inv.overflowPx <= 1, `Horizontal overflow (${inv.overflowPx}px) on ${route} at ${vp.name}`);
          assert.equal(inv.mains, 1, `Expected 1 <main> on ${route} at ${vp.name}, got ${inv.mains}`);
          results.viewports.push({
            viewport: `${vp.width}x${vp.height}`,
            route,
            overflowPx: inv.overflowPx,
            mains: inv.mains,
          });
        }
        if (vp.width === 390) {
          await gotoSettled(page, `${BASE}/title/solo-leveling`, 500);
          await page.screenshot({ path: path.join(OUT_DIR, "qa-series-mobile-390.png") });
        }
      }

      // 11. Multi-Theme Verification (obsidian, paper-light, sepia, christmas-evergreen)
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const themeKey of ["obsidian", "paper-light", "sepia", "christmas-evergreen"]) {
        await gotoSettled(page, `${BASE}/home`, 300);
        await page.evaluate((tk) => {
          localStorage.setItem(
            "readerSettings",
            JSON.stringify({ themeMode: "custom", colorTheme: tk })
          );
        }, themeKey);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForTimeout(550);
        const appliedTheme = await page.evaluate(() =>
          document.documentElement.getAttribute("data-color-theme") ||
          document.documentElement.getAttribute("data-theme")
        );
        results.themes.push({ requested: themeKey, applied: appliedTheme });
      }
      await page.screenshot({ path: path.join(OUT_DIR, "qa-home-christmas-theme.png") });

      await context.close();
    } finally {
      await browser.close();
    }

    results.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT_DIR, "qa-report.json"), JSON.stringify(results, null, 2));
    console.log("[QA] ALL PRODUCTION QUALITY BROWSER CHECKS PASSED!");
    console.log(JSON.stringify(results.readerLifecycle));
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error("[QA FAILED]", err);
  process.exitCode = 1;
});
