"use client";

import { useEffect, useState } from "react";
import { TEMPLATE_CONFIG, type SiteColorThemeKey } from "@/config/template";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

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
  enableChristmasLogoCap: boolean;
  seoTitle: string;

  // 1b. Living Archive Hero & Seasonal Scene CMS
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroFeaturedLimit: number;
  hero3dEngine: "threejs" | "spline" | "video";
  heroSplineSceneUrl: string;
  heroSeasonalSceneThemeId: string;
  heroSeasonalStartsAt: string;
  heroSeasonalEndsAt: string;
  heroCustomDesktopPosterUrl: string;
  heroCustomMobilePosterUrl: string;
  heroCustomDesktopVideoUrl: string;
  heroCustomMobileVideoUrl: string;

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

/**
 * Validates that a community social URL points to an actual invite or account profile,
 * not a bare placeholder root domain like "https://discord.com" or "https://x.com".
 */
export function getConfiguredSocialUrl(
  rawUrl: string | null | undefined,
  platform: "discord" | "twitter"
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, "");

    if (platform === "discord") {
      if (host === "discord.gg") {
        return cleanPath.length >= 2 ? parsed.toString() : null;
      }
      if (host === "discord.com" || host === "discordapp.com") {
        if (
          /^invite\/[a-z0-9_-]{2,}$/i.test(cleanPath) ||
          /^channels\/[0-9]+/i.test(cleanPath)
        ) {
          return parsed.toString();
        }
        return null;
      }
      return cleanPath.length > 0 ? parsed.toString() : null;
    }

    if (platform === "twitter") {
      if (host === "x.com" || host === "twitter.com") {
        if (
          cleanPath.length >= 1 &&
          !["home", "explore", "login", "i"].includes(cleanPath.toLowerCase())
        ) {
          return parsed.toString();
        }
        return null;
      }
      return cleanPath.length > 0 ? parsed.toString() : null;
    }
  } catch {
    return null;
  }

  return null;
}

