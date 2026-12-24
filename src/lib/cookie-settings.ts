/**
 * Real Browser Cookie & Consent Engine for MommyScans (`vnrscans.com` / `www.vnrscans.com`).
 *
 * Writes and deletes genuine parent-domain HTTP/document cookies (`document.cookie`)
 * with `Path=/; SameSite=Lax; Secure` (on HTTPS) so consent, theme, navbar layout,
 * novel reader settings, and the theme-adaptive custom vector cursor actually work,
 * persist across `vnrscans.com` and `www.vnrscans.com`, and enforce user choices in real time.
 */

import { DEFAULT_NOVEL_SETTINGS, type NovelReaderSettings } from "@/components/NovelSettingsPanel";

export const CONSENT_COOKIE_NAME = "mommy_cookie_consent";
export const PREFS_COOKIE_NAME = "mommy_prefs";
export const SETTINGS_COOKIE = "vnr_novel_settings";
export const COOKIE_CONSENT_EVENT = "vnr-cookie-consent-change";
export const OPEN_COOKIE_SETTINGS_EVENT = "vnr-open-cookie-settings";

const LEGACY_CONSENT_KEY = "vnr_cookie_consent";
const ONE_YEAR = 60 * 60 * 24 * 365;

export interface CookieConsentState {
  v: 2;
  /** Strictly necessary session, auth & security cookies (always true) */
  essential: true;
  /** Functional preference cookies (theme, typography, layout, novel settings) */
  preferences: boolean;
  /** Whether the theme-adaptive custom vector SVG cursor is enabled */
  customCursor: boolean;
  /** Privacy-safe 10%-sampled Core Web Vitals (/api/rum) & optional analytics */
  performance: boolean;
  /** ISO timestamp of user decision */
  updatedAt: string;
}

export interface SitePrefsCookiePayload {
  theme?: string;
  themeMode?: "system" | "custom";
  knitTexture?: "full" | "subtle" | "minimal";
  nav?: "spotlight" | "sidenav";
  snc?: boolean;
  readingMode?: "page" | "webtoon";
  snowfall?: boolean;
  customCursor?: boolean;
}

function resolveCookieDomain(host: string): string {
  const clean = (host || "").trim().toLowerCase();
  if (
    !clean ||
    clean === "localhost" ||
    clean === "127.0.0.1" ||
    clean.endsWith(".workers.dev") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(clean)
  ) {
    return "";
  }
  const parts = clean.split(".");
  if (parts.length >= 2) {
    return `.${parts.slice(-2).join(".")}`;
  }
  return "";
}

export function writeBrowserCookie(name: string, value: string, maxAgeSeconds: number = ONE_YEAR) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const isHttps = window.location.protocol === "https:";
  const baseDomain = resolveCookieDomain(window.location.hostname);
  const encoded = encodeURIComponent(value);

  const common = [
    `${name}=${encoded}`,
    "path=/",
    `max-age=${maxAgeSeconds}`,
    "SameSite=Lax",
    isHttps ? "Secure" : "",
  ].filter(Boolean);

  if (baseDomain) {
    document.cookie = [...common, `domain=${baseDomain}`].join("; ");
  } else {
    document.cookie = common.join("; ");
  }
}

export function deleteBrowserCookie(name: string) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const isHttps = window.location.protocol === "https:";
  const host = window.location.hostname;
  const baseDomain = resolveCookieDomain(host);
  const expired = "expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/; SameSite=Lax" + (isHttps ? "; Secure" : "");

  // Clear host-only, exact domain, and parent `.domain` variants so removal is guaranteed
  document.cookie = `${name}=; ${expired}`;
  if (host && host !== "localhost" && host !== "127.0.0.1") {
    document.cookie = `${name}=; ${expired}; domain=${host}`;
  }
  if (baseDomain) {
    document.cookie = `${name}=; ${expired}; domain=${baseDomain}`;
  }
}

export function readBrowserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Reads the verified v2 cookie consent state directly from the browser's `mommy_cookie_consent` cookie.
 * Returns `null` if the visitor has not yet accepted or customized cookies under the real cookie engine.
 */
