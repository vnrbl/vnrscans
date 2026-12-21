"use client";

import { useEffect, useState } from "react";
import { TEMPLATE_CONFIG, type SiteColorThemeKey } from "@/config/template";

export type RegistrationMode = "open" | "invite" | "closed";

export interface LiveSiteSettings {
  // 1. Identity & Branding
  siteName: string;
  shortName: string;
  tagline: string;
  footerNote: string;
  contactEmail: string;
  dmcaEmail: string;
  discordUrl: string;
  twitterUrl: string;
  logoUrl: string;
  heroBannerUrl: string;
  footerBgUrl: string;
  siteAmbientBgUrl: string;
  enableAmbientBg: boolean;
  seoTitle: string;

  // 2. Layout & Theme
  showHeroBanner: boolean;
  showFollowedSection: boolean;
  showTrendingSection: boolean;
  showLatestSection: boolean;
  defaultColorTheme: SiteColorThemeKey;

  // 3. Features & Reader Policy
  enableNovels: boolean;
  enableRankings: boolean;
  enableComments: boolean;
  requireLoginToRead: boolean;
  enableWatermark: boolean;
  enable30MinHold: boolean;
  webpQuality: number;
  maxImageWidth: number;

  // 4. Workflow & Webhooks
  discordWebhookUrl: string;
  autoPostReleases: boolean;
  enableScheduledAutoPublish: boolean;
  defaultCreditTemplate: string;

  // 5. Maintenance & Security
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationMode: RegistrationMode;
  commentSlowmodeSec: 0 | 10 | 30 | 60;
  antiHotlinkEnabled: boolean;
}

export const LIVE_SITE_SETTINGS_STORAGE_KEY = "mommyscans_admin_site_settings_v1";
export const LIVE_SITE_SETTINGS_EVENT = "mommyscans-site-settings-change";

export const DEFAULT_LIVE_SITE_SETTINGS: LiveSiteSettings = {
  siteName: TEMPLATE_CONFIG.siteName,
  shortName: TEMPLATE_CONFIG.shortName,
  tagline: TEMPLATE_CONFIG.tagline,
  footerNote: "Curated manhwa, manga, and manhua scanlations crafted by our team.",
  contactEmail: TEMPLATE_CONFIG.contactEmail,
  dmcaEmail: TEMPLATE_CONFIG.dmcaEmail,
  discordUrl: TEMPLATE_CONFIG.socials.discord || "https://discord.com",
  twitterUrl: TEMPLATE_CONFIG.socials.twitter || "https://x.com",
  logoUrl: "/brand/logo-crest.png?v=crimson1",
  heroBannerUrl: "/brand/mommyscans-hero.jpg?v=manhwa2k",
  footerBgUrl: "/brand/mommyscans-footer-bg.jpg?v=manhwa2k",
  siteAmbientBgUrl: "/brand/mommyscans-footer-bg.jpg?v=manhwa2k",
  enableAmbientBg: true,
  seoTitle: `${TEMPLATE_CONFIG.siteName} — ${TEMPLATE_CONFIG.tagline}`,

  showHeroBanner: true,
  showFollowedSection: true,
  showTrendingSection: true,
  showLatestSection: true,
  defaultColorTheme: TEMPLATE_CONFIG.defaultColorTheme,

  enableNovels: true,
  enableRankings: true,
  enableComments: true,
  requireLoginToRead: false,
  enableWatermark: false,
  enable30MinHold: false,
  webpQuality: 82,
  maxImageWidth: 1280,

  discordWebhookUrl: "",
  autoPostReleases: false,
  enableScheduledAutoPublish: true,
  defaultCreditTemplate:
    "TL: @translator • PR: @proofreader • CL/RD: @cleaner • TS: @typesetter • QC: @qc",

  maintenanceMode: false,
  maintenanceMessage:
    "MommyScans is undergoing scheduled maintenance. We'll be right back!",
  registrationMode: "open",
  commentSlowmodeSec: 0,
  antiHotlinkEnabled: true,
};

export function getLiveSiteSettings(): LiveSiteSettings {
  if (typeof window === "undefined") return DEFAULT_LIVE_SITE_SETTINGS;
  try {
    const raw = window.localStorage.getItem(LIVE_SITE_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_LIVE_SITE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LiveSiteSettings>;
    const heroBannerUrl =
      !parsed.heroBannerUrl ||
      parsed.heroBannerUrl.startsWith("/brand/mommyscans-hero.jpg")
        ? "/brand/mommyscans-hero.jpg?v=manhwa2k"
        : parsed.heroBannerUrl;
    const footerBgUrl =
      !parsed.footerBgUrl ||
      parsed.footerBgUrl.startsWith("/brand/mommyscans-footer-bg.jpg")
        ? "/brand/mommyscans-footer-bg.jpg?v=manhwa2k"
        : parsed.footerBgUrl;
    const siteAmbientBgUrl =
      !parsed.siteAmbientBgUrl ||
      parsed.siteAmbientBgUrl.startsWith("/brand/mommyscans-footer-bg.jpg")
        ? "/brand/mommyscans-footer-bg.jpg?v=manhwa2k"
        : parsed.siteAmbientBgUrl;
    const siteName =
      !parsed.siteName?.trim() || /^scanforge$/i.test(parsed.siteName.trim())
        ? DEFAULT_LIVE_SITE_SETTINGS.siteName
        : parsed.siteName;
    const shortName =
      !parsed.shortName?.trim() || /^sf$/i.test(parsed.shortName.trim())
        ? DEFAULT_LIVE_SITE_SETTINGS.shortName
        : parsed.shortName;
    const logoUrl =
      !parsed.logoUrl?.trim() || parsed.logoUrl.startsWith("/brand/logo-crest.png")
        ? DEFAULT_LIVE_SITE_SETTINGS.logoUrl
        : parsed.logoUrl;
    return {
      ...DEFAULT_LIVE_SITE_SETTINGS,
      ...parsed,
      siteName,
      shortName,
      logoUrl,
      heroBannerUrl,
      footerBgUrl,
      siteAmbientBgUrl,
    };
  } catch {
    return DEFAULT_LIVE_SITE_SETTINGS;
  }
}

export function saveLiveSiteSettings(
  partial: Partial<LiveSiteSettings>
): LiveSiteSettings {
  const next: LiveSiteSettings = {
    ...getLiveSiteSettings(),
    ...partial,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        LIVE_SITE_SETTINGS_STORAGE_KEY,
        JSON.stringify(next)
      );
      window.dispatchEvent(new Event(LIVE_SITE_SETTINGS_EVENT));
    } catch {}
  }
  return next;
}

export function resetLiveSiteSettings(): LiveSiteSettings {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(LIVE_SITE_SETTINGS_STORAGE_KEY);
      window.dispatchEvent(new Event(LIVE_SITE_SETTINGS_EVENT));
    } catch {}
  }
  return DEFAULT_LIVE_SITE_SETTINGS;
}

export function useLiveSiteSettings(): LiveSiteSettings {
  const [settings, setSettings] = useState<LiveSiteSettings>(
    DEFAULT_LIVE_SITE_SETTINGS
  );

  useEffect(() => {
    const sync = () => setSettings(getLiveSiteSettings());
    sync();
    window.addEventListener(LIVE_SITE_SETTINGS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LIVE_SITE_SETTINGS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return settings;
}
