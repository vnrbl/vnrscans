import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_PRODUCTION_HOST,
  isAdminHostname,
  isMailHostname,
  normalizeAdminSubpath,
  publicReaderHref,
} from "@/lib/admin-routing";

const PASSTHROUGH_PREFIXES = [
  "/_next/",
  "/api/",
  "/fonts/",
  "/brand/",
  "/trackers/",
  "/cosmetics/",
  "/knit/",
  "/landing-deck/",
  "/cursors/",
  "/icons/",
  "/media/",
  "/hero-scenes/",
  "/demo-catalog/",
];

const PUBLIC_READER_ONLY_EXACT = new Set([
  "/home",
  "/browse",
  "/rankings",
  "/leaderboard",
  "/cultivation",
  "/christmas",
  "/collections",
  "/library",
  "/articles",
  "/tags",
  "/search",
  "/recommendations",
  "/request-series",
  "/status",
  "/about",
  "/contact",
  "/privacy",
  "/terms",
  "/dmca",
  "/notifications",
]);

const PUBLIC_READER_ONLY_PREFIXES = [
  "/title/",
  "/articles/",
  "/tags/",
  "/user/",
  "/profile",
];

const PASSTHROUGH_EXACT = new Set([
  "/favicon.ico",
  "/favicon.png",
  "/favicon.svg",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
]);

function applyAdminSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  res.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Vary", "Host, Cookie, Authorization");
  return res;
}