export function getCookieConsentState(): CookieConsentState | null {
  if (typeof document === "undefined") return null;
  const raw = readBrowserCookie(CONSENT_COOKIE_NAME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (typeof parsed !== "object" || parsed === null) return null;
    const preferences = Boolean(parsed.preferences);
    return {
      v: 2,
      essential: true,
      preferences,
      customCursor: preferences ? parsed.customCursor !== false : false,
      performance: Boolean(parsed.performance),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/** Backward-compatible summary getter: `"accepted"` | `"rejected"` | `null` */
export function getCookieConsent(): "accepted" | "rejected" | null {
  const state = getCookieConsentState();
  if (!state) return null;
  return state.preferences ? "accepted" : "rejected";
}

export function applyCursorConsentAttribute(state: CookieConsentState | null) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const cursorOn = Boolean(state?.preferences && state?.customCursor);
  root.setAttribute("data-custom-cursor", cursorOn ? "on" : "off");
  root.setAttribute(
    "data-cookie-consent",
    !state ? "pending" : state.preferences ? "accepted" : "essential"
  );
}

/**
 * Saves granular cookie consent into a real `mommy_cookie_consent` browser cookie,
 * immediately writes or purges non-essential cookies (`mommy_prefs`, `vnr_novel_settings`),
 * and toggles the theme-adaptive custom cursor on `<html>`.
 */
export function saveCookieConsentState(input: {
  preferences: boolean;
  customCursor?: boolean;
  performance: boolean;
}): CookieConsentState {
  const next: CookieConsentState = {
    v: 2,
    essential: true,
    preferences: Boolean(input.preferences),
    customCursor: input.preferences ? input.customCursor !== false : false,
    performance: Boolean(input.performance),
    updatedAt: new Date().toISOString(),
  };

  // Write the consent record itself as a real cross-subdomain browser cookie
  writeBrowserCookie(CONSENT_COOKIE_NAME, JSON.stringify(next), ONE_YEAR);

  try {
    localStorage.setItem(LEGACY_CONSENT_KEY, next.preferences ? "accepted" : "rejected");
  } catch {
    /* ignore */
  }

  if (next.preferences) {
    // Immediately snapshot current reader/theme/navbar preferences into real `mommy_prefs` cookie
    syncCurrentPrefsToCookie(next.customCursor);
  } else {
    // Immediately purge all non-essential preference cookies from the browser
    deleteBrowserCookie(PREFS_COOKIE_NAME);
    deleteBrowserCookie(SETTINGS_COOKIE);
  }

  if (!next.performance && typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem("vnr_rum_sampled");
    } catch {
      /* ignore */
    }
  }

  applyCursorConsentAttribute(next);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: next }));
  }

  return next;
}

export function setCookieConsent(choice: "accepted" | "rejected") {
  if (choice === "accepted") {
    saveCookieConsentState({
      preferences: true,
      customCursor: true,
      performance: true,
    });
  } else {
    saveCookieConsentState({
      preferences: false,
      customCursor: false,
      performance: false,
    });
  }
}

export function setCustomCursorCookiePreference(enabled: boolean) {
  const current = getCookieConsentState();
  if (!current) {
    // Enabling custom cursor also opts into functional preference cookies so it persists
    saveCookieConsentState({
      preferences: true,
      customCursor: enabled,
      performance: false,
    });
    return;
  }
  saveCookieConsentState({
    preferences: enabled ? true : current.preferences,
    customCursor: enabled,
    performance: current.performance,
  });
}

export function openCookieSettingsModal() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
}

/** True when functional preference cookies may be written. */
export function cookiesAllowed(): boolean {
  return Boolean(getCookieConsentState()?.preferences);
}

/** True when Core Web Vitals / performance telemetry cookies are permitted. */
export function performanceCookiesAllowed(): boolean {
  return Boolean(getCookieConsentState()?.performance);
}

/** True when custom theme cursor is active via accepted preference cookies. */
export function isCustomCursorActive(): boolean {
  const state = getCookieConsentState();
  return Boolean(state?.preferences && state?.customCursor);
}

export function readSitePrefsCookie(): SitePrefsCookiePayload | null {
  const raw = readBrowserCookie(PREFS_COOKIE_NAME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as SitePrefsCookiePayload) : null;
  } catch {
    return null;
  }
}

