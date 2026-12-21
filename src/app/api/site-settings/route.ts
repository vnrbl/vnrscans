import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { TEMPLATE_CONFIG, type SiteColorThemeKey, type SiteFooterVariant, type SiteNavbarVariant } from "@/config/template";

export const dynamic = "force-dynamic";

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
    console.error("[api/site-settings] GET error:", err);
    return NextResponse.json({ error: "Failed to load site settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const { url, anonKey, serviceKey } = getServerSupabase();
  if (!isConfigured(url, anonKey)) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  }

  const adminClient = serviceKey
    ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });

  const { data: roles, error: roleErr } = await adminClient
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id);

  if (roleErr || !(roles ?? []).some((r: { role?: string }) => r.role === "admin")) {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { data: existing } = await adminClient
    .from("site_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();

  const payload = {
    id: "global",
    default_color_theme:
      typeof body.defaultColorTheme === "string"
        ? body.defaultColorTheme
        : existing?.default_color_theme || TEMPLATE_CONFIG.defaultColorTheme,
    custom_accent_hex:
      typeof body.customAccentHex === "string"
        ? body.customAccentHex
        : existing?.custom_accent_hex || "",
    custom_secondary_hex:
      typeof body.customSecondaryHex === "string"
        ? body.customSecondaryHex
        : existing?.custom_secondary_hex || "",
    custom_highlight_hex:
      typeof body.customHighlightHex === "string"
        ? body.customHighlightHex
        : existing?.custom_highlight_hex || "",
    navbar_variant:
      body.navbarVariant === "spotlight" || body.navbarVariant === "sidenav"
        ? body.navbarVariant
        : existing?.navbar_variant || TEMPLATE_CONFIG.defaultNavbar,
    footer_variant:
      body.footerVariant === "selemen" || body.footerVariant === "markopolo"
        ? body.footerVariant
        : existing?.footer_variant || TEMPLATE_CONFIG.defaultFooter,
    branding: {
      ...((existing?.branding as Record<string, unknown>) || {}),
      ...((body.branding as Record<string, unknown>) || {}),
    },
    features: {
      ...((existing?.features as Record<string, unknown>) || {}),
      ...((body.features as Record<string, unknown>) || {}),
    },
    updated_by: userData.user.id,
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error: saveErr } = await adminClient
    .from("site_settings")
    .upsert(payload, { onConflict: "id" })
    .select()
    .single();

  if (saveErr) {
    console.error("[api/site-settings] PUT error:", saveErr);
    return NextResponse.json({ error: saveErr.message }, { status: 500 });
  }

  return NextResponse.json({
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
  });
}
