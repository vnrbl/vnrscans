// Probes public routes and prints HTTP status, TTFB, bytes, and cache headers.
// Usage: node scripts/perf/route-health.mjs --base=https://vnrscans.com
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=")];
  })
);
const base = (args.base || "https://vnrscans.com").replace(/\/$/, "");
const routes = (
  args.routes ||
  "/,/home,/browse,/title/solo-leveling,/title/solo-leveling/chapter-181,/novels,/rankings,/status,/brand/opt/logo-crest-192.webp"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

let failed = 0;
console.log(`Route health probe -> ${base}`);
console.log("STATUS | TTFB   | BYTES   | CACHE-CONTROL | NEXT-CACHE | CF | ROUTE");
for (const route of routes) {
  const url = `${base}${route}`;
  const t0 = performance.now();
  try {
    const res = await fetch(url, { redirect: "manual" });
    const ttfb = Math.round(performance.now() - t0);
    const buf = await res.arrayBuffer();
    const cc = res.headers.get("cache-control") || "-";
    const nx = res.headers.get("x-nextjs-cache") || "-";
    const cf = res.headers.get("cf-cache-status") || "-";
    const ok = res.status >= 200 && res.status < 400;
    if (!ok) failed++;
    console.log(
      `${String(res.status).padEnd(6)} | ${String(ttfb + "ms").padEnd(6)} | ${String(buf.byteLength).padEnd(7)} | ${cc.slice(0, 38).padEnd(38)} | ${nx.padEnd(10)} | ${cf.padEnd(4)} | ${route}`
    );
  } catch (err) {
    failed++;
    console.log(`ERR    | -      | -       | ${err.message} | - | - | ${route}`);
  }
}
process.exit(failed > 0 ? 1 : 0);
