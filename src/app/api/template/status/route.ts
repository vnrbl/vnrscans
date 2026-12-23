import { NextResponse } from "next/server";
import { TEMPLATE_CONFIG } from "@/config/template";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { NO_STORE_HEADERS, verifySupabaseStaffRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const supabaseConfigured = isSupabaseConfigured();

  let isAdmin = false;
  if (req.headers.get("authorization")) {
    const auth = await verifySupabaseStaffRequest(req, ["admin"]);
    isAdmin = auth.ok;
  }

  const basePayload = {
    templateVersion: TEMPLATE_CONFIG.templateMeta.version,
    licenseType: TEMPLATE_CONFIG.templateMeta.licenseType,
    siteName: TEMPLATE_CONFIG.siteName,
    shortName: TEMPLATE_CONFIG.shortName,
    tagline: TEMPLATE_CONFIG.tagline,
    siteUrl: TEMPLATE_CONFIG.siteUrl,
    defaultAccent: TEMPLATE_CONFIG.defaultAccent,
    features: TEMPLATE_CONFIG.features,
    demoCatalog: {
      seriesCount: DEMO_SERIES.length,
      chapterCount: DEMO_SERIES.reduce((sum, s) => sum + s.chapters.length, 0),
      pageCount: DEMO_SERIES.reduce(
        (sum, s) => sum + s.chapters.reduce((cs, ch) => cs + ch.pages.length, 0),
        0
      ),
      activeMode: supabaseConfigured ? "database" : "demo-fallback",
    },
  };

  if (!isAdmin) {
    return NextResponse.json(basePayload, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  }

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const workerUrl = (
    process.env.WORKER_URL ||
    process.env.NEXT_PUBLIC_WORKER_URL ||
    ""
  ).trim();
  const resendKey = (process.env.RESEND_API_KEY || "").trim();

  return NextResponse.json(
    {
      ...basePayload,
      checks: {
        supabaseConfigured,
        serviceRoleConfigured:
          Boolean(serviceRoleKey) && !serviceRoleKey.toLowerCase().includes("your_supabase"),
        workerConfigured:
          Boolean(workerUrl) && !workerUrl.toLowerCase().includes("your-subdomain"),
        resendConfigured:
          Boolean(resendKey) && !resendKey.includes("xxxxxxxx"),
        customDomainConfigured:
          !TEMPLATE_CONFIG.siteUrl.includes("localhost") &&
          !TEMPLATE_CONFIG.siteUrl.includes("example.com"),
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}
