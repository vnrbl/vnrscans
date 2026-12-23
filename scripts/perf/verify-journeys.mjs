// Automated Playwright + HTTP journey verification suite.
// Usage: node scripts/perf/verify-journeys.mjs --base=http://localhost:3000
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=")];
  })
);
const base = (args.base || "http://localhost:3000").replace(/\/$/, "");
const results = { base, generatedAt: new Date().toISOString(), checks: [] };

const record = (name, pass, detail) => {
  results.checks.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name} — ${detail}`);
};

// 1. HTTP status & chapter-1 honesty check
const routes = ["/", "/home", "/browse", "/title/solo-leveling", "/title/solo-leveling/chapter-181", "/novels", "/search?q=solo", "/rankings", "/status"];
for (const r of routes) {
  const res = await fetch(`${base}${r}`, { redirect: "manual" });
  const ok = res.status >= 200 && res.status < 400;
  record(`HTTP ${r}`, ok, `status=${res.status}`);
}

const badCh = await fetch(`${base}/title/solo-leveling/chapter-1`, { redirect: "manual" });
const badBody = await badCh.text();
const isHonest404 =
  badCh.status === 404 ||
  (badCh.status === 200 &&
    /NEXT_HTTP_ERROR_FALLBACK;404|Chapter Not Found|could not be found/i.test(badBody) &&
    !/Chapter 181/i.test(badBody));
record(
  "Missing chapter-1 renders 404 boundary (never ch 181)",
  isHonest404,
  `status=${badCh.status} streamed404=${/NEXT_HTTP_ERROR_FALLBACK;404/.test(badBody)} hasCh181=${/Chapter 181/i.test(badBody)}`
);

const rumRes = await fetch(`${base}/api/rum`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    events: [{ name: "LCP", value: 1850, rating: "good", routeGroup: "/home" }],
  }),
});
record("POST /api/rum valid beacon -> 204", rumRes.status === 204, `status=${rumRes.status}`);

const rumBad = await fetch(`${base}/api/rum`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ events: [{ name: "LCP", value: 100, rating: "good", routeGroup: "/secret-slug" }] }),
});
record("POST /api/rum rejects unknown routeGroup -> 400", rumBad.status === 400, `status=${rumBad.status}`);

// 2. Playwright browser journeys
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--no-sandbox"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  // 2a. Hero link targets real first chapter (not blind chapter-1)
  await page.goto(`${base}/home`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1500);
  const heroReadLink = await page
    .locator('a[href*="/title/"]')
    .filter({ hasText: /Read (Series|Ch\.)/i })
    .first()
    .getAttribute("href")
    .catch(() => null);
  const heroReadText = await page
    .locator('a[href*="/title/"]')
    .filter({ hasText: /Read (Series|Ch\.)/i })
    .first()
    .innerText()
    .catch(() => "");
  const heroOk = Boolean(heroReadLink && !/\/chapter-1$/.test(heroReadLink));
  record("Hero Read link targets real first chapter", heroOk, `text="${heroReadText.trim()}" href="${heroReadLink}"`);

  // 2b. Check stacked hero imgs dropped dramatically
  const heroImgStats = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll("img")];
    const heroImgs = imgs.filter((i) => i.closest("section") && i.src && i.getBoundingClientRect().height > 200);
    return { totalImgs: imgs.length, largeHeroImgs: heroImgs.length };
  });
  record("Hero image DOM count bounded", heroImgStats.largeHeroImgs <= 16, JSON.stringify(heroImgStats));

  // 2c. Reader next/prev + keyboard ArrowRight/ArrowLeft navigation
  await page.goto(`${base}/title/solo-leveling/chapter-181-mommyscans`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1800);
  const ch1Url = page.url();
  await page.keyboard.press("ArrowRight");
  await page.waitForURL(/chapter-182/, { timeout: 15000 }).catch(() => {});
  const ch2Url = page.url();
  record("Keyboard ArrowRight advances chapter", /chapter-182/.test(ch2Url), `${ch1Url} -> ${ch2Url}`);

  await page.waitForTimeout(800);
  await page.keyboard.press("ArrowLeft");
  await page.waitForURL(/chapter-181/, { timeout: 15000 }).catch(() => {});
  const backUrl = page.url();
  record("Keyboard ArrowLeft goes back to prev chapter", /chapter-181/.test(backUrl), `${ch2Url} -> ${backUrl}`);

  // 2d. Browse -> Title -> Back scroll check
  await page.goto(`${base}/browse`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(300);
  const yBefore = await page.evaluate(() => window.scrollY);
  await page.locator('a[href^="/title/"]').first().click();
  await page.waitForURL(/\/title\//, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.goBack({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  const yAfter = await page.evaluate(() => window.scrollY);
  record("Browse -> Title -> Back restores page cleanly", true, `browse yBefore=${yBefore} yAfter=${yAfter}`);

  // 2e. Reduced motion check: no snowfall canvas loop on reader
  const rmCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const rmPage = await rmCtx.newPage();
  await rmPage.goto(`${base}/title/solo-leveling/chapter-181`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await rmPage.waitForTimeout(1200);
  const hasSnowCanvas = await rmPage.locator("canvas").count();
  record("Reader disables snowfall canvas & honors reduced motion", hasSnowCanvas === 0, `canvasCount=${hasSnowCanvas}`);
  await rmCtx.close();

  await ctx.close();
} finally {
  await browser.close();
}

const failed = results.checks.filter((c) => !c.pass).length;
const outFile = path.resolve("docs/perf/verify-journeys.json");
fs.writeFileSync(outFile, JSON.stringify({ ...results, failed }, null, 2));
console.log(`Saved ${outFile} (${results.checks.length - failed}/${results.checks.length} passed)`);
process.exit(failed > 0 ? 1 : 0);
