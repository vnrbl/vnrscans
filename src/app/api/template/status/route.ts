import { NextResponse } from "next/server";
import { TEMPLATE_CONFIG } from "@/config/template";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { NO_STORE_HEADERS, verifySupabaseStaffRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

async function probePublicCatalogHealth() {
  if (!isSupabaseConfigured()) {
    return {
      databaseReachable: false,
      publishedSeries: 0,
      publishedNovels: 0,
      publishedChapters: 0,
      verifiedReadyChapters: 0,
      samplePlaceholderChapters: 0,
      manifestReadiness: "demo-fallback" as const,
    };
  }

  const client = supabaseAdmin || supabase;
  try {
    const [seriesRes, novelsRes, chaptersRes] = await Promise.all([
      client
        .from("series")
        .select("id", { count: "exact", head: true })
        .eq("is_hidden", false),
      client
        .from("series")
        .select("id", { count: "exact", head: true })
        .eq("is_hidden", false)
        .eq("type", "novel"),
      client
        .from("chapters")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),
    ]);

    if (seriesRes.error || chaptersRes.error) {
      return {
        databaseReachable: false,
        publishedSeries: 0,
        publishedNovels: 0,
        publishedChapters: 0,
        verifiedReadyChapters: 0,
        samplePlaceholderChapters: 0,
        manifestReadiness: "degraded" as const,
      };
    }

    // Paginate in 1,000-row windows (PostgREST max_rows=1000) to count distinct sample chapters accurately
    const sampleChapterSet = new Set<string>();
    const BATCH = 1000;
    for (let offset = 0; offset < 20000; offset += BATCH) {
      const { data: pageRows, error: pageErr } = await client
        .from("chapter_pages")
        .select("chapter_id")
        .ilike("image_url", "%/chapters/shared/%")
        .order("id", { ascending: true })
        .range(offset, offset + BATCH - 1);
      if (pageErr || !pageRows || pageRows.length === 0) break;
      for (const r of pageRows as Array<{ chapter_id?: string }>) {
        if (r.chapter_id) sampleChapterSet.add(r.chapter_id);
      }
      if (pageRows.length < BATCH) break;
    }

    const publishedSeries = seriesRes.count ?? 0;
    const publishedNovels = novelsRes.count ?? 0;
    const publishedChapters = chaptersRes.count ?? 0;
    const samplePlaceholderChapters = Math.min(publishedChapters, sampleChapterSet.size);
    const verifiedReadyChapters = Math.max(0, publishedChapters - samplePlaceholderChapters);
    const manifestReadiness =
      publishedChapters === 0
        ? ("empty" as const)
        : samplePlaceholderChapters === 0
          ? ("ready" as const)
          : verifiedReadyChapters > 0
            ? ("partial-sample" as const)
            : ("sample-preview" as const);

    return {
      databaseReachable: true,
      publishedSeries,
      publishedNovels,
      publishedChapters,
      verifiedReadyChapters,
      samplePlaceholderChapters,
      manifestReadiness,
    };
  } catch {
    return {
      databaseReachable: false,
      publishedSeries: 0,
      publishedNovels: 0,
      publishedChapters: 0,
      verifiedReadyChapters: 0,
      samplePlaceholderChapters: 0,
      manifestReadiness: "degraded" as const,
    };
  }
}

export async function GET(req: Request) {
  const supabaseConfigured = isSupabaseConfigured();

  let isAdmin = false;
  if (req.headers.get("authorization")) {
    const auth = await verifySupabaseStaffRequest(req, ["admin"]);
    isAdmin = auth.ok;
  }

  const catalogHealth = await probePublicCatalogHealth();

  const basePayload = {
    checkedAt: new Date().toISOString(),
    templateVersion: TEMPLATE_CONFIG.templateMeta.version,
    licenseType: TEMPLATE_CONFIG.templateMeta.licenseType,
    siteName: TEMPLATE_CONFIG.siteName,
    shortName: TEMPLATE_CONFIG.shortName,
    tagline: TEMPLATE_CONFIG.tagline,
    siteUrl: TEMPLATE_CONFIG.siteUrl,
    defaultAccent: TEMPLATE_CONFIG.defaultAccent,
    features: TEMPLATE_CONFIG.features,
    catalogHealth,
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
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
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
