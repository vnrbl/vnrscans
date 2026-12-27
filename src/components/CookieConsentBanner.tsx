"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { isAdminLayoutPath, isChapterReadingPath } from "@/lib/layout";
import { isStudioWorkspaceHostname } from "@/lib/admin-routing";
import { Check, Cookie, MousePointer, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import {
  COOKIE_CONSENT_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  applyCursorConsentAttribute,
  getCookieConsentState,
  listActiveSiteCookies,
  saveCookieConsentState,
} from "@/lib/cookie-settings";

/**
 * Workable GDPR-style Cookie & Custom Cursor Consent Banner + Preferences Manager.
 * - First visit (no `mommy_cookie_consent` cookie in `document.cookie`): shows compact
 *   bottom-right prompt where "Accept Cookies" writes real cross-subdomain cookies
 *   (`mommy_cookie_consent`, `mommy_prefs`) and immediately activates the theme-adaptive
 *   custom vector SVG cursor (`data-custom-cursor="on"`).
 * - Can be reopened anytime from the footer's "Cookie Settings" button (`openCookieSettingsModal()`)
 *   to toggle Preferences, Custom Theme Cursor, or Performance Telemetry, or purge non-essential cookies.
 */
export default function CookieConsentBanner() {
  const pathname = usePathname();
  const isAdmin =
    isAdminLayoutPath(pathname) ||
    (typeof window !== "undefined" && isStudioWorkspaceHostname(window.location.hostname));
  const isChapterReader = isChapterReadingPath(pathname);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hasExistingDecision, setHasExistingDecision] = useState(false);

  const [preferencesOn, setPreferencesOn] = useState(true);
  const [customCursorOn, setCustomCursorOn] = useState(true);
  const [performanceOn, setPerformanceOn] = useState(true);
  const [activeCookies, setActiveCookies] = useState<string[]>([]);

  const refreshFromCookies = useCallback(() => {
    const state = getCookieConsentState();
    applyCursorConsentAttribute(state);
    setActiveCookies(listActiveSiteCookies());
    if (state) {
      setHasExistingDecision(true);
      setPreferencesOn(state.preferences);
      setCustomCursorOn(state.preferences && state.customCursor);
      setPerformanceOn(state.performance);
    } else {
      setHasExistingDecision(false);
      setPreferencesOn(true);
      setCustomCursorOn(true);
      setPerformanceOn(true);
    }
    return state;
  }, []);

  useEffect(() => {
    if (isAdmin) {
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute("data-custom-cursor", "off");
      }
      setVisible(false);
      return;
    }
    const initial = refreshFromCookies();
    if (!initial) {
      setVisible(true);
    }

    const onConsentChange = () => {
      refreshFromCookies();
    };

    const onOpenSettings = () => {
      refreshFromCookies();
      setExpanded(true);
      setVisible(true);
    };

    window.addEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, onOpenSettings);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
      window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, onOpenSettings);
    };
  }, [refreshFromCookies]);

  if (!visible || (isChapterReader && !expanded)) return null;

  const handleAcceptAll = () => {
    saveCookieConsentState({
      preferences: true,
      customCursor: true,
      performance: true,
    });
    setActiveCookies(listActiveSiteCookies());
    setExpanded(false);
    setVisible(false);
    toast.success("Cookies accepted — theme preferences & custom cursor enabled.");
  };

  const handleEssentialOnly = () => {
    saveCookieConsentState({
      preferences: false,
      customCursor: false,
      performance: false,
    });
    setActiveCookies(listActiveSiteCookies());
    setExpanded(false);
    setVisible(false);
    toast.info("Essential cookies only — non-essential cookies & custom cursor turned off.");
  };

  const handleSaveCustom = () => {
    const finalPrefs = preferencesOn || customCursorOn;
    const saved = saveCookieConsentState({
      preferences: finalPrefs,
      customCursor: finalPrefs ? customCursorOn : false,
      performance: performanceOn,
    });
    setActiveCookies(listActiveSiteCookies());
    setExpanded(false);
    setVisible(false);
    toast.success(
      saved.customCursor
        ? "Cookie preferences saved — custom theme cursor active."
        : "Cookie preferences saved."
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Cookie and cursor preferences"
      className="fixed bottom-[calc(5.15rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[80] sm:left-auto sm:right-4 sm:w-[400px] lg:bottom-4 lg:right-4 animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/98 backdrop-blur-md shadow-2xl p-4 text-foreground space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Cookie className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5">
                <span>Cookies &amp; Theme Cursor</span>
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                Accept cookies to save your color theme, reader preferences, and activate the theme-matched custom cursor across visits.{" "}
                <Link
                  href="/privacy"
                  className="underline underline-offset-2 text-foreground hover:text-[var(--accent-text)]"
                >
                  Privacy Policy
                </Link>
              </p>
            </div>
          </div>

          {hasExistingDecision && (
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                setVisible(false);
              }}
              aria-label="Close cookie settings"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Expandable Granular Controls */}
        {expanded && (
          <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-xs">
            {/* 1. Essential */}
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="min-w-0">
                <div className="font-semibold text-foreground">Essential Session</div>
                <div className="text-[10px] text-[var(--muted-foreground)]">
                  Sign-in security, CSRF protection &amp; saving this consent cookie.
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-mono font-semibold text-[var(--muted-foreground)]">
                Always On
              </span>
            </div>

            <div className="h-px bg-[var(--divider)]" />

            {/* 2. Functional Theme & Reader Cookies */}
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div className="min-w-0">
                <div className="font-semibold text-foreground">Theme &amp; Reader Cookies</div>
                <div className="text-[10px] text-[var(--muted-foreground)]">
                  Stores active theme, font family &amp; reader settings in browser cookies.
                </div>
              </div>
              <input
                type="checkbox"
                checked={preferencesOn}
                onChange={(e) => {
                  const next = e.target.checked;
                  setPreferencesOn(next);
                  if (!next) setCustomCursorOn(false);
                }}
                className="h-4 w-4 shrink-0 rounded accent-[var(--accent-primary)] cursor-pointer"
              />
            </label>

            <div className="h-px bg-[var(--divider)]" />

            {/* 3. Custom Theme Vector Cursor */}
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div className="min-w-0">
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  <MousePointer className="h-3 w-3 text-[var(--accent-text)]" />
                  <span>Theme Custom Cursor</span>
                </div>
                <div className="text-[10px] text-[var(--muted-foreground)]">
                  Enables the theme-styled SVG cursor (quill, nib, jade blade, prism, arrowhead).
                </div>
              </div>
              <input
                type="checkbox"
                checked={customCursorOn}
                onChange={(e) => {
                  const next = e.target.checked;
                  setCustomCursorOn(next);
                  if (next && !preferencesOn) setPreferencesOn(true);
                }}
                className="h-4 w-4 shrink-0 rounded accent-[var(--accent-primary)] cursor-pointer"
              />
            </label>

            <div className="h-px bg-[var(--divider)]" />

            {/* 4. Performance & Core Web Vitals */}
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div className="min-w-0">
                <div className="font-semibold text-foreground">Performance Telemetry</div>
                <div className="text-[10px] text-[var(--muted-foreground)]">
                  Anonymous 10%-sampled Core Web Vitals to keep chapter loading fast.
                </div>
              </div>
              <input
                type="checkbox"
                checked={performanceOn}
                onChange={(e) => setPerformanceOn(e.target.checked)}
                className="h-4 w-4 shrink-0 rounded accent-[var(--accent-primary)] cursor-pointer"
              />
            </label>

            {/* Live Active Browser Cookies Inspector */}
            <div className="mt-1 pt-2 border-t border-[var(--divider)] flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-[var(--muted-foreground)]">
              <span>Stored cookies:</span>
              {activeCookies.length === 0 ? (
                <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">none yet</span>
              ) : (
                activeCookies.map((name) => (
                  <span
                    key={name}
                    className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-foreground"
                  >
                    {name}
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {expanded ? (
            <>
              <button
                type="button"
                onClick={handleSaveCustom}
                className="cookie-accept-cursor-preview christmas-special-btn flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save Preferences</span>
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="cookie-accept-cursor-preview min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-foreground hover:bg-[var(--surface-3)] transition-colors cursor-pointer"
              >
                Accept All
              </button>
              <button
                type="button"
                onClick={handleEssentialOnly}
                className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--muted-foreground)] hover:text-foreground transition-colors cursor-pointer"
              >
                Essential Only
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleAcceptAll}
                data-christmas-cta="true"
                className="cookie-accept-cursor-preview christmas-special-btn flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 cursor-pointer"
              >
                <MousePointer className="h-3.5 w-3.5" />
                <span>Accept Cookies</span>
              </button>
              <button
                type="button"
                onClick={handleEssentialOnly}
                className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-foreground hover:bg-[var(--surface-3)] transition-colors cursor-pointer"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveCookies(listActiveSiteCookies());
                  setExpanded(true);
                }}
                aria-label="Customize cookies"
                title="Customize cookies & cursor"
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-3)] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Customize</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
