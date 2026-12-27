/**
 * Isomorphic routing, host detection, and deep-link helpers for the standalone
 * Admin Studio (`admin.vnrscans.com`) and compatible `/admin/**` fallback routes.
 */

export const ADMIN_PRODUCTION_HOST = "admin.vnrscans.com";
export const MAIL_PRODUCTION_HOST = "mail.vnrscans.com";
export const PUBLIC_PRODUCTION_ORIGIN = "https://vnrscans.com";

export function isAdminHostname(hostname?: string | null): boolean {
  if (!hostname) return false;
  const clean = hostname.trim().toLowerCase().split(":")[0];
  return clean === ADMIN_PRODUCTION_HOST || clean === "admin.localhost";
}

export function isMailHostname(hostname?: string | null): boolean {
  if (!hostname) return false;
  const clean = hostname.trim().toLowerCase().split(":")[0];
  return clean === MAIL_PRODUCTION_HOST || clean === "mail.localhost";
}

export function isStudioWorkspaceHostname(hostname?: string | null): boolean {
  return isAdminHostname(hostname) || isMailHostname(hostname);
}

const LEGACY_SUBPATH_REDIRECTS: Record<string, string> = {
  "/catalog": "/series",
  "/team": "/community",
};

export function normalizeAdminSubpath(rawPath: string): string {
  if (!rawPath) return "/";
  const [pathOnly, query = ""] = rawPath.split("?");
  let clean = pathOnly.trim().replace(/\\/g, "/");
  clean = `/${clean.replace(/^\/+/, "")}`;
  if (clean === "/admin") clean = "/";
  else if (clean.startsWith("/admin/")) {
    clean = `/${clean.slice(6).replace(/^\/+/, "")}`;
  }

  // Collapse any duplicate slashes to prevent protocol-relative open redirects
  clean = clean.replace(/\/{2,}/g, "/");

  if (clean.length > 1 && clean.endsWith("/")) {
    clean = clean.slice(0, -1);
  }

  const mapped = LEGACY_SUBPATH_REDIRECTS[clean] || clean;
  return query ? `${mapped}?${query}` : mapped;
}

/**
 * Generates an internal link for the Admin Studio:
 * - On `admin.vnrscans.com` / `admin.localhost`: `/series`, `/upload`, `/`
 * - On `vnrscans.com/admin` or `localhost:3000/admin`: `/admin/series`, `/admin/upload`, `/admin`
 */
export function adminHref(
  subpath: string,
  hostOrForceSubdomain?: boolean | string | null
): string {
  const normalized = normalizeAdminSubpath(subpath);
  const onSubdomain =
    typeof hostOrForceSubdomain === "boolean"
      ? hostOrForceSubdomain
      : typeof hostOrForceSubdomain === "string" && hostOrForceSubdomain.length > 0
        ? isAdminHostname(hostOrForceSubdomain)
        : typeof window !== "undefined" &&
          isAdminHostname(window.location.hostname);

  if (onSubdomain) {
    return normalized;
  }

  if (normalized === "/" || normalized.startsWith("/?")) {
    return `/admin${normalized.slice(1)}`;
  }
  return `/admin${normalized}`;
}

/**
 * Resolves a link back to the public reader website (`vnrscans.com`) even when
 * clicked from `admin.vnrscans.com`.
 */
export function publicReaderHref(
  path = "/home",
  hostOverride?: string | null
): string {
  const safePath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") {
    if (hostOverride && isStudioWorkspaceHostname(hostOverride)) {
      return `${PUBLIC_PRODUCTION_ORIGIN}${safePath}`;
    }
    return safePath;
  }
  const { hostname, port, protocol } = window.location;
  const effectiveHost = (hostOverride || hostname).toLowerCase().split(":")[0];
  if (
    effectiveHost === ADMIN_PRODUCTION_HOST ||
    effectiveHost === MAIL_PRODUCTION_HOST
  ) {
    return `${PUBLIC_PRODUCTION_ORIGIN}${safePath}`;
  }
  if (effectiveHost === "admin.localhost" || effectiveHost === "mail.localhost") {
    return `${protocol}//localhost${port ? `:${port}` : ""}${safePath}`;
  }
  return safePath;
}
