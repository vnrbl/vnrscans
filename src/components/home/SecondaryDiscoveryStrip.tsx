"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Heart, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { getConfiguredSocialUrl, useLiveSiteSettings } from "@/lib/site-settings-store";
import { IsometricDiceIcon } from "@/components/IsometricDiceIcon";

/**
 * Compact Secondary Discovery Strip (Moved out of the hero so Latest Updates sits
 * immediately near the fold, while preserving 100% of Fate Roller, Share, Discord & VIP Support).
 */
export function SecondaryDiscoveryStrip() {
  const liveSettings = useLiveSiteSettings();
  const configuredDiscordUrl = getConfiguredSocialUrl(liveSettings.discordUrl, "discord");

  const handleShare = async () => {
    try {
      const shareUrl = window.location.origin + "/home";
      if (navigator.share) {
        await navigator.share({
          title: liveSettings.siteName,
          text: liveSettings.tagline,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success(`Copied ${liveSettings.siteName} link to clipboard`);
      }
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <section
      aria-label="Community and story discovery tools"
      className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-6 border-b border-[var(--border)]/40"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* 3D Fate Roller Card (5 cols on desktop) */}
        <div className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4 flex items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <IsometricDiceIcon className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-foreground truncate">
                Roll Your Fate
              </div>
              <p className="text-xs text-[var(--muted-foreground)] line-clamp-1">
                Roll 1–6 on the 3D die for instant curated recommendations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-dice-roll"))}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
          >
            <span>Roll Die</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Share + Discord + VIP Support Compact Row (7 cols on desktop) */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={handleShare}
            className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3.5 py-3 text-left transition-colors cursor-pointer"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--accent-text)]">
              <Share2 className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-foreground truncate">
                Share {liveSettings.siteName}
              </span>
              <span className="block text-[11px] text-[var(--muted-foreground)] truncate">
                Copy archive link
              </span>
            </span>
          </button>

          {configuredDiscordUrl ? (
            <a
              href={configuredDiscordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3.5 py-3 transition-colors"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--accent-text)]">
                <MessageCircle className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-foreground truncate">
                  Join Discord
                </span>
                <span className="block text-[11px] text-[var(--muted-foreground)] truncate">
                  Discuss new chapters
                </span>
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                toast.info(`Official ${liveSettings.siteName} Discord invite link is not configured yet.`)
              }
              aria-label={`${liveSettings.siteName} Discord invite unavailable`}
              className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3.5 py-3 text-left transition-colors cursor-pointer opacity-85"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--muted-foreground)]">
                <MessageCircle className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-foreground truncate">
                  Discord Server
                </span>
                <span className="block text-[11px] text-[var(--muted-foreground)] truncate">
                  Invite unavailable
                </span>
              </span>
            </button>
          )}

          <Link
            href="/vip"
            className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3.5 py-3 transition-colors"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--accent-text)]">
              <Heart className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-foreground truncate">
                Support Archive
              </span>
              <span className="block text-[11px] text-[var(--muted-foreground)] truncate">
                VIP perks &amp; HD scans
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
