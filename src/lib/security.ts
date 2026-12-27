/**
 * Shared security primitives for server routes, server actions, and isomorphic helpers.
 * Zero external dependencies so it runs identically in Node.js and Cloudflare Workers.
 */

export const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  Vary: "Authorization, Cookie",
};

/**
 * Reads and parses a JSON request body with a strict byte ceiling, rejecting
 * oversized payloads (HTTP 413) before JSON.parse or Zod constrained-collection
 * validation allocates unbounded memory (mitigates GHSA-mrhx-c7xc-m3w5).
 */
export async function readBoundedJson<T = unknown>(
  req: Request,
  maxBytes = 32 * 1024
): Promise<{ ok: true; data: T } | { ok: false; status: 400 | 413; error: string }> {
  const declaredLen = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return { ok: false, status: 413, error: "Payload too large" };
  }
  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > maxBytes) {
      return { ok: false, status: 413, error: "Payload too large" };
    }
    return { ok: true, data: JSON.parse(raw) as T };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON" };
  }
}

const DEFAULT_PRODUCTION_SITE_URL = "https://vnrscans.com";
const DEFAULT_ALLOWED_ORIGINS = [
  "https://vnrscans.com",
  "https://www.vnrscans.com",
  "https://admin.vnrscans.com",
  "https://mail.vnrscans.com",
];

/**
 * Constant-time string comparison.
 * Avoids early exit on mismatched characters to reduce timing side channels.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

/**
 * Extracts a bounded client IP identifier, preferring Cloudflare's authoritative header.
 */
export function getClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);

  return "unknown";
}

export interface RateLimiter {
  check(key: string): { allowed: boolean; remaining: number; resetAt: number };
  reset(key?: string): void;
  size(): number;
}

/**
 * Bounded sliding-window in-memory rate limiter with expired-entry eviction.
 * Note: per-isolate in Cloudflare Workers; pair with Cloudflare WAF Rate Limiting
 * for globally distributed enforcement.
 */
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  maxEntries?: number;
}): RateLimiter {
  const { windowMs, max, maxEntries = 2000 } = options;
  const store = new Map<string, { count: number; resetAt: number }>();

  function evictExpired(now: number) {
    for (const [k, entry] of store) {
      if (now >= entry.resetAt) {
        store.delete(k);
      }
    }
    if (store.size >= maxEntries) {
      const overflow = store.size - maxEntries + 1;
      let removed = 0;
      for (const k of store.keys()) {
        store.delete(k);
        removed++;
        if (removed >= overflow) break;
      }
    }
  }

  return {
    check(key: string) {
      const now = Date.now();
      const safeKey = String(key || "unknown").slice(0, 128);
      const existing = store.get(safeKey);

      if (!existing || now >= existing.resetAt) {
        if (store.size >= maxEntries) {
          evictExpired(now);
        }
        const entry = { count: 1, resetAt: now + windowMs };
        store.set(safeKey, entry);
        return { allowed: true, remaining: Math.max(0, max - 1), resetAt: entry.resetAt };
      }

      if (existing.count >= max) {
        return { allowed: false, remaining: 0, resetAt: existing.resetAt };
      }

      existing.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, max - existing.count),
        resetAt: existing.resetAt,
      };
    },
    reset(key?: string) {
      if (key === undefined) {
        store.clear();
      } else {
        store.delete(key);
      }
    },
    size() {
      return store.size;
    },
  };
}

/**
 * Validates that a redirect target is a strict same-origin relative path.
 * Blocks protocol-relative URLs (`//evil.com`), backslash tricks (`/\evil.com`),
 * control characters, and absolute external URLs.
 */
function hasControlCharOrBackslash(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

export function isSafeInternalRedirect(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  if (hasControlCharOrBackslash(raw)) return null;

  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;

  try {
    const parsed = new URL(trimmed, DEFAULT_PRODUCTION_SITE_URL);
    if (parsed.origin !== DEFAULT_PRODUCTION_SITE_URL) return null;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves a trusted site origin for checkout callbacks, password resets, and CSRF checks.
 * Never reflects arbitrary attacker-supplied `Origin` headers.
 */
export function getAllowedSiteOrigin(req: Request): string {
  const configured = normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const allowlist = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  if (configured) allowlist.add(configured);

  const headerOrigin = normalizeOrigin(req.headers.get("origin"));
  if (headerOrigin) {
    if (allowlist.has(headerOrigin)) return headerOrigin;

    if (process.env.NODE_ENV !== "production") {
      try {
        const parsed = new URL(headerOrigin);
        if (
          parsed.protocol === "http:" &&
          (parsed.hostname === "localhost" ||
            parsed.hostname === "127.0.0.1" ||
            parsed.hostname === "admin.localhost")
        ) {
          return parsed.origin;
        }
      } catch {
        // Ignore invalid origin
      }
    }
  }

  return configured || DEFAULT_PRODUCTION_SITE_URL;
}

/**
 * Returns true when a request carries a trusted same-site `Origin` header.
 */
export function isAllowedRequestOrigin(req: Request): boolean {
  const headerOrigin = normalizeOrigin(req.headers.get("origin"));
  if (!headerOrigin) return false;
  return getAllowedSiteOrigin(req) === headerOrigin;
}

/**
 * Safely serializes JSON-LD payloads for inline `<script type="application/ld+json">` tags,
 * neutralizing `</script>` breakout sequences.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Strips CR, LF, and NUL characters to prevent email/HTTP header injection.
 */
export function sanitizeHeaderValue(value: string, maxLength = 200): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\0]+/g, " ").trim().slice(0, maxLength);
}

