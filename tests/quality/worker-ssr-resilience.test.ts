import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { middleware } from "../../src/middleware";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("Root App Router defines global-error.tsx so SSR never falls back to legacy pages/_error AmpContext", () => {
  const globalErrorPath = path.join(ROOT, "src/app/global-error.tsx");
  assert.ok(fs.existsSync(globalErrorPath), "src/app/global-error.tsx must exist");
  const src = fs.readFileSync(globalErrorPath, "utf8");
  assert.ok(src.startsWith('"use client";'), "global-error.tsx must be a client component");
  assert.ok(src.includes('<html lang="en"'), "global-error.tsx must render <html lang=\"en\">");
  assert.ok(src.includes("<main"), "global-error.tsx must render a <main> landmark");
  assert.ok(src.includes('role="alert"'), "global-error.tsx must announce errors via role=\"alert\"");
});

test("Vercel regional compute is co-located in dub1 (eu-west-1) alongside Supabase Postgres", () => {
  const vercelCfg = JSON.parse(readSrc("vercel.json"));
  assert.deepEqual(
    vercelCfg.regions,
    ["dub1"],
    "vercel.json must pin Function compute to dub1 (AWS eu-west-1) matching Supabase Postgres"
  );
});

test("Root layout stays static/ISR-capable while /auth and (authenticated) enforce dynamic isolation", () => {
  const rootLayout = readSrc("src/app/layout.tsx");
  assert.ok(
    !rootLayout.includes("force-dynamic"),
    "Root src/app/layout.tsx must not force-dynamic across public static/ISR routes"
  );
  assert.ok(
    !/\b(headers|cookies)\s*\(/.test(rootLayout),
    "Root src/app/layout.tsx must not call headers() or cookies(), which would emit private, no-store on all public pages"
  );

  const authLayout = readSrc("src/app/auth/layout.tsx");
  assert.ok(
    authLayout.includes('export const dynamic = "force-dynamic";'),
    "src/app/auth/layout.tsx must isolate host-aware auth shell dynamically"
  );

  const authedLayout = readSrc("src/app/(authenticated)/layout.tsx");
  assert.ok(
    authedLayout.includes('export const dynamic = "force-dynamic";'),
    "src/app/(authenticated)/layout.tsx must enforce per-request dynamic rendering on private/admin routes"
  );
});

test("Public reader routes export bounded ISR revalidate and /home eliminates N+1 chapter queries", () => {
  const isrRoutes: Array<[string, RegExp]> = [
    ["src/app/page.tsx", /export const revalidate = 120;/],
    ["src/app/home/page.tsx", /export const revalidate = 60;/],
    ["src/app/browse/page.tsx", /export const revalidate = 120;/],
    ["src/app/title/[slug]/page.tsx", /export const revalidate = 120;/],
    ["src/app/title/[slug]/[chapterSlug]/page.tsx", /export const revalidate = 300;/],
    ["src/app/tags/page.tsx", /export const revalidate = 300;/],
    ["src/app/articles/page.tsx", /export const revalidate = 300;/],
    ["src/app/articles/[slug]/page.tsx", /export const revalidate = 300;/],
    ["src/app/novels/page.tsx", /export const revalidate = 120;/],
  ];

  for (const [file, pattern] of isrRoutes) {
    const content = readSrc(file);
    assert.match(content, pattern, `${file} must declare bounded ISR revalidation`);
    assert.ok(!content.includes('dynamic = "force-dynamic"'), `${file} must not force-dynamic`);
  }

  const browseSrc = readSrc("src/app/browse/page.tsx");
  assert.ok(
    !browseSrc.includes("searchParams"),
    "src/app/browse/page.tsx must not await searchParams on SSR (client ExploreUrlObserver handles query params so /browse prerenders at edge)"
  );

  const homeSrc = readSrc("src/app/home/page.tsx");
  assert.ok(
    homeSrc.includes("first_chapters:chapters(") && !homeSrc.includes("rawCarousel.map(async"),
    "src/app/home/page.tsx must fetch earliest chapter via embedded PostgREST lateral join instead of 20 N+1 queries"
  );

  const adminService = readSrc("src/lib/admin/server-service.ts");
  assert.ok(
    adminService.includes('revalidateTag("home")') &&
      adminService.includes('revalidateTag("catalog")') &&
      adminService.includes("revalidatePath("),
    "revalidatePublicReaderCache must purge both unstable_cache tags and ISR paths"
  );
});

test("Middleware enforces private, no-store on bearer-authenticated & admin requests while letting public ISR cache freely", () => {
  // Anonymous public GET -> passes through cleanly without private/no-store override
  const anonHome = middleware(
    new NextRequest("https://www.vnrscans.com/home", {
      headers: { host: "www.vnrscans.com" },
    })
  );
  assert.equal(
    anonHome.headers.get("Cache-Control"),
    null,
    "Anonymous public GET must let Next.js ISR/Static emit native Vercel CDN cache headers"
  );

  // Bearer-authenticated GET on public path -> strictly private, no-store
  const authedRead = middleware(
    new NextRequest("https://www.vnrscans.com/home", {
      headers: {
        host: "www.vnrscans.com",
        authorization: "Bearer test_jwt_token",
      },
    })
  );
  assert.match(
    authedRead.headers.get("Cache-Control") || "",
    /private,\s*no-store/,
    "Authenticated Authorization requests must never be cached publicly"
  );
  assert.match(authedRead.headers.get("Vary") || "", /Authorization/);

  // Admin subdomain -> strictly private, no-store + noindex
  const adminReq = middleware(
    new NextRequest("https://admin.vnrscans.com/chapters", {
      headers: { host: "admin.vnrscans.com" },
    })
  );
  assert.match(
    adminReq.headers.get("Cache-Control") || "",
    /private,\s*no-store/
  );
  assert.match(adminReq.headers.get("X-Robots-Tag") || "", /noindex/);
});
