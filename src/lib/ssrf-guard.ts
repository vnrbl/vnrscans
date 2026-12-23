/**
 * SSRF (Server-Side Request Forgery) Defense Utilities (Isomorphic)
 *
 * Validates URLs before server-side fetching or headless browser navigation
 * to ensure requests cannot target internal networks, cloud metadata services,
 * localhost, mapped IPv4-in-IPv6 addresses, or non-HTTP protocols.
 */

export class SsrfSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfSecurityError";
  }
}

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;

const ALLOWED_PORTS = new Set(["", "80", "443", "8080", "8443"]);

const FORBIDDEN_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "metadata.azure.com",
  "169.254.169.254",
  "100.100.100.200",
  "fd00:ec2::254",
]);

/**
 * Checks whether an IPv4 address belongs to a private, loopback, link-local,
 * carrier-grade NAT, benchmarking, multicast, or reserved range.
 */
function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true; // Malformed -> reject
  }

  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8 (Current network)
  if (a === 10) return true; // 10.0.0.0/8 (Private)
  if (a === 127) return true; // 127.0.0.0/8 (Loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (Link-local / Cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (Private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (Private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (Carrier-Grade NAT)
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true; // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (Benchmarking)
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & Reserved & 255.255.255.255

  return false;
}

/**
 * Parses an IPv6 literal (with optional `::` compression and embedded dotted IPv4)
 * into 8 16-bit hextets. Returns null if malformed.
 */
function parseIpv6ToHextets(raw: string): number[] | null {
  const ip = raw.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!ip || !ip.includes(":")) return null;

  let working = ip;
  const lastColon = working.lastIndexOf(":");
  const tail = working.slice(lastColon + 1);

  if (tail.includes(".")) {
    if (!IPV4_REGEX.test(tail)) return null;
    const octets = tail.split(".").map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const doubleParts = working.split("::");
  if (doubleParts.length > 2) return null;

  const parseGroup = (segment: string): number[] | null => {
    if (!segment) return [];
    const tokens = segment.split(":");
    const out: number[] = [];
    for (const tok of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
      out.push(parseInt(tok, 16));
    }
    return out;
  };

  const left = parseGroup(doubleParts[0]);
  if (!left) return null;

  if (doubleParts.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseGroup(doubleParts[1]);
  if (!right) return null;

  const zerosNeeded = 8 - (left.length + right.length);
  if (zerosNeeded < 1) return null;

  return [...left, ...new Array<number>(zerosNeeded).fill(0), ...right];
}

function hextetsToIpv4(h6: number, h7: number): string {
  return `${(h6 >> 8) & 0xff}.${h6 & 0xff}.${(h7 >> 8) & 0xff}.${h7 & 0xff}`;
}

/**
 * Checks whether an IPv6 address belongs to loopback, unspecified, link-local,
 * unique local, multicast, documentation, NAT64, or mapped private IPv4 ranges.
 */
function isPrivateIpv6(ip: string): boolean {
  const hextets = parseIpv6ToHextets(ip);
  if (!hextets) return true; // Malformed IPv6 -> fail closed

  const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets;
  const allZeroPrefix = h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0;

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (allZeroPrefix && h5 === 0 && h6 === 0 && (h7 === 0 || h7 === 1)) return true;

  // ::ffff:0:0/96 (IPv4-mapped IPv6, e.g. ::ffff:7f00:1 or ::ffff:169.254.169.254)
  if (allZeroPrefix && h5 === 0xffff) {
    return isPrivateIpv4(hextetsToIpv4(h6, h7));
  }

  // ::/96 (deprecated IPv4-compatible IPv6)
  if (allZeroPrefix && h5 === 0) {
    return isPrivateIpv4(hextetsToIpv4(h6, h7));
  }

  // 64:ff9b::/96 (NAT64)
  if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    return isPrivateIpv4(hextetsToIpv4(h6, h7));
  }

  // 64:ff9b:1::/48 (Local-use NAT64)
  if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0x0001) return true;

  // 100::/64 (Discard-only)
  if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;

  // 2001:db8::/32 (Documentation)
  if (h0 === 0x2001 && h1 === 0x0db8) return true;

  // 2002::/16 (6to4 embedding IPv4)
  if (h0 === 0x2002) {
    return isPrivateIpv4(hextetsToIpv4(h1, h2));
  }

  // fc00::/7 (Unique local address: fc00:: - fdff::)
  if ((h0 & 0xfe00) === 0xfc00) return true;

  // fe80::/10 (Link-local)
  if ((h0 & 0xffc0) === 0xfe80) return true;

  // ff00::/8 (Multicast)
  if ((h0 & 0xff00) === 0xff00) return true;

  return false;
}

