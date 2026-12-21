import {
  TEMPLATE_CONFIG,
  type SiteFooterVariant,
  type SiteNavbarVariant,
} from "@/config/template";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

export const SITE_NAVBAR_STORAGE_KEY = "template_admin_site_navbar_v1";
export const SITE_NAVBAR_EVENT = "template-site-navbar-change";

export const SITE_FOOTER_STORAGE_KEY = "template_admin_site_footer_v1";
export const SITE_FOOTER_EVENT = "template-site-footer-change";

export const NAVBAR_VARIANT_OPTIONS: Array<{
  id: SiteNavbarVariant;
  label: string;
  source: string;
  description: string;
}> = [
  {
    id: "spotlight",
    label: "Spotlight Top Navbar",
    source: "Locked Top Bar",
    description:
      "Your original centered Spotlight top bar with glowing underline, search trigger, Random, Library, notifications, and avatar.",
  },
  {
    id: "sidenav",
    label: "Untitled UI Simple Sidenav",
    source: "dribbble.com/shots/24366431",
    description:
      "Collapsible dark sidenav (slim icon rail + expanded panel) with top profile header, expandable groups, count badges, and pop-out quick actions.",
  },
];

export const FOOTER_VARIANT_OPTIONS: Array<{
  id: SiteFooterVariant;
  label: string;
  source: string;
  description: string;
}> = [
  {
    id: "selemen",
    label: "Selemen Architectural",
    source: "selemen.liqium.com",
    description:
      "4-band dark chrome, monochrome banner nav, 50/50 community strip, vertical hairline, and giant bottom animated wordmark.",
  },
  {
    id: "markopolo",
    label: "Markopolo Horizon",
    source: "unsection.com / markopolo.ai",
    description:
      "Deep #010101 canvas, oversized top sparkle wordmark fading behind a misty horizon backdrop, and 4-column left-aligned link grid.",
  },
];

export function getActiveNavbarVariant(): SiteNavbarVariant {
  if (typeof window === "undefined") return TEMPLATE_CONFIG.defaultNavbar;
  try {
    const raw = window.localStorage.getItem(SITE_NAVBAR_STORAGE_KEY);
    if (raw === "spotlight" || raw === "sidenav") {
      return raw;
    }
  } catch {}
  return TEMPLATE_CONFIG.defaultNavbar;
}

export function setAdminNavbarVariant(variant: SiteNavbarVariant): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SITE_NAVBAR_STORAGE_KEY, variant);
    document.documentElement.setAttribute("data-nav-variant", variant);
    window.dispatchEvent(new Event(SITE_NAVBAR_EVENT));
  } catch {}
}

export function getActiveFooterVariant(): SiteFooterVariant {
  if (typeof window === "undefined") return TEMPLATE_CONFIG.defaultFooter;
  try {
    const raw = window.localStorage.getItem(SITE_FOOTER_STORAGE_KEY);
    if (raw === "selemen" || raw === "markopolo") {
      return raw;
    }
  } catch {}
  return TEMPLATE_CONFIG.defaultFooter;
}

export function setAdminFooterVariant(variant: SiteFooterVariant): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SITE_FOOTER_STORAGE_KEY, variant);
    window.dispatchEvent(new Event(SITE_FOOTER_EVENT));
  } catch {}
}

export async function persistAdminNavbarVariant(
  variant: SiteNavbarVariant
): Promise<{ ok: boolean; error?: string }> {
  setAdminNavbarVariant(variant);
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) return { ok: false, error: "Sign in required" };
    const res = await fetch("/api/site-settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ navbarVariant: variant }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body?.error || "Failed to save navbar variant" };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export async function persistAdminFooterVariant(
  variant: SiteFooterVariant
): Promise<{ ok: boolean; error?: string }> {
  setAdminFooterVariant(variant);
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) return { ok: false, error: "Sign in required" };
    const res = await fetch("/api/site-settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ footerVariant: variant }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body?.error || "Failed to save footer variant" };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}
