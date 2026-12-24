import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  TEMPLATE_CONFIG,
  type SiteColorThemeKey,
  type SiteFooterVariant,
  type SiteNavbarVariant,
} from "@/config/template";
import { NO_STORE_HEADERS, isSafeObjectKey, verifySupabaseStaffRequest } from "@/lib/security";
import { isSafeUrl } from "@/lib/safe-url";
import {
  hasOptimisticLockConflict,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

const ALLOWED_THEMES = new Set([
  "atsu-default",
  "christmas-noir",
  "christmas-ivory",
  "obsidian-violet",
  "pure-oled",
  "midnight-cyan",
  "crimson-noir",
  "murim-jade",
  "solar-amber",
  "monochrome-studio",
  "clean-paper",
  "obsidian",
  "midnight-oled",
  "paper-light",
  "manga-sepia",
  "nord-frost",
  "catppuccin-mocha",
  "catppuccin-latte",
  "dracula",
  "tokyo-night",
  "gruvbox",
  "red-knit",
  "pine-knit",
  "navy-knit",
  "nordic-knit",
  "cream-knit",
]);

const HexColorSchema = z
  .string()
  .trim()
  .refine((v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), "Must be empty or #RRGGBB");

const SafeBrandingValue = z.union([
  z.boolean(),
  z.number().finite(),
  z.string().max(500),
  z.null(),
]);

const SiteSettingsUpdateSchema = z.object({
  defaultColorTheme: z
    .string()
    .trim()
    .refine((v) => ALLOWED_THEMES.has(v), "Unsupported color theme")
    .optional(),
  customAccentHex: HexColorSchema.optional(),
  customSecondaryHex: HexColorSchema.optional(),
  customHighlightHex: HexColorSchema.optional(),
  navbarVariant: z.enum(["spotlight", "sidenav"]).optional(),
  footerVariant: z.enum(["selemen", "markopolo"]).optional(),
  branding: z.record(z.string().max(64), SafeBrandingValue).optional(),
  features: z.record(z.string().max(64), SafeBrandingValue).optional(),
  expectedUpdatedAt: z.string().max(80).nullish(),
});

const URL_BRANDING_KEYS = new Set([
  "logoUrl",
  "heroBannerUrl",
  "footerBgUrl",
  "siteAmbientBgUrl",
  "heroCustomDesktopPosterUrl",
  "heroCustomMobilePosterUrl",
  "heroCustomDesktopVideoUrl",
  "heroCustomMobileVideoUrl",
  "heroSplineSceneUrl",
  "discordUrl",
  "twitterUrl",
  "instagramUrl",
  "redditUrl",
  "supportUrl",
]);

function sanitizeRecord(
  base: Record<string, unknown>,
  patch: Record<string, unknown> | undefined,
  validateUrls: boolean
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  if (!patch) return out;
  const entries = Object.entries(patch).slice(0, 64);
  for (const [k, v] of entries) {
    if (!isSafeObjectKey(k)) continue;
    if (validateUrls && URL_BRANDING_KEYS.has(k) && typeof v === "string" && v.trim() !== "") {
      if (!isSafeUrl(v)) continue;
    }
    out[k] = v;
  }
  return out;
}

function getServerSupabase() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { url, anonKey, serviceKey };
}

function isConfigured(url: string, key: string) {
  return (
    Boolean(url && key) &&
    !url.includes("placeholder.supabase.co") &&
    !url.includes("your_project_ref") &&
    !key.includes("placeholder")
  );
}