function isSafePathname(pathname: string): boolean {
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return false;
  for (let i = 0; i < pathname.length; i++) {
    const c = pathname.charCodeAt(i);
    if (c <= 0x1f || c === 0x7f || c === 0x5c) return false;
  }
  return true;
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const rawHost = (
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    req.nextUrl.host ||
    ""
  )
    .split(",")[0]
    .trim();
  const forwardedProto = (req.headers.get("x-forwarded-proto") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const adminHost = isAdminHostname(rawHost);
  const mailHost = isMailHostname(rawHost);

  const buildSameHostUrl = (targetPathWithQuery: string) => {
    const [pOnly, qOnly = ""] = targetPathWithQuery.split("?");
    const u = req.nextUrl.clone();
    if (rawHost) {
      u.host = rawHost;
    }
    if (forwardedProto === "https" || forwardedProto === "http") {
      u.protocol = `${forwardedProto}:`;
    }
    u.pathname = pOnly || "/";
    u.search = qOnly ? `?${qOnly}` : "";
    return u;
  };

  // 1. Block all search-engine crawlers on admin.vnrscans.com & mail.vnrscans.com
  if ((adminHost || mailHost) && pathname === "/robots.txt") {
    const res = new NextResponse("User-agent: *\nDisallow: /\n", {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
    return applyAdminSecurityHeaders(res);
  }

  // 2. Pass through static assets & API endpoints, enforcing strict private cache isolation on authenticated or privileged API calls
  if (
    PASSTHROUGH_EXACT.has(pathname) ||
    PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    if (
      pathname.startsWith("/api/") &&
      (req.headers.has("authorization") ||
        adminHost ||
        mailHost ||
        pathname.startsWith("/api/admin/") ||
        pathname.startsWith("/api/mail/") ||
        pathname.startsWith("/api/vip/") ||
        pathname.startsWith("/api/chapters/") ||
        pathname.startsWith("/api/cosmetics/checkpoint") ||
        pathname.startsWith("/api/cosmetics/me"))
    ) {
      const res = NextResponse.next();
      res.headers.set(
        "Cache-Control",
        "private, no-store, no-cache, must-revalidate"
      );
      res.headers.set("Vary", "Host, Authorization, Cookie");
      return res;
    }
    return NextResponse.next();
  }

  // 2b. Dedicated Domain Mail Workspace: mail.vnrscans.com / mail.localhost
  if (mailHost) {
    if (req.headers.get("x-mail-workspace") === "1") {
      return applyAdminSecurityHeaders(NextResponse.next());
    }

    if (pathname === "/auth" || pathname.startsWith("/auth/")) {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("x-mail-workspace", "1");
      requestHeaders.set("x-admin-workspace", "1");
      return applyAdminSecurityHeaders(
        NextResponse.next({ request: { headers: requestHeaders } })
      );
    }

    if (
      PUBLIC_READER_ONLY_EXACT.has(pathname) ||
      PUBLIC_READER_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix))
    ) {
      const targetHref = publicReaderHref(`${pathname}${search}`, rawHost);
      return applyAdminSecurityHeaders(NextResponse.redirect(targetHref, 307));
    }

    if (pathname === "/mail" || pathname.startsWith("/mail/")) {
      const stripped = pathname === "/mail" ? "/" : pathname.slice(5);
      return applyAdminSecurityHeaders(
        NextResponse.redirect(buildSameHostUrl(`${stripped}${search}`), 308)
      );
    }

    const internalMailPath = pathname === "/" ? "/mail" : `/mail${pathname}`;
    const rewriteUrl = req.nextUrl.clone();
    rewriteUrl.pathname = internalMailPath;

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-mail-workspace", "1");
    requestHeaders.set("x-admin-workspace", "1");

    const res = NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
    return applyAdminSecurityHeaders(res);
  }

  // 3. Dedicated Subdomain Routing: admin.vnrscans.com / admin.localhost
  if (adminHost) {
    // Prevent re-entry loop if Next.js re-runs middleware after an internal rewrite
    if (req.headers.get("x-admin-workspace") === "1") {
      return applyAdminSecurityHeaders(NextResponse.next());
    }

    // Allow /auth directly on admin.vnrscans.com/auth for host-only staff sign-in
    if (pathname === "/auth" || pathname.startsWith("/auth/")) {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("x-admin-workspace", "1");
      return applyAdminSecurityHeaders(
        NextResponse.next({ request: { headers: requestHeaders } })
      );
    }

    // Redirect public-reader-only routes on admin.* cleanly to the public reader origin
    // so accidental reader links or prefetches never 404 on /admin/<reader-path>.
    if (
      PUBLIC_READER_ONLY_EXACT.has(pathname) ||
      PUBLIC_READER_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix))
    ) {
      const targetHref = publicReaderHref(`${pathname}${search}`, rawHost);
      return applyAdminSecurityHeaders(NextResponse.redirect(targetHref, 307));
    }

    // Canonicalize redundant /admin prefix on the subdomain -> clean root paths
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      const cleanTarget = normalizeAdminSubpath(`${pathname}${search}`);
      return applyAdminSecurityHeaders(
        NextResponse.redirect(buildSameHostUrl(cleanTarget), 308)
      );
    }

    // Canonicalize legacy top-level shortcuts (/catalog -> /series, /team -> /community)
    const normalized = normalizeAdminSubpath(pathname);
    if (normalized !== pathname && isSafePathname(normalized)) {
      return applyAdminSecurityHeaders(
        NextResponse.redirect(buildSameHostUrl(`${normalized}${search}`), 308)
      );
    }

    const internalPath = pathname === "/" ? "/admin" : `/admin${pathname}`;
    const rewriteUrl = req.nextUrl.clone();
    rewriteUrl.pathname = internalPath;

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-admin-workspace", "1");

    const res = NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
    return applyAdminSecurityHeaders(res);
  }

  // 4. Public Host (/admin/** 307 cutover to admin.vnrscans.com, with ?rollback=1 emergency bypass)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const redirectFlag = process.env["ADMIN_SUBDOMAIN_REDIRECT"];
    const redirectEnabled = redirectFlag === undefined ? true : redirectFlag === "true";
    const shouldRedirectToSubdomain =
      redirectEnabled &&
      !req.nextUrl.searchParams.has("rollback") &&
      /(^|\.)vnrscans\.com$/i.test(rawHost.split(":")[0]);

    if (shouldRedirectToSubdomain && isSafePathname(pathname)) {
      const cleanSubpath = normalizeAdminSubpath(`${pathname}${search}`);
      const [cleanPathOnly] = cleanSubpath.split("?");
      if (isSafePathname(cleanPathOnly || "/")) {
        const target = new URL(cleanSubpath, `https://${ADMIN_PRODUCTION_HOST}`);
        if (target.host === ADMIN_PRODUCTION_HOST) {
          return applyAdminSecurityHeaders(NextResponse.redirect(target, 307));
        }
      }
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-admin-workspace", "1");

    const res = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return applyAdminSecurityHeaders(res);
  }

  // 5. Never allow bearer-authenticated public requests to be shared in CDN cache
  if (req.headers.has("authorization")) {
    const res = NextResponse.next();
    res.headers.set(
      "Cache-Control",
      "private, no-store, no-cache, must-revalidate"
    );
    res.headers.set("Vary", "Authorization");
    return res;
  }

  // Allow Next.js Static Generation & ISR routes on Vercel to emit their native
  // prerender/ISR cache metadata (x-vercel-cache: HIT/PRERENDER/STALE + instant
  // revalidateTag/revalidatePath purges) without overwriting Cache-Control here.
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/|fonts/|trackers/|cosmetics/|knit/|landing-deck/|cursors/|icons/|hero-scenes/).*)",
  ],
};
