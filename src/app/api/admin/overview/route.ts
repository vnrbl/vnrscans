import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  adminJson,
  getAuthoritativeIntegritySnapshot,
  requireAdminApiAuth,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get("refresh") === "1";

  const [
    snapshot,
    pipelineRes,
    recentPublishedRes,
    pendingReportsRes,
    pendingRequestsRes,
    activeSubsRes,
    recentLogsRes,
  ] = await Promise.all([
    getAuthoritativeIntegritySnapshot({ forceRefresh }),
    supabaseAdmin
      .from("chapters")
      .select(
        "id, series_id, slug, chapter_number, title, status, workflow_stage, scheduled_at, credits, updated_at, uploaded_by, series:series_id (id, title, slug, type)"
      )
      .in("status", ["draft", "scheduled"])
      .order("updated_at", { ascending: false })
      .limit(20),
    supabaseAdmin
      .from("chapters")
      .select(
        "id, series_id, slug, chapter_number, title, status, view_count, updated_at, series:series_id (id, title, slug, type)"
      )
      .eq("status", "published")
      .order("updated_at", { ascending: false })
      .limit(8),
    supabaseAdmin
      .from("reports")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "reviewing"]),
    supabaseAdmin
      .from("series_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabaseAdmin
      .from("vip_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabaseAdmin
      .from("admin_activity_logs")
      .select("id, actor_id, action, resource_type, resource_id, details, created_at")
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const actorIds = Array.from(
    new Set(
      (recentLogsRes.data || [])
        .map((l) => l.actor_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const actorMap = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("user_id, display_name, username")
      .in("user_id", actorIds);
    for (const p of profiles || []) {
      actorMap.set(p.user_id, p.display_name || p.username || "Staff");
    }
  }

  return adminJson({
    calculatedAt: snapshot.calculatedAt,
    environment: {
      database: "Supabase Postgres (Authoritative)",
      storageConfigured: Boolean(
        process.env.R2_BUCKET_NAME && process.env.R2_ACCOUNT_ID
      ),
      publicDomain: "https://vnrscans.com",
      adminDomain: "https://admin.vnrscans.com",
    },
    kpis: [
      {
        id: "total_series",
        label: "Hosted Series",
        value: snapshot.totals.totalSeries,
        definition: `${snapshot.totals.visibleSeries} public · ${snapshot.totals.hiddenSeries} hidden/archived · ${snapshot.totals.novelSeries} novels`,
        source: "public.series",
        tone: "neutral",
      },
      {
        id: "verified_chapters",
        label: "Verified Chapters",
        value: snapshot.totals.verifiedReadyChapters,
        definition: "Published chapters with unique, non-sample page manifests",
        source: "public.chapters",
        tone: snapshot.totals.verifiedReadyChapters > 0 ? "success" : "warning",
      },
      {
        id: "sample_chapters",
        label: "Sample Previews",
        value: snapshot.totals.samplePreviewChapters,
        definition: `${snapshot.totals.publishedChaptersTotal} total published · excluded from Qi & rankings`,
        source: "public.chapters",
        tone: snapshot.totals.samplePreviewChapters > 0 ? "warning" : "neutral",
      },
      {
        id: "pipeline_queue",
        label: "In Release Pipeline",
        value:
          snapshot.totals.draftPipelineChapters + snapshot.totals.scheduledChapters,
        definition: `${snapshot.totals.draftPipelineChapters} workflow drafts · ${snapshot.totals.scheduledChapters} scheduled`,
        source: "public.chapters",
        tone: "info",
      },
      {
        id: "moderation_queue",
        label: "Open Moderation Items",
        value: (pendingReportsRes.count ?? 0) + (pendingRequestsRes.count ?? 0),
        definition: `${pendingReportsRes.count ?? 0} pending reports · ${pendingRequestsRes.count ?? 0} series requests`,
        source: "public.reports",
        tone: (pendingReportsRes.count ?? 0) > 0 ? "danger" : "success",
      },
      {
        id: "active_vip",
        label: "Active VIP Memberships",
        value: activeSubsRes.count ?? 0,
        definition: "Verified active rows in vip_subscriptions",
        source: "public.vip_subscriptions",
        tone: "neutral",
      },
    ],
    integritySummary: {
      ...snapshot.totals,
      duplicatePageChapters: snapshot.integrityReport.totals.crossSeriesCollisions,
      suspiciousSharedAssetCount: snapshot.integrityReport.collisions.length,
    },
    pipelineQueue: (pipelineRes.data || []).map((row: any) => ({
      id: row.id,
      seriesId: row.series_id,
      seriesTitle: row.series?.title || "Unknown Series",
      seriesSlug: row.series?.slug || "",
      seriesType: row.series?.type || "manhwa",
      chapterNumber: Number(row.chapter_number),
      slug: row.slug,
      title: row.title || "",
      status: row.status,
      workflowStage:
        row.workflow_stage || (row.status === "scheduled" ? "scheduled" : "qc"),
      scheduledAt: row.scheduled_at,
      credits: row.credits || {},
      updatedAt: row.updated_at,
    })),
    recentPublished: (recentPublishedRes.data || []).map((row: any) => ({
      id: row.id,
      seriesId: row.series_id,
      seriesTitle: row.series?.title || "Unknown Series",
      seriesSlug: row.series?.slug || "",
      chapterNumber: Number(row.chapter_number),
      slug: row.slug,
      title: row.title || "",
      viewCount: row.view_count ?? 0,
      updatedAt: row.updated_at,
    })),
    recentAuditLogs: (recentLogsRes.data || []).map((log) => ({
      id: log.id,
      actorId: log.actor_id,
      actorName: (log.actor_id && actorMap.get(log.actor_id)) || "System / Staff",
      action: log.action,
      resourceType: log.resource_type,
      resourceId: log.resource_id,
      details: log.details,
      createdAt: log.created_at,
    })),
  });
}
