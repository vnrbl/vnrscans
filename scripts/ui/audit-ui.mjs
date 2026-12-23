import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, v = "true"] = a.replace(/^--/, "").split("=");
    return [k, v];
  })
);

const phase = args.get("phase") || "before";
const port = args.get("port") || "3012";
const baseUrl = `http://127.0.0.1:${port}`;
const outDir = path.resolve("docs", "ui", "screenshots", phase);
fs.mkdirSync(outDir, { recursive: true });

const viewports =
  phase === "after"
    ? [
        { name: "mobile-360", width: 360, height: 800 },
        { name: "mobile-390", width: 390, height: 844 },
        { name: "tablet-768", width: 768, height: 1024 },
        { name: "tablet-1024", width: 1024, height: 768 },
        { name: "desktop-1440", width: 1440, height: 900 },
        { name: "desktop-1920", width: 1920, height: 1080 },
      ]
    : [
        { name: "mobile-390", width: 390, height: 844 },
        { name: "tablet-768", width: 768, height: 1024 },
        { name: "desktop-1440", width: 1440, height: 900 },
      ];

const routes = [
  { name: "home", path: "/home" },
  { name: "browse", path: "/browse" },
  { name: "series", path: "/title/solo-leveling" },
  { name: "auth", path: "/auth" },
  { name: "vip", path: "/vip" },
  { name: "status", path: "/status" },
  ...(phase === "before" ? [{ name: "landing", path: "/" }] : [{ name: "landing", path: "/" }]),
];

const themesToCapture =
  phase === "after"
    ? [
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
      ]
    : [];

async function launchBrowser() {
  for (const channel of ["msedge", "chrome", undefined]) {
    try {
      return await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
    } catch {
      // try next
    }
  }
  throw new Error("Could not launch Edge or Chromium via playwright-core");
}

async function main() {
  const browser = await launchBrowser();
  const report = {
    phase,
    baseUrl,
    capturedAt: new Date().toISOString(),
    checks: [],
    themes: [],
  };

  try {
    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();

      const consoleErrors = [];
      page.on("pageerror", (err) => consoleErrors.push(err.message));

      for (const route of routes) {
        // Capture full matrix for primary viewports; capture home+browse on extra widths
        if (
          phase === "after" &&
          ["mobile-360", "tablet-1024", "desktop-1920"].includes(vp.name) &&
          !["home", "browse", "series"].includes(route.name)
        ) {
          continue;
        }

        consoleErrors.length = 0;
        const url = `${baseUrl}${route.path}`;
        const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => null);
        await page.waitForTimeout(900);

        const metrics = await page.evaluate(() => {
          const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
          const scrollWidth = document.documentElement.scrollWidth;
          const innerWidth = window.innerWidth;
          const imgs = Array.from(document.querySelectorAll("img"));
          const brokenImgs = imgs.filter((i) => i.complete && i.naturalWidth === 0 && !i.src.startsWith("data:")).length;
          const smallTargets = Array.from(document.querySelectorAll("a, button"))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.width < 32 && r.height < 32;
            })
            .length;
          const bodyBg = getComputedStyle(document.body).backgroundColor;
          const bodyColor = getComputedStyle(document.body).color;
          const dataTheme = document.documentElement.getAttribute("data-color-theme") || "";
          return { overflowX, scrollWidth, innerWidth, totalImgs: imgs.length, brokenImgs, smallTargets, bodyBg, bodyColor, dataTheme };
        });

        const file = `${route.name}-${vp.name}.png`;
        await page.screenshot({ path: path.join(outDir, file), fullPage: false }).catch(() => {});

        report.checks.push({
          route: route.path,
          viewport: vp.name,
          status: res?.status() ?? 0,
          ...metrics,
          consoleErrors: [...consoleErrors].slice(0, 5),
          screenshot: `docs/ui/screenshots/${phase}/${file}`,
        });
      }

      await context.close();
    }

    // Theme gallery screenshots on desktop 1440x900
    if (themesToCapture.length > 0) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();

      for (const themeKey of themesToCapture) {
        await page.addInitScript((tk) => {
          try {
            const raw = localStorage.getItem("readerSettings");
            const prev = raw ? JSON.parse(raw) : {};
            localStorage.setItem(
              "readerSettings",
              JSON.stringify({ ...prev, colorTheme: tk, themeMode: "custom", customAccentHex: "", customSecondaryHex: "", customHighlightHex: "" })
            );
          } catch {}
        }, themeKey);

        await page.goto(`${baseUrl}/home`, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => null);
        await page.waitForTimeout(700);
        const info = await page.evaluate(() => ({
          dataTheme: document.documentElement.getAttribute("data-color-theme"),
          dataMode: document.documentElement.getAttribute("data-theme-mode"),
          bg: getComputedStyle(document.body).backgroundColor,
          fg: getComputedStyle(document.body).color,
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        }));
        const file = `theme-${themeKey}-home.png`;
        await page.screenshot({ path: path.join(outDir, file), fullPage: false }).catch(() => {});
        report.themes.push({ themeKey, ...info, screenshot: `docs/ui/screenshots/${phase}/${file}` });
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const reportPath = path.resolve("docs", "ui", `audit-${phase}.json`);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  const overflows = report.checks.filter((c) => c.overflowX).length;
  const errors = report.checks.reduce((n, c) => n + c.consoleErrors.length, 0);
  const broken = report.checks.reduce((n, c) => n + c.brokenImgs, 0);
  console.log(
    `UI_AUDIT_${phase.toUpperCase()}: checks=${report.checks.length} themes=${report.themes.length} overflows=${overflows} consoleErrors=${errors} brokenImgs=${broken}`
  );
  if (overflows > 0) {
    console.log("OVERFLOWS:", report.checks.filter((c) => c.overflowX).map((c) => `${c.route}@${c.viewport}(${c.scrollWidth}>${c.innerWidth})`).join(", "));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