export async function GET() {
  const { url, anonKey } = getServerSupabase();
  if (!isConfigured(url, anonKey)) {
    return NextResponse.json(
      {
        configured: false,
        defaultColorTheme: TEMPLATE_CONFIG.defaultColorTheme,
        customAccentHex: "",
        customSecondaryHex: "",
        customHighlightHex: "",
        navbarVariant: TEMPLATE_CONFIG.defaultNavbar,
        footerVariant: TEMPLATE_CONFIG.defaultFooter,
        branding: {},
        features: {},
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300",
        },
      }
    );
  }

  try {
    const client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client
      .from("site_settings")
      .select(
        "default_color_theme, custom_accent_hex, custom_secondary_hex, custom_highlight_hex, navbar_variant, footer_variant, branding, features, updated_at"
      )
      .eq("id", "global")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        {
          configured: true,
          defaultColorTheme: TEMPLATE_CONFIG.defaultColorTheme,
          customAccentHex: "",
          customSecondaryHex: "",
          customHighlightHex: "",
          navbarVariant: TEMPLATE_CONFIG.defaultNavbar,
          footerVariant: TEMPLATE_CONFIG.defaultFooter,
          branding: {},
          features: {},
        },
        {
          headers: {
            "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300",
          },
        }
      );
    }

    return NextResponse.json(
      {
        configured: true,
        defaultColorTheme: (data.default_color_theme || TEMPLATE_CONFIG.defaultColorTheme) as SiteColorThemeKey,
        customAccentHex: data.custom_accent_hex || "",
        customSecondaryHex: data.custom_secondary_hex || "",
        customHighlightHex: data.custom_highlight_hex || "",
        navbarVariant: (data.navbar_variant === "spotlight" ? "spotlight" : "sidenav") as SiteNavbarVariant,
        footerVariant: (data.footer_variant === "markopolo" ? "markopolo" : "selemen") as SiteFooterVariant,
        branding: (data.branding as Record<string, unknown>) || {},
        features: (data.features as Record<string, unknown>) || {},
        updatedAt: data.updated_at,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    console.error("[api/site-settings] GET error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Failed to load site settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const { url, anonKey, serviceKey } = getServerSupabase();
  if (!isConfigured(url, anonKey)) {
    return NextResponse.json(
      { error: "Supabase not configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const auth = await verifySupabaseStaffRequest(request, ["admin"]);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = SiteSettingsUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid site settings payload" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const body = parsed.data;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  const adminClient = serviceKey
    ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });

  const { data: existing } = await adminClient
    .from("site_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();

  if (
    existing?.updated_at &&
    hasOptimisticLockConflict(existing.updated_at, body.expectedUpdatedAt)
  ) {
    return NextResponse.json(
      {
        error:
          "Conflict detected: site settings were updated in another session. Reload to merge.",
        currentUpdatedAt: existing.updated_at,
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const payload = {
    id: "global",
    default_color_theme:
      body.defaultColorTheme ??
      existing?.default_color_theme ??
      TEMPLATE_CONFIG.defaultColorTheme,
    custom_accent_hex: body.customAccentHex ?? existing?.custom_accent_hex ?? "",
    custom_secondary_hex: body.customSecondaryHex ?? existing?.custom_secondary_hex ?? "",
    custom_highlight_hex: body.customHighlightHex ?? existing?.custom_highlight_hex ?? "",
    navbar_variant:
      body.navbarVariant ?? existing?.navbar_variant ?? TEMPLATE_CONFIG.defaultNavbar,
    footer_variant:
      body.footerVariant ?? existing?.footer_variant ?? TEMPLATE_CONFIG.defaultFooter,
    branding: sanitizeRecord(
      (existing?.branding as Record<string, unknown>) || {},
      body.branding,
      true
    ),
    features: sanitizeRecord(
      (existing?.features as Record<string, unknown>) || {},
      body.features,
      false
    ),
    updated_by: auth.userId,
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error: saveErr } = await adminClient
    .from("site_settings")
    .upsert(payload, { onConflict: "id" })
    .select()
    .single();

  if (saveErr) {
    console.error("[api/site-settings] PUT error:", saveErr.message);
    return NextResponse.json(
      { error: "Failed to save site settings" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  await writeAdminAuditLog({
    req: request,
    auth,
    action: "presentation.site_settings_updated",
    resourceType: "site_settings",
    resourceId: "global",
    previous: existing
      ? {
          default_color_theme: existing.default_color_theme,
          navbar_variant: existing.navbar_variant,
          footer_variant: existing.footer_variant,
        }
      : null,
    next: {
      default_color_theme: saved.default_color_theme,
      navbar_variant: saved.navbar_variant,
      footer_variant: saved.footer_variant,
    },
  });

  revalidatePublicReaderCache();

  return NextResponse.json(
    {
      ok: true,
      defaultColorTheme: saved.default_color_theme,
      customAccentHex: saved.custom_accent_hex,
      customSecondaryHex: saved.custom_secondary_hex,
      customHighlightHex: saved.custom_highlight_hex,
      navbarVariant: saved.navbar_variant,
      footerVariant: saved.footer_variant,
      branding: saved.branding,
      features: saved.features,
      updatedAt: saved.updated_at,
    },
    { headers: NO_STORE_HEADERS }
  );
}
