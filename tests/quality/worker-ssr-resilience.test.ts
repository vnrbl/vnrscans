import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test("Root App Router defines global-error.tsx so workerd never falls back to legacy pages/_error AmpContext", () => {
  const globalErrorPath = path.join(ROOT, "src/app/global-error.tsx");
  assert.ok(fs.existsSync(globalErrorPath), "src/app/global-error.tsx must exist");
  const src = fs.readFileSync(globalErrorPath, "utf8");
  assert.ok(src.startsWith('"use client";'), "global-error.tsx must be a client component");
  assert.ok(src.includes('<html lang="en"'), "global-error.tsx must render <html lang=\"en\">");
  assert.ok(src.includes("<main"), "global-error.tsx must render a <main> landmark");
  assert.ok(src.includes('role="alert"'), "global-error.tsx must announce errors via role=\"alert\"");
});

test("No App Router route exports ISR revalidate that triggers cross-request ResponseCache promise sharing in workerd", () => {
  const layoutSrc = readSrc("src/app/layout.tsx");
  assert.ok(
    layoutSrc.includes('export const dynamic = "force-dynamic";'),
    "Root layout must enforce force-dynamic per-request isolation in Cloudflare Workers"
  );

  const appFiles = collectFiles(path.join(ROOT, "src/app"));
  const offending: string[] = [];
  for (const file of appFiles) {
    const content = fs.readFileSync(file, "utf8");
    if (/export\s+const\s+revalidate\s*=/.test(content)) {
      offending.push(path.relative(ROOT, file));
    }
  }
  assert.deepEqual(
    offending,
    [],
    `Found App Router files still exporting ISR revalidate (causes unsettled cross-request ResponseCache.batcher promises on canceled Worker requests): ${offending.join(", ")}`
  );
});

test("Middleware applies bounded Cloudflare Edge CDN Cache-Control headers only on safe public GET/HEAD reads", () => {
  const mw = readSrc("src/middleware.ts");
  assert.ok(
    mw.includes('req.method === "GET" || req.method === "HEAD"') &&
      mw.includes('!req.headers.has("authorization")'),
    "Middleware must restrict public CDN Cache-Control headers to unauthenticated GET/HEAD requests"
  );
  assert.ok(
    mw.includes("s-maxage=30, stale-while-revalidate=60"),
    "Root landing page / must have bounded edge s-maxage Cache-Control"
  );
  assert.ok(
    mw.includes("s-maxage=10, stale-while-revalidate=30"),
    "Reader home /home must have bounded edge s-maxage Cache-Control"
  );
  assert.ok(
    mw.includes("s-maxage=10, stale-while-revalidate=20"),
    "Catalog /browse must retain its s-maxage=10, stale-while-revalidate=20 header"
  );
  assert.ok(
    mw.includes("s-maxage=15, stale-while-revalidate=30"),
    "Series & reader /title/* routes must retain their s-maxage=15, stale-while-revalidate=30 header"
  );
});