export function writeSitePrefsCookie(patch: SitePrefsCookiePayload) {
  if (!cookiesAllowed()) return;
  const existing = readSitePrefsCookie() || {};
  const merged: SitePrefsCookiePayload = {
    ...existing,
    ...patch,
  };
  writeBrowserCookie(PREFS_COOKIE_NAME, JSON.stringify(merged), ONE_YEAR);
}

function syncCurrentPrefsToCookie(customCursor: boolean) {
  if (typeof window === "undefined") return;
  try {
    const rawSettings = localStorage.getItem("readerSettings");
    const parsed = rawSettings ? JSON.parse(rawSettings) : {};
    const rawNav = localStorage.getItem("template_admin_site_navbar_v1");
    const rawSnc = localStorage.getItem("template_sidenav_collapsed_v1");
    const payload: SitePrefsCookiePayload = {
      theme: typeof parsed.colorTheme === "string" ? parsed.colorTheme : "obsidian",
      themeMode: parsed.themeMode === "system" ? "system" : "custom",
      knitTexture:
        parsed.knitTextureStrength === "subtle" || parsed.knitTextureStrength === "minimal"
          ? parsed.knitTextureStrength
          : "full",
      nav: rawNav === "spotlight" || rawNav === "sidenav" ? rawNav : undefined,
      snc: rawSnc === "1",
      readingMode: parsed.readingMode === "page" ? "page" : "webtoon",
      snowfall: parsed.snowfallEnabled !== false,
      customCursor,
    };
    writeBrowserCookie(PREFS_COOKIE_NAME, JSON.stringify(payload), ONE_YEAR);

    // Also migrate any stored novel settings into its cookie
    const legacyNovel = localStorage.getItem("novel-reader-settings-v2");
    if (legacyNovel && !readBrowserCookie(SETTINGS_COOKIE)) {
      writeBrowserCookie(SETTINGS_COOKIE, legacyNovel, ONE_YEAR);
    }
  } catch {
    /* ignore */
  }
}

/** Lists our active MommyScans cookies currently present in `document.cookie` for transparency UI. */
export function listActiveSiteCookies(): string[] {
  if (typeof document === "undefined" || !document.cookie) return [];
  const names = [CONSENT_COOKIE_NAME, PREFS_COOKIE_NAME, SETTINGS_COOKIE, "googtrans"];
  return names.filter((n) => readBrowserCookie(n) !== null);
}

/** Read novel settings from the cookie, falling back to localStorage then defaults. */
export function loadNovelSettings(): NovelReaderSettings {
  const base = { ...DEFAULT_NOVEL_SETTINGS };
  let raw: string | null = null;

  const cookieVal = readBrowserCookie(SETTINGS_COOKIE);
  if (cookieVal) {
    raw = cookieVal;
  } else {
    try {
      raw = localStorage.getItem("novel-reader-settings-v2");
    } catch {
      raw = null;
    }
  }

  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.accentColor === "sky") parsed.accentColor = "purple";
      if (typeof parsed.paragraphSpacing === "number" && parsed.paragraphSpacing < 5) {
        parsed.paragraphSpacing = 28;
      }
      return { ...base, ...parsed };
    } catch {
      /* corrupted value — use defaults */
    }
  }
  return base;
}

/** Persist novel settings: cookie when consented, sessionStorage as in-session fallback. */
export function saveNovelSettings(settings: NovelReaderSettings) {
  const json = JSON.stringify(settings);
  if (cookiesAllowed()) {
    writeBrowserCookie(SETTINGS_COOKIE, json, ONE_YEAR);
    try {
      localStorage.removeItem("novel-reader-settings-v2");
    } catch {
      /* ignore */
    }
  } else {
    try {
      sessionStorage.setItem(SETTINGS_COOKIE, json);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Hydrate in-session settings for visitors who rejected cookies.
 * Returns partial settings from sessionStorage if present.
 */
export function loadSessionNovelSettings(): Partial<NovelReaderSettings> | null {
  try {
    const raw = sessionStorage.getItem(SETTINGS_COOKIE);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