/**
 * Checks whether an object key could cause prototype pollution when copied dynamically.
 */
export function isSafeObjectKey(key: string): boolean {
  return key !== "__proto__" && key !== "constructor" && key !== "prototype";
}

export interface StaffAuthSuccess {
  ok: true;
  userId: string;
  email: string | null;
  roles: string[];
}

export interface StaffAuthFailure {
  ok: false;
  status: number;
  error: string;
}

export type StaffAuthResult = StaffAuthSuccess | StaffAuthFailure;

function cleanEnvValue(raw: string | undefined): string {
  return (raw || "").replace(/^[\uFEFF\u200B-\u200D\s"']+|[\uFEFF\u200B-\u200D\s"']+$/g, "");
}

export function getSupabaseServerEnv() {
  const url = cleanEnvValue(
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL
  );
  const anonKey = cleanEnvValue(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  );
  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return { url, anonKey, serviceKey };
}

interface VerifiedTokenCacheEntry {
  userId: string;
  email: string | null;
  roles: string[];
  expiresAt: number;
}

const VERIFIED_TOKEN_CACHE_TTL_MS = 45_000;
const VERIFIED_TOKEN_CACHE_MAX = 256;
const verifiedTokenCache = new Map<string, VerifiedTokenCacheEntry>();

async function hashBearerToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const arr = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function readJwtExpMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json =
      typeof Buffer !== "undefined"
        ? Buffer.from(padded, "base64").toString("utf8")
        : atob(padded);
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Verifies a Bearer Supabase JWT and checks membership in `allowedRoles`.
 * Always fails closed if Supabase env vars are missing, token is invalid, or lookup errors.
 */
export async function verifySupabaseStaffRequest(
  req: Request,
  allowedRoles: string[] = ["admin"]
): Promise<StaffAuthResult> {
  const { url, anonKey, serviceKey } = getSupabaseServerEnv();
  if (!url || !anonKey) {
    return {
      ok: false,
      status: 503,
      error: "Authentication service is not configured.",
    };
  }

  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  const now = Date.now();
  const jwtExpMs = readJwtExpMs(token);
  if (jwtExpMs !== null && jwtExpMs <= now) {
    return { ok: false, status: 401, error: "Invalid or expired session." };
  }

  let tokenHash = "";
  try {
    tokenHash = await hashBearerToken(token);
    const cached = verifiedTokenCache.get(tokenHash);
    if (cached && cached.expiresAt > now) {
      if (allowedRoles.length > 0 && !cached.roles.some((r) => allowedRoles.includes(r))) {
        return { ok: false, status: 403, error: "Insufficient permissions." };
      }
      return {
        ok: true,
        userId: cached.userId,
        email: cached.email,
        roles: cached.roles,
      };
    } else if (cached) {
      verifiedTokenCache.delete(tokenHash);
    }
  } catch {
    // Continue to authoritative verification if digest unavailable
  }

  try {
    const userRes = await fetch(`${url}/auth/v1/user`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (!userRes.ok) {
      return { ok: false, status: 401, error: "Invalid or expired session." };
    }

    const user = (await userRes.json()) as { id?: string; email?: string | null };
    if (!user?.id) {
      return { ok: false, status: 401, error: "Invalid session user." };
    }

    // Dynamic import avoids pulling @supabase/supabase-js into lightweight bundles
    // when only pure helpers from this module are used.
    const { createClient } = await import("@supabase/supabase-js");
    const roleClient = serviceKey
      ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : createClient(url, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });

    const { data: roleRows, error: roleError } = await roleClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (roleError) {
      return { ok: false, status: 403, error: "Could not verify account permissions." };
    }

    const roles = (roleRows ?? [])
      .map((r: { role?: unknown }) => String(r.role || ""))
      .filter(Boolean);

    if (tokenHash) {
      const ceiling = jwtExpMs ? Math.max(now, jwtExpMs - 5_000) : now + VERIFIED_TOKEN_CACHE_TTL_MS;
      const expiresAt = Math.min(now + VERIFIED_TOKEN_CACHE_TTL_MS, ceiling);
      if (expiresAt > now) {
        if (verifiedTokenCache.size >= VERIFIED_TOKEN_CACHE_MAX) {
          const oldestKey = verifiedTokenCache.keys().next().value;
          if (oldestKey) verifiedTokenCache.delete(oldestKey);
        }
        verifiedTokenCache.set(tokenHash, {
          userId: String(user.id),
          email: user.email ?? null,
          roles,
          expiresAt,
        });
      }
    }

    if (allowedRoles.length > 0 && !roles.some((r) => allowedRoles.includes(r))) {
      return { ok: false, status: 403, error: "Insufficient permissions." };
    }

    return {
      ok: true,
      userId: String(user.id),
      email: user.email ?? null,
      roles,
    };
  } catch {
    return { ok: false, status: 503, error: "Authentication verification failed." };
  }
}

/**
 * Verifies a Bearer Supabase JWT for any signed-in user (no staff role requirement).
 */
export async function verifySupabaseBearerUser(
  req: Request
): Promise<{ ok: true; userId: string; email: string | null } | StaffAuthFailure> {
  const result = await verifySupabaseStaffRequest(req, []);
  if (!result.ok) return result;
  return { ok: true, userId: result.userId, email: result.email };
}