export const DEFAULT_LIVE_SITE_SETTINGS: LiveSiteSettings = {
  siteName: TEMPLATE_CONFIG.siteName,
  shortName: TEMPLATE_CONFIG.shortName,
  tagline: TEMPLATE_CONFIG.tagline,
  footerNote: "Curated manhwa, manga, and manhua scanlations crafted by our team.",
  contactEmail: TEMPLATE_CONFIG.contactEmail,
  dmcaEmail: TEMPLATE_CONFIG.dmcaEmail,
  discordUrl: TEMPLATE_CONFIG.socials.discord || "",
  twitterUrl: TEMPLATE_CONFIG.socials.twitter || "",
  logoUrl: "/brand/opt/logo-crest-192.webp",
  heroBannerUrl: "/brand/mommyscans-hero.jpg?v=manhwa2k",
  footerBgUrl: "/brand/opt/mommyscans-footer-bg-960.webp",
  siteAmbientBgUrl: "/brand/opt/mommyscans-footer-bg-960.webp",
  enableAmbientBg: true,
  enableChristmasLogoCap: true,
  seoTitle: `${TEMPLATE_CONFIG.siteName} — ${TEMPLATE_CONFIG.tagline}`,

  heroEyebrow: "Your next story awaits",
  heroHeadline: "Beyond Every Page",
  heroSubheadline:
    "Explore high-resolution manhwa, manga, manhua, and serialized light novels — curated for everyday readers and synced across every screen.",
  heroFeaturedLimit: 5,
  hero3dEngine: "threejs",
  heroSplineSceneUrl: "",
  heroSeasonalSceneThemeId: "",
  heroSeasonalStartsAt: "",
  heroSeasonalEndsAt: "",
  heroCustomDesktopPosterUrl: "",
  heroCustomMobilePosterUrl: "",
  heroCustomDesktopVideoUrl: "",
  heroCustomMobileVideoUrl: "",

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
        ? "/brand/opt/mommyscans-footer-bg-960.webp"
        : parsed.footerBgUrl;
    const siteAmbientBgUrl =
      !parsed.siteAmbientBgUrl ||
      parsed.siteAmbientBgUrl.startsWith("/brand/mommyscans-footer-bg.jpg")
        ? "/brand/opt/mommyscans-footer-bg-960.webp"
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
    // Hydrate once from live database (/api/site-settings) when configured
    void hydrateLiveSiteSettingsFromDb();
    window.addEventListener(LIVE_SITE_SETTINGS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LIVE_SITE_SETTINGS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return settings;
}

let _siteSettingsHydrated = false;
let _siteSettingsHydrating: Promise<LiveSiteSettings | null> | null = null;

export async function hydrateLiveSiteSettingsFromDb(
  force = false
): Promise<LiveSiteSettings | null> {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return null;
  if (_siteSettingsHydrated && !force) return getLiveSiteSettings();
  if (_siteSettingsHydrating && !force) return _siteSettingsHydrating;

  _siteSettingsHydrating = (async () => {
    try {
      const res = await fetch("/api/site-settings", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as any;
      if (!data?.configured) return null;
      const branding = (data.branding || {}) as Partial<LiveSiteSettings>;
      const features = (data.features || {}) as Partial<LiveSiteSettings>;
      const merged: Partial<LiveSiteSettings> = {
        ...branding,
        ...features,
        ...(data.defaultColorTheme ? { defaultColorTheme: data.defaultColorTheme } : {}),
      };
      const next = saveLiveSiteSettings(merged);
      if (data.navbarVariant === "spotlight" || data.navbarVariant === "sidenav") {
        window.localStorage.setItem("template_admin_site_navbar_v1", data.navbarVariant);
        document.documentElement.setAttribute("data-nav-variant", data.navbarVariant);
        window.dispatchEvent(new Event("template-site-navbar-change"));
      }
      if (data.footerVariant === "selemen" || data.footerVariant === "markopolo") {
        window.localStorage.setItem("template_admin_site_footer_v1", data.footerVariant);
        window.dispatchEvent(new Event("template-site-footer-change"));
      }
      _siteSettingsHydrated = true;
      return next;
    } catch {
      return null;
    } finally {
      _siteSettingsHydrating = null;
    }
  })();

  return _siteSettingsHydrating;
}

export async function persistLiveSiteSettings(
  partial: Partial<LiveSiteSettings>
): Promise<{ ok: boolean; error?: string; settings: LiveSiteSettings }> {
  const next = saveLiveSiteSettings(partial);
  if (!isSupabaseConfigured()) {
    return { ok: true, settings: next };
  }
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { ok: false, error: "Sign in required to save site settings", settings: next };
    }
    const brandingKeys: Array<keyof LiveSiteSettings> = [
      "siteName",
      "shortName",
      "tagline",
      "footerNote",
      "contactEmail",
      "dmcaEmail",
      "discordUrl",
      "twitterUrl",
      "logoUrl",
      "heroBannerUrl",
      "footerBgUrl",
      "siteAmbientBgUrl",
      "enableAmbientBg",
      "enableChristmasLogoCap",
      "seoTitle",
      "heroEyebrow",
      "heroHeadline",
      "heroSubheadline",
      "heroFeaturedLimit",
      "hero3dEngine",
      "heroSplineSceneUrl",
      "heroSeasonalSceneThemeId",
      "heroSeasonalStartsAt",
      "heroSeasonalEndsAt",
      "heroCustomDesktopPosterUrl",
      "heroCustomMobilePosterUrl",
      "heroCustomDesktopVideoUrl",
      "heroCustomMobileVideoUrl",
    ];
    const branding: Record<string, unknown> = {};
    const features: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(next)) {
      if (k === "defaultColorTheme") continue;
      if (brandingKeys.includes(k as keyof LiveSiteSettings)) {
        branding[k] = v;
      } else {
        features[k] = v;
      }
    }
    const res = await fetch("/api/site-settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        defaultColorTheme: next.defaultColorTheme,
        branding,
        features,
      }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errBody?.error || "Failed to save site settings", settings: next };
    }
    _siteSettingsHydrated = true;
    return { ok: true, settings: next };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error saving site settings",
      settings: next,
    };
  }
}
