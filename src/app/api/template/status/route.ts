import { NextResponse } from "next/server";
import { TEMPLATE_CONFIG } from "@/config/template";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { DEMO_SERIES } from "@/data/demo-catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const workerUrl = (
    process.env.WORKER_URL ||
    process.env.NEXT_PUBLIC_WORKER_URL ||
    ""
  ).trim();
  const resendKey = (process.env.RESEND_API_KEY || "").trim();

  const supabaseConfigured = isSupabaseConfigured();
  const serviceRoleConfigured =
    Boolean(serviceRoleKey) && !serviceRoleKey.toLowerCase().includes("your_supabase");
  const workerConfigured =
    Boolean(workerUrl) && !workerUrl.toLowerCase().includes("your-subdomain");
  const resendConfigured =
    Boolean(resendKey) && !resendKey.includes("xxxxxxxx");

  return NextResponse.json({
    templateVersion: TEMPLATE_CONFIG.templateMeta.version,
    licenseType: TEMPLATE_CONFIG.templateMeta.licenseType,
    siteName: TEMPLATE_CONFIG.siteName,
    shortName: TEMPLATE_CONFIG.shortName,
    tagline: TEMPLATE_CONFIG.tagline,
    siteUrl: TEMPLATE_CONFIG.siteUrl,
    defaultAccent: TEMPLATE_CONFIG.defaultAccent,
    features: TEMPLATE_CONFIG.features,
    checks: {
      supabaseConfigured,
      serviceRoleConfigured,
      workerConfigured,
      resendConfigured,
      customDomainConfigured:
        !TEMPLATE_CONFIG.siteUrl.includes("localhost") &&
        !TEMPLATE_CONFIG.siteUrl.includes("example.com"),
    },
    demoCatalog: {
      seriesCount: DEMO_SERIES.length,
      chapterCount: DEMO_SERIES.reduce((sum, s) => sum + s.chapters.length, 0),
      pageCount: DEMO_SERIES.reduce(
        (sum, s) => sum + s.chapters.reduce((cs, ch) => cs + ch.pages.length, 0),
        0
      ),
      activeMode: supabaseConfigured ? "database" : "demo-fallback",
    },
  });
}
