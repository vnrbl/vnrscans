"use client";

import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import NextLink from "next/link";
import { ArrowUp } from "lucide-react";
import { TEMPLATE_CONFIG, type SiteFooterVariant } from "@/config/template";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { getConfiguredSocialUrl, useLiveSiteSettings } from "@/lib/site-settings-store";
import { BrandLogo } from "@/components/BrandLogo";
import {
  SITE_FOOTER_EVENT,
  getActiveFooterVariant,
} from "@/lib/site-layout-store";
import { MarkopoloFooter } from "@/components/footer/MarkopoloFooter";
import { ChristmasSnowMountains } from "@/components/footer/ChristmasSnowMountains";
import { DeveloperCredit } from "@/components/footer/DeveloperCredit";
import { openCookieSettingsModal } from "@/lib/cookie-settings";

/**
 * Global Site Footer — Controlled ONLY by Admins (never editable by regular users).
 * Switches between:
 *  - "selemen"   (selemen.liqium.com 4-band architectural footer)
 *  - "markopolo" (unsection.com/section/markopolo-site-links-footer-design)
 */
export function Footer() {
  const [variant, setVariant] = useState<SiteFooterVariant>(
    TEMPLATE_CONFIG.defaultFooter
  );

  useEffect(() => {
    const sync = () => setVariant(getActiveFooterVariant());
    sync();
    window.addEventListener(SITE_FOOTER_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SITE_FOOTER_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (variant === "markopolo") {
    return <MarkopoloFooter />;
  }

  return <SelemenFooter />;
}

/**
 * Architectural 4-Band Dark Footer — inspired by selemen.liqium.com
 *
 * 1. Monochrome atmospheric banner + bottom-aligned 3-column nav row
 * 2. Stacked gradient Contact & 50/50 Community messenger strips with 1px #515258 rules
 * 3. Center vertical hairline + editorial tagline + giant animated wordmark
 * 4. Minimal copyright & attribution bottom bar with smooth Back-to-Top button
 */
function SelemenFooter() {
  const { settings } = useReaderSettings();
  const liveSettings = useLiveSiteSettings();
  const wordmarkChars = liveSettings.siteName.split("");

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <footer className="relative bg-[var(--surface-1)] text-[var(--muted-foreground)] overflow-x-clip border-t border-[var(--border-theme)]">
      {/* ─── Band 1: Atmospheric Banner & Bottom-Aligned 3-Column Nav ─── */}
      <div className="relative h-[200px] sm:h-[240px] md:h-[280px] w-full overflow-hidden bg-[var(--background)]">
        <img
          src={
            !liveSettings.footerBgUrl || liveSettings.footerBgUrl.startsWith("/brand/mommyscans-footer-bg.jpg")
              ? "/brand/opt/mommyscans-footer-bg-960.webp"
              : liveSettings.footerBgUrl
          }
          srcSet={
            !liveSettings.footerBgUrl ||
            liveSettings.footerBgUrl.startsWith("/brand/mommyscans-footer-bg.jpg") ||
            liveSettings.footerBgUrl.startsWith("/brand/opt/mommyscans-footer-bg-")
              ? "/brand/opt/mommyscans-footer-bg-960.webp 960w, /brand/opt/mommyscans-footer-bg-1920.webp 1920w"
              : undefined
          }
          sizes="100vw"
          width={1920}
          height={1080}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-top contrast-110 opacity-50 scale-105"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[var(--background)]/65 via-[var(--background)]/35 to-[var(--surface-1)]"
        />
        <ChristmasSnowMountains variant="selemen" />
        <div className="relative z-10 container mx-auto px-5 sm:px-8 lg:px-12 xl:px-16 h-full flex items-end justify-between pb-5 sm:pb-7 text-xs sm:text-sm">
          <Link
            to="/home"
            className="inline-flex items-center gap-2 text-foreground font-semibold tracking-tight transition-opacity duration-500 hover:opacity-75"
          >
            <BrandLogo size="sm" withWordmark />
          </Link>

          <nav
            aria-label="Footer navigation"
            className="flex items-center gap-4 sm:gap-8 text-[var(--muted-foreground)]"
          >
            <Link
              to="/browse"
              className="transition-opacity duration-500 hover:opacity-50"
            >
              Browse
            </Link>
            <Link
              to="/rankings"
              className="transition-opacity duration-500 hover:opacity-50"
            >
              Rankings
            </Link>
            <Link
              to="/novels"
              className="hidden sm:inline transition-opacity duration-500 hover:opacity-50"
            >
              Novels
            </Link>
            <Link
              to="/library"
              className="hidden sm:inline transition-opacity duration-500 hover:opacity-50"
            >
              Library
            </Link>
          </nav>

          <Link
            to="/contact"
            className="text-[var(--muted-foreground)] transition-opacity duration-500 hover:text-primary"
          >
            Contact
          </Link>
        </div>
      </div>

      {/* ─── Band 2: Stacked Gradient Contact & 50/50 Community Strips ─── */}
      <div className="bg-[var(--surface-1)]">
        <div className="container mx-auto px-5 sm:px-8 lg:px-12 xl:px-16">
          {/* Row 1: Platform Contact */}
          <div className="border-b border-[var(--border-theme)] bg-gradient-to-b from-[var(--surface-1)] via-[var(--surface-1)] to-[var(--surface-2)] pt-10 sm:pt-14 pb-5 px-4 sm:px-8">
            <p className="text-center text-xs text-foreground/70 tracking-wide">
              Scanlation platform
            </p>
            <div className="mt-6 sm:mt-8 flex flex-wrap items-end justify-between gap-4">
              <a
                href={`mailto:${liveSettings.contactEmail}`}
                className="text-base sm:text-xl tracking-tight text-[var(--muted-foreground)] border-b border-[var(--border-strong)] pb-0.5 hover:text-primary transition-colors"
              >
                {liveSettings.contactEmail}
              </a>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--muted-foreground)]">
                <Link to="/dmca" className="hover:text-primary transition-colors">
                  DMCA
                </Link>
                <NextLink href="/privacy" className="hover:text-primary transition-colors">
                  Privacy
                </NextLink>
                <NextLink href="/terms" className="hover:text-primary transition-colors">
                  Terms
                </NextLink>
                <button
                  type="button"
                  onClick={openCookieSettingsModal}
                  className="hover:text-primary transition-colors cursor-pointer"
                >
                  Cookie Settings
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: 50/50 Community Messengers */}
          <div className="border-b border-[var(--border-theme)] bg-gradient-to-b from-[var(--surface-1)] via-[var(--surface-1)] to-[var(--surface-2)] pt-7 sm:pt-9 pb-5 px-4 sm:px-8">
            <p className="text-center text-xs text-foreground/70 tracking-wide">
              Community
            </p>
            {(() => {
              const discordHref = getConfiguredSocialUrl(liveSettings.discordUrl, "discord");
              const twitterHref = getConfiguredSocialUrl(liveSettings.twitterUrl, "twitter");
              return (
                <div className="mt-5 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {discordHref ? (
                    <a
                      href={discordHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 text-base sm:text-xl tracking-tight text-[var(--muted-foreground)] hover:text-primary transition-colors"
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] border border-[var(--border-strong)] transition-colors">
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                        </svg>
                      </span>
                      <span>Discord</span>
                    </a>
                  ) : (
                    <span className="flex items-center gap-3 text-sm sm:text-base tracking-tight text-[var(--muted-foreground)] opacity-60">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] border border-[var(--border-theme)]">
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                        </svg>
                      </span>
                      <span>Discord · Invite coming soon</span>
                    </span>
                  )}

                  {twitterHref ? (
                    <a
                      href={twitterHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 text-base sm:text-xl tracking-tight text-[var(--muted-foreground)] hover:text-primary transition-colors"
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] border border-[var(--border-strong)] transition-colors">
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                      </span>
                      <span>Twitter / X</span>
                    </a>
                  ) : (
                    <span className="flex items-center gap-3 text-sm sm:text-base tracking-tight text-[var(--muted-foreground)] opacity-60">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] border border-[var(--border-theme)]">
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                      </span>
                      <span>X · Official account coming soon</span>
                    </span>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* ─── Band 3: Center Vertical Hairline, Tagline & Giant Animated Wordmark ─── */}
      <div className="relative bg-[var(--surface-1)] pt-10 sm:pt-14 pb-2 overflow-hidden">
        <div className="container mx-auto px-5 sm:px-8 lg:px-12 xl:px-16 relative">
          {/* Vertical Hairline continuing down from the 50/50 split */}
          <div
            aria-hidden="true"
            className="hidden sm:block absolute -top-14 left-1/2 -translate-x-1/2 w-px h-44 md:h-56 bg-[var(--border-theme)]"
          />

          <p className="text-xs sm:text-base leading-snug text-[var(--muted-foreground)] max-w-[300px] tracking-tight opacity-70">
            {liveSettings.footerNote}
          </p>

          {/* Giant Edge-to-Edge Wordmark */}
          <div
            aria-hidden="true"
            className="mt-10 sm:mt-16 overflow-hidden select-none leading-[0.86] -ml-1 sm:-ml-2"
          >
            <div className="flex items-start font-semibold tracking-[-0.06em] text-foreground/15 text-[clamp(2.4rem,13vw,16rem)] whitespace-nowrap">
              {wordmarkChars.map((ch, idx) =>
                settings.reducedMotion ? (
                  <span key={`${ch}-${idx}`} className="inline-block">
                    {ch === " " ? "\u00A0" : ch}
                  </span>
                ) : (
                  <span
                    key={`${ch}-${idx}`}
                    className="inline-block wordmark-reveal"
                    style={{ animationDelay: `${idx * 0.045}s` }}
                  >
                    {ch === " " ? "\u00A0" : ch}
                  </span>
                )
              )}
              <sup className="text-[0.26em] font-normal ml-0.5 mt-[0.45em] opacity-80">
                ®
              </sup>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Band 4: Minimal Architectural Bottom Bar ─── */}
      <div className="bg-[var(--surface-1)] pt-2">
        <div className="container mx-auto px-5 sm:px-8 lg:px-12 xl:px-16">
          <div className="border-t border-[var(--border-theme)] py-4 sm:py-5 flex flex-col sm:flex-row flex-wrap items-center justify-between gap-x-6 gap-y-2.5 text-xs sm:text-sm">
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 text-center sm:text-left">
              <p className="inline-flex items-center gap-2 text-[var(--muted-foreground)] tracking-tight">
                <BrandLogo size="xs" />
                <span>© {new Date().getFullYear()} {liveSettings.siteName}</span>
              </p>
              <DeveloperCredit withDivider />
            </div>

            <div className="flex items-center gap-5 text-[var(--muted-foreground)]">
              <span className="hidden sm:inline opacity-75">DMCA Compliant</span>
              <button
                type="button"
                onClick={scrollToTop}
                aria-label="Back to top"
                className="inline-flex items-center gap-1 hover:text-primary transition-colors cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                Top
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
