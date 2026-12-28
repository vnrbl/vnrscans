"use client";

import { Link } from "@/lib/router-compat";
import NextLink from "next/link";
import { ArrowUp } from "lucide-react";
import { isKnitThemeKey, migrateThemeKey } from "@/config/template";
import { getConfiguredSocialUrl, useLiveSiteSettings } from "@/lib/site-settings-store";
import { BrandLogo, LogoKnittedBeanieSvg, LogoSantaCapSvg } from "@/components/BrandLogo";
import { ChristmasSnowMountains } from "@/components/footer/ChristmasSnowMountains";
import { DeveloperCredit } from "@/components/footer/DeveloperCredit";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { openCookieSettingsModal } from "@/lib/cookie-settings";

const LINK_COLUMNS: Array<{
  heading: string;
  links: Array<{ label: string; to: string; isNextLink?: boolean }>;
}> = [
  {
    heading: "Explore",
    links: [
      { label: "Home", to: "/home" },
      { label: "Browse Catalog", to: "/browse" },
      { label: "Top Rankings", to: "/rankings" },
      { label: "Light Novels", to: "/novels" },
      { label: "Leaderboard", to: "/leaderboard" },
      { label: "Recommendations", to: "/recommendations" },
    ],
  },
  {
    heading: "Library",
    links: [
      { label: "My Library", to: "/library" },
      { label: "Reading History", to: "/reading-history" },
      { label: "Followed Series", to: "/followed" },
      { label: "Request Series", to: "/request-series" },
      { label: "Guides & Articles", to: "/articles" },
    ],
  },
  {
    heading: "Community",
    links: [
      { label: "User Profile", to: "/profile" },
      { label: "Data Directory", to: "/data-map" },
      { label: "Platform Status", to: "/status" },
    ],
  },
  {
    heading: "Platform",
    links: [
      { label: "About Us", to: "/about" },
      { label: "DMCA Takedown", to: "/dmca" },
      { label: "Contact", to: "/contact" },
      { label: "Privacy Policy", to: "/privacy", isNextLink: true },
      { label: "Terms of Service", to: "/terms", isNextLink: true },
    ],
  },
];

/**
 * Markopolo Horizon Footer — adapted from unsection.com/section/markopolo-site-links-footer-design
 *
 * Pure #010101 dark canvas, oversized metallic top wordmark with 4-point sparkle
 * emblem partially obscured behind a dark misty landscape backdrop, crisp 4-column
 * left-aligned site link grid, and minimal copyright + social utility bar.
 */