/**
 * Validates a target URL against SSRF vulnerabilities.
 * Throws `SsrfSecurityError` if the URL targets private/internal networks or invalid protocols.
 */
function hasControlChar(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function assertSafePublicUrl(urlString: string): URL {
  if (!urlString || typeof urlString !== "string") {
    throw new SsrfSecurityError("Invalid or missing URL");
  }

  const trimmed = urlString.trim();
  if (trimmed.length > 2048 || hasControlChar(trimmed)) {
    throw new SsrfSecurityError("Malformed URL");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SsrfSecurityError("Malformed URL format");
  }

  // 1. Strict protocol check (only http and https allowed)
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SsrfSecurityError(
      `Disallowed protocol "${parsed.protocol}". Only HTTP/HTTPS are allowed.`
    );
  }

  // 2. Disallow embedded credentials (`https://user:pass@host`)
  if (parsed.username || parsed.password) {
    throw new SsrfSecurityError("URLs with embedded credentials are not permitted.");
  }

  // 3. Restrict to standard web ports
  if (!ALLOWED_PORTS.has(parsed.port)) {
    throw new SsrfSecurityError(`Disallowed port "${parsed.port}".`);
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!hostname) {
    throw new SsrfSecurityError("Missing hostname.");
  }

  // 4. Reject obvious localhost / internal / cloud metadata hostnames
  if (
    FORBIDDEN_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".lan") ||
    hostname.endsWith(".corp") ||
    hostname.endsWith(".home.arpa")
  ) {
    throw new SsrfSecurityError(`Access to internal host "${hostname}" is blocked.`);
  }

  // 5. Reject integer / hex / octal IP representations (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(hostname)) {
    throw new SsrfSecurityError("Numeric or hex IP notation is not permitted.");
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
    const parts = hostname.split(".");
    if (parts.some((p) => p.length > 1 && p.startsWith("0"))) {
      throw new SsrfSecurityError("Octal IP notation is not permitted.");
    }
  }

  // 6. IP address range validation
  if (hostname.includes(":")) {
    if (isPrivateIpv6(hostname)) {
      throw new SsrfSecurityError(`Access to private/internal IPv6 address is blocked.`);
    }
  } else if (IPV4_REGEX.test(hostname)) {
    if (isPrivateIpv4(hostname)) {
      throw new SsrfSecurityError(`Access to private/internal IP address is blocked.`);
    }
  }

  return parsed;
}

/**
 * Returns true if the URL is safe for server-side requests.
 */
export function isSafePublicUrl(urlString: string): boolean {
  try {
    assertSafePublicUrl(urlString);
    return true;
  } catch {
    return false;
  }
}

export class ResponseTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`Upstream response exceeded maximum allowed size (${maxBytes} bytes).`);
    this.name = "ResponseTooLargeError";
  }
}

export interface SafeFetchOptions extends RequestInit {
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  /** Internal test hook only: overrides `assertSafePublicUrl` if explicitly provided. */
  _validateUrl?: (url: string) => URL;
}

/**
 * Safely fetches a remote URL with:
 *  - SSRF validation on the initial URL and every redirect hop (`redirect: "manual"`)
 *  - Bounded redirect chain (default 3)
 *  - Timeout via AbortSignal (default 15s)
 *  - Bounded streaming response byte cap (default 10 MB)
 */
export async function fetchSafePublicUrl(
  urlString: string,
  options: SafeFetchOptions = {}
): Promise<{ response: Response; body: Uint8Array; finalUrl: URL }> {
  const {
    maxRedirects = 3,
    maxBytes = 10 * 1024 * 1024,
    timeoutMs = 15_000,
    _validateUrl = assertSafePublicUrl,
    ...fetchInit
  } = options;

  let currentUrl = _validateUrl(urlString);
  let redirects = 0;

  while (true) {
    const res = await fetch(currentUrl.toString(), {
      ...fetchInit,
      redirect: "manual",
      signal: fetchInit.signal ?? AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new SsrfSecurityError("Redirect response missing Location header.");
      }
      redirects += 1;
      if (redirects > maxRedirects) {
        throw new SsrfSecurityError(`Too many redirects (max ${maxRedirects}).`);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = _validateUrl(nextUrl);
      continue;
    }

    const declaredLength = Number(res.headers.get("content-length") || "");
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await res.body?.cancel().catch(() => {});
      throw new ResponseTooLargeError(maxBytes);
    }

    if (!res.body) {
      return { response: res, body: new Uint8Array(0), finalUrl: currentUrl };
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new ResponseTooLargeError(maxBytes);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const body = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return { response: res, body, finalUrl: currentUrl };
  }
}
