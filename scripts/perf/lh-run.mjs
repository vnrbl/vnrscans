// Reliable cross-platform Lighthouse runner using local binary / npx cache (no Windows shell quoting issues).
// Usage: node scripts/perf/lh-run.mjs --base=https://vnrscans.com --label=baseline-live --runs=3 --routes=/home,/browse,...
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=")];
  })
);

const base = (args.base || "http://localhost:3000").replace(/\/$/, "");
const label = args.label || "baseline-local";
const runs = Number(args.runs || 3);
const routes = (
  args.routes ||
  "/home,/browse,/title/solo-leveling,/title/solo-leveling/chapter-181,/novels,/search?q=solo,/rankings"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const presets = (args.presets || "mobile,desktop").split(",");
const chromePath =
  process.env.CHROME_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const outDir = path.resolve("docs/perf");
fs.mkdirSync(outDir, { recursive: true });
const tmpDir = path.join(os.tmpdir(), `vnr-lh-${Date.now()}`);
fs.mkdirSync(tmpDir, { recursive: true });

function median(arr) {
  const nums = arr.filter((n) => typeof n === "number" && !Number.isNaN(n)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function round(v, d = 0) {
  if (v == null) return null;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

const results = [];

for (const preset of presets) {
  for (const route of routes) {
    const url = `${base}${route}`;
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const safe = `${preset}_${route.replace(/[^a-z0-9]+/gi, "_")}_${i}`;
      const outJson = path.join(tmpDir, `${safe}.json`);
      const lhArgs = [
        "--yes",
        "lighthouse",
        url,
        "--output=json",
        `--output-path=${outJson}`,
        "--only-categories=performance",
        "--chrome-flags=--headless=new",
        "--quiet",
      ];
      if (preset === "desktop") lhArgs.push("--preset=desktop");

      process.stdout.write(`[${label}] ${preset} ${route} run ${i + 1}/${runs} ... `);
      const cmd = process.platform === "win32" ? "cmd.exe" : "npx";
      const fullArgs = process.platform === "win32" ? ["/c", "npx", ...lhArgs] : lhArgs;
      const res = spawnSync(cmd, fullArgs, {
        env: { ...process.env, CHROME_PATH: chromePath },
        encoding: "utf8",
        timeout: 150000,
      });

      if (!fs.existsSync(outJson)) {
        console.log(`FAILED (${res.status}) ${(res.stderr || res.stdout || "").slice(0, 220)}`);
        continue;
      }
      const j = JSON.parse(fs.readFileSync(outJson, "utf8"));
      if (j.runtimeError && j.runtimeError.code !== "NO_ERROR") {
        console.log(`RUNTIME_ERR ${j.runtimeError.code}: ${j.runtimeError.message}`);
        try { fs.unlinkSync(outJson); } catch {}
        continue;
      }
      const a = j.audits || {};
      const requests = a["network-requests"]?.details?.items || [];
      const jsBytes = requests
        .filter((r) => r.resourceType === "Script")
        .reduce((s, r) => s + (r.transferSize || 0), 0);
      const imgBytes = requests
        .filter((r) => r.resourceType === "Image")
        .reduce((s, r) => s + (r.transferSize || 0), 0);
      const longTasks = a["long-tasks"]?.details?.items?.length ?? null;
      const domNodes =
        a["dom-size-insight"]?.details?.items?.[0]?.value ??
        a["dom-size"]?.numericValue ??
        null;

      const sample = {
        perf: j.categories?.performance?.score != null ? Math.round(j.categories.performance.score * 100) : null,
        lcpMs: round(a["largest-contentful-paint"]?.numericValue),
        tbtMs: round(a["total-blocking-time"]?.numericValue),
        cls: round(a["cumulative-layout-shift"]?.numericValue, 4),
        ttfbMs: round(a["server-response-time"]?.numericValue),
        fcpMs: round(a["first-contentful-paint"]?.numericValue),
        totalKB: round((a["total-byte-weight"]?.numericValue || 0) / 1024),
        jsKB: round(jsBytes / 1024),
        imgKB: round(imgBytes / 1024),
        domNodes: typeof domNodes === "number" ? domNodes : null,
        longTasks,
        reqs: requests.length,
      };
      samples.push(sample);
      console.log(
        `perf=${sample.perf} LCP=${sample.lcpMs}ms TBT=${sample.tbtMs}ms CLS=${sample.cls} TTFB=${sample.ttfbMs}ms ${sample.totalKB}KB (img=${sample.imgKB}KB js=${sample.jsKB}KB)`
      );
      try { fs.unlinkSync(outJson); } catch {}
    }

    results.push({
      preset,
      route,
      url,
      runs: samples.length,
      median: {
        perf: median(samples.map((s) => s.perf)),
        lcpMs: median(samples.map((s) => s.lcpMs)),
        fcpMs: median(samples.map((s) => s.fcpMs)),
        tbtMs: median(samples.map((s) => s.tbtMs)),
        cls: round(median(samples.map((s) => s.cls)), 4),
        ttfbMs: median(samples.map((s) => s.ttfbMs)),
        totalKB: median(samples.map((s) => s.totalKB)),
        jsKB: median(samples.map((s) => s.jsKB)),
        imgKB: median(samples.map((s) => s.imgKB)),
        domNodes: median(samples.map((s) => s.domNodes)),
        longTasks: median(samples.map((s) => s.longTasks)),
        reqs: median(samples.map((s) => s.reqs)),
      },
      samples,
    });
  }
}

try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}

const jsonPath = path.join(outDir, `${label}.json`);
fs.writeFileSync(
  jsonPath,
  JSON.stringify({ label, base, generatedAt: new Date().toISOString(), runs, results }, null, 2)
);

const mdLines = [
  `# Lighthouse Report — ${label}`,
  "",
  `- Base URL: \`${base}\``,
  `- Runs per route/preset: ${runs} (median reported)`,
  `- Generated: ${new Date().toISOString()}`,
  "",
  "| Preset | Route | Perf | LCP (ms) | FCP (ms) | TBT (ms) | CLS | TTFB (ms) | Total KB | JS KB | Img KB | Reqs | Long Tasks |",
  "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ...results.map((r) => {
    const m = r.median;
    return `| ${r.preset} | \`${r.route}\` | ${m.perf ?? "-"} | ${m.lcpMs ?? "-"} | ${m.fcpMs ?? "-"} | ${m.tbtMs ?? "-"} | ${m.cls ?? "-"} | ${m.ttfbMs ?? "-"} | ${m.totalKB ?? "-"} | ${m.jsKB ?? "-"} | ${m.imgKB ?? "-"} | ${m.reqs ?? "-"} | ${m.longTasks ?? "-"} |`;
  }),
  "",
];
const mdPath = path.join(outDir, `${label}.md`);
fs.writeFileSync(mdPath, mdLines.join("\n"));
console.log(`Saved ${jsonPath} and ${mdPath}`);
