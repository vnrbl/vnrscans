"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { getCookieConsent, setCookieConsent } from "@/lib/cookie-settings";

/**
 * CookieConsentBanner — GDPR-style Accept / Reject prompt for first-time
 * (or long-absent) visitors. Renders nothing once a choice is stored.
 * Listens for consent changes so it can reappear if storage is cleared.
 */
export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sync = () => setVisible(getCookieConsent() === null);
    sync();
    window.addEventListener("vnr-cookie-consent-change", sync);
    return () => window.removeEventListener("vnr-cookie-consent-change", sync);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Cookie consent"
      className="fixed bottom-[calc(5.15rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[60] sm:left-auto sm:right-4 sm:max-w-sm lg:bottom-4 lg:right-4 animate-in fade-in slide-in-from-bottom-3 duration-300"
    >
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/96 backdrop-blur-md shadow-xl p-3.5 sm:p-4">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Cookie className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">Preference cookies</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              We store your reader &amp; theme settings locally — no ads or third-party tracking.{" "}
              <Link
                href="/privacy"
                className="underline underline-offset-2 text-foreground hover:text-[var(--accent-text)]"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCookieConsent("accepted")}
            className="flex-1 min-h-[40px] rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Accept
          </button>
          <button
            type="button"
            onClick={() => setCookieConsent("rejected")}
            className="flex-1 min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-[var(--surface-3)]"
          >
            Reject
          </button>
        </div>
      </div>
    </div>
  );
}