export function MarkopoloFooter() {
  const liveSettings = useLiveSiteSettings();
  const { settings } = useReaderSettings();
  const effectiveTheme =
    settings.themeMode === "system" ? "obsidian" : migrateThemeKey(settings.colorTheme, "obsidian");
  const isChristmas = effectiveTheme === "christmas-noir";
  const isAnyChristmas = effectiveTheme.startsWith("christmas-");
  const isKnit = isKnitThemeKey(effectiveTheme);
  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const wordmarkText = liveSettings.siteName.toLowerCase();

  return (
    <footer className="relative bg-[var(--background)] text-[var(--muted-foreground)] overflow-hidden border-t border-[var(--border-theme)]">
      {/* Giant Top Metallic Wordmark (sits behind the atmospheric horizon ridge) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-0 z-0 flex items-center justify-center overflow-visible pt-6 sm:pt-8"
      >
        <div className="flex items-center gap-3 sm:gap-5 px-4 whitespace-nowrap overflow-visible">
          <span className="relative inline-flex shrink-0 overflow-visible">
            <img
              src={
                !liveSettings.logoUrl || liveSettings.logoUrl.startsWith("/brand/logo-crest.png")
                  ? "/brand/opt/logo-crest-192.webp"
                  : liveSettings.logoUrl
              }
              srcSet={
                !liveSettings.logoUrl ||
                liveSettings.logoUrl.startsWith("/brand/logo-crest.png") ||
                liveSettings.logoUrl.startsWith("/brand/opt/logo-crest-")
                  ? "/brand/opt/logo-crest-96.webp 96w, /brand/opt/logo-crest-192.webp 192w, /brand/opt/logo-crest-384.webp 384w"
                  : undefined
              }
              sizes="(max-width: 640px) 48px, 96px"
              width={96}
              height={96}
              loading="lazy"
              decoding="async"
              alt=""
              className="h-[clamp(2.4rem,6.8vw,6rem)] w-[clamp(2.4rem,6.8vw,6rem)] rounded-full object-cover opacity-50 shrink-0 ring-1 ring-primary/30"
              style={{ filter: "drop-shadow(0 0 24px var(--accent-glow))" }}
            />
            {isKnit ? (
              <LogoKnittedBeanieSvg className="absolute -top-[24%] -left-[16%] z-10 h-[64%] w-[64%] opacity-85" />
            ) : isAnyChristmas && liveSettings.enableChristmasLogoCap !== false ? (
              <LogoSantaCapSvg className="absolute -top-[24%] -left-[16%] z-10 h-[64%] w-[64%] opacity-75" />
            ) : null}
          </span>
          <span className="font-semibold leading-[0.85] tracking-[-0.055em] text-[clamp(2.1rem,12.5vw,13.5rem)] bg-gradient-to-b from-foreground/25 via-foreground/10 to-transparent bg-clip-text text-transparent">
            {wordmarkText}
          </span>
        </div>
      </div>

      {/* Full-bleed dark atmospheric horizon backdrop fading smoothly to theme canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
      >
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
          className="h-full w-full object-cover object-top opacity-50 contrast-110 brightness-90"
        />
        {/* Multi-stop gradient scrim synced to active theme canvas + accent tint */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--background) 62%, transparent) 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent) 46%, var(--background) 100%)",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--background)] via-[var(--background)]/45 to-transparent" />
      </div>

      {/* 4-Column Left-Aligned Navigation Grid */}
      <div className="relative z-10 container mx-auto px-5 sm:px-8 lg:px-12 xl:px-16 pt-36 sm:pt-48 md:pt-56 pb-10 sm:pb-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 sm:gap-10">
          {LINK_COLUMNS.map((col) => (
            <div key={col.heading} className="space-y-3.5 text-left">
              <h4 className="font-display text-sm sm:text-base font-semibold text-foreground tracking-wide">
                {col.heading}
              </h4>
              <ul className="space-y-2.5 type-control">
                {col.links.map((item) => (
                  <li key={item.label}>
                    {item.isNextLink ? (
                      <NextLink
                        href={item.to}
                        className="text-foreground/85 hover:text-primary transition-colors"
                      >
                        {item.label}
                      </NextLink>
                    ) : (
                      <Link
                        to={item.to}
                        className="text-foreground/85 hover:text-primary transition-colors"
                      >
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Subtle Designer Signature — positioned in the visible middle band of the footer */}
        <div className="mt-8 sm:mt-10 pt-5 border-t border-[var(--border-theme)]/70 flex items-center justify-center">
          <DeveloperCredit />
        </div>
      </div>

      {/* Snow-Draped Library Rooftops, Illuminated Christmas Trees & Glowing Windows */}
      <ChristmasSnowMountains variant="markopolo" />

      {/* Minimal Bottom Utility Bar */}
      <div className="relative z-10 bg-[var(--background)]/90 border-t border-[var(--border-theme)]">
        <div className="container mx-auto px-5 sm:px-8 lg:px-12 xl:px-16 py-5 flex flex-col sm:flex-row flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
          <p className="inline-flex items-center gap-2 text-xs text-[var(--muted-foreground)] tracking-tight text-center sm:text-left">
            <BrandLogo size="xs" />
            <span>{new Date().getFullYear()} © {liveSettings.siteName}. All Rights Reserved.</span>
          </p>

          <div className="flex items-center gap-4 text-[var(--muted-foreground)]">
            <button
              type="button"
              onClick={openCookieSettingsModal}
              className="text-[11px] sm:text-xs text-[var(--muted-foreground)] hover:text-foreground transition-colors cursor-pointer"
            >
              Cookie Settings
            </button>
            {(() => {
              const twitterHref = getConfiguredSocialUrl(liveSettings.twitterUrl, "twitter");
              const discordHref = getConfiguredSocialUrl(liveSettings.discordUrl, "discord");
              return (
                <>
                  {twitterHref && (
                    <a
                      href={twitterHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Official Twitter / X"
                      className="hover:text-white transition-colors"
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                    </a>
                  )}
                  {discordHref && (
                    <a
                      href={discordHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Official Discord Community"
                      className="hover:text-white transition-colors"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077.0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                    </a>
                  )}
                </>
              );
            })()}

            <button
              type="button"
              onClick={scrollToTop}
              aria-label="Back to top"
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/[0.04] hover:text-white px-2 py-1 text-[11px] font-mono transition-colors cursor-pointer"
            >
              <ArrowUp className="h-3 w-3" />
              Top
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
