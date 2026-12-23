// Playwright + CDP reader benchmark: CLS, frame times, long tasks, JSHeapUsedSize.
// Usage:
//   node scripts/perf/reader-bench.mjs --url=http://localhost:3000/perf-harness/reader?n=100 --label=harness-100-before --mode=scroll
//   node scripts/perf/reader-bench.mjs --url=http://localhost:3000/title/solo-leveling/chapter-181 --label=transitions-before --mode=transitions --count=10
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=")];
  })
);

const url = args.url || "http://localhost:3000/title/solo-leveling/chapter-181";
const label = args.label || "reader-bench";
const mode = args.mode || "scroll";
const transitionCount = Number(args.count || 10);
const captureShots = args.shots === "1";

const outDir = path.resolve("docs/perf");
fs.mkdirSync(outDir, { recursive: true });
const shotDir = path.join(outDir, `shots-${label}`);
if (captureShots) fs.mkdirSync(shotDir, { recursive: true });

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu-sandbox"],
});

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });

  await page.addInitScript(() => {
    window.__perf = { cls: 0, shifts: [], longTasks: [], frameDeltas: [], lastT: 0, running: true };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) {
            window.__perf.cls += e.value;
            window.__perf.shifts.push({ t: Math.round(e.startTime), v: Math.round(e.value * 10000) / 10000 });
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__perf.longTasks.push({ t: Math.round(e.startTime), d: Math.round(e.duration) });
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {}
    const tick = (t) => {
      if (!window.__perf.running) return;
      if (window.__perf.lastT > 0) window.__perf.frameDeltas.push(t - window.__perf.lastT);
      window.__perf.lastT = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const getHeapMB = async () => {
    const { metrics } = await cdp.send("Performance.getMetrics");
    const heap = metrics.find((m) => m.name === "JSHeapUsedSize")?.value || 0;
    const nodes = metrics.find((m) => m.name === "Nodes")?.value || 0;
    return { heapMB: Math.round((heap / 1024 / 1024) * 100) / 100, nodes };
  };

  console.log(`[${label}] Loading ${url} (mode=${mode}, 4x CPU, Fast-4G)`);
  const t0 = Date.now();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1800);
  const loadMs = Date.now() - t0;

  let report = { label, url, mode, loadMs, generatedAt: new Date().toISOString() };

  if (mode === "scroll") {
    const before = await getHeapMB();
    const dims = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      imgCount: document.querySelectorAll("img").length,
    }));

    // Reset frame deltas right before active scroll
    await page.evaluate(() => { window.__perf.frameDeltas = []; window.__perf.lastT = 0; });

    const maxScroll = Math.max(0, Math.min(dims.scrollHeight - dims.innerHeight, 32000));
    const stepPx = 100;
    const stepDelayMs = 83; // ~1200 px/s
    let shotIdx = 0;
    let lastShot = Date.now();

    for (let y = 0; y < maxScroll; y += stepPx) {
      await page.mouse.wheel(0, stepPx);
      await page.waitForTimeout(stepDelayMs);
      if (captureShots && Date.now() - lastShot >= 2000 && shotIdx < 6) {
        await page.screenshot({ path: path.join(shotDir, `down-${shotIdx++}.png`) });
        lastShot = Date.now();
      }
    }
    await page.waitForTimeout(600);
    const mid = await getHeapMB();

    // Scroll back up to verify reverse stability
    const upTarget = Math.min(maxScroll, 12000);
    for (let y = 0; y < upTarget; y += stepPx * 2) {
      await page.mouse.wheel(0, -stepPx * 2);
      await page.waitForTimeout(stepDelayMs);
    }
    await page.waitForTimeout(500);

    const perf = await page.evaluate(() => {
      window.__perf.running = false;
      const imgs = [...document.querySelectorAll("img")];
      const loadedImgs = imgs.filter((i) => i.complete && i.naturalWidth > 0).length;
      const brokenImgs = imgs.filter((i) => i.complete && i.naturalWidth === 0).length;
      return {
        cls: Math.round(window.__perf.cls * 10000) / 10000,
        shiftCount: window.__perf.shifts.length,
        shifts: window.__perf.shifts.slice(0, 10),
        longTasks: window.__perf.longTasks.length,
        maxLongTaskMs: window.__perf.longTasks.reduce((m, x) => Math.max(m, x.d), 0),
        frameDeltas: window.__perf.frameDeltas,
        domImgs: imgs.length,
        loadedImgs,
        brokenImgs,
      };
    });
    const after = await getHeapMB();
    const fd = perf.frameDeltas;
    const dropped = fd.filter((d) => d > 16.7).length;
    const jank50 = fd.filter((d) => d > 50).length;

    report = {
      ...report,
      scrollHeight: dims.scrollHeight,
      scrolledPx: maxScroll,
      cls: perf.cls,
      shiftCount: perf.shiftCount,
      shifts: perf.shifts,
      longTasks: perf.longTasks,
      maxLongTaskMs: perf.maxLongTaskMs,
      frames: {
        total: fd.length,
        p50Ms: Math.round(percentile(fd, 50) * 10) / 10,
        p95Ms: Math.round(percentile(fd, 95) * 10) / 10,
        p99Ms: Math.round(percentile(fd, 99) * 10) / 10,
        over16_7msPct: fd.length ? Math.round((dropped / fd.length) * 1000) / 10 : 0,
        over50msCount: jank50,
      },
      images: { dom: perf.domImgs, loaded: perf.loadedImgs, broken: perf.brokenImgs },
      memory: { before, mid, after },
    };
  } else if (mode === "transitions") {
    const heaps = [];
    for (let i = 0; i < transitionCount; i++) {
      await page.waitForTimeout(1000);
      const m = await getHeapMB();
      const chUrl = page.url();
      heaps.push({ step: i + 1, url: chUrl, ...m });
      console.log(`  ch ${i + 1}: ${chUrl} heap=${m.heapMB}MB nodes=${m.nodes}`);

      if (i < transitionCount - 1) {
        const nextBtn = page
          .locator('a[href*="/chapter-"]')
          .filter({ hasText: /next/i })
          .first();
        const count = await nextBtn.count();
        if (count > 0) {
          await Promise.all([
            page.waitForURL((u) => u.href !== chUrl, { timeout: 20000 }).catch(() => {}),
            nextBtn.click().catch(() => {}),
          ]);
        } else {
          // Fallback: parse chapter number and navigate to next
          const match = chUrl.match(/\/chapter-(\d+)/);
          if (!match) break;
          const nextNum = Number(match[1]) + 1;
          await page.goto(chUrl.replace(/\/chapter-\d+/, `/chapter-${nextNum}`), {
            waitUntil: "domcontentloaded",
            timeout: 30000,
          });
        }
      }
    }
    const h2 = heaps[1]?.heapMB || heaps[0]?.heapMB || 0;
    const hLast = heaps[heaps.length - 1]?.heapMB || 0;
    const growthPct = h2 > 0 ? Math.round(((hLast - h2) / h2) * 1000) / 10 : 0;
    report = { ...report, transitions: heaps, heap2MB: h2, heapLastMB: hLast, growthPct };
  }

  const outFile = path.join(outDir, `reader-${label}.json`);
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(`Saved ${outFile}`);
  console.log(JSON.stringify(report, null, 2).slice(0, 1200));
} finally {
  await browser.close();
}
