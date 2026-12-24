import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  adminJson,
  getAuthoritativeIntegritySnapshot,
  invalidateAdminIntegrityCache,
  reconcileSeriesChapterCount,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const startDbProbe = Date.now();
  const [
    snapshot,
    recycleRes,
    logsRes,
    importJobsRes,
    importSourcesRes,
  ] = await Promise.all([
    getAuthoritativeIntegritySnapshot(),
    supabaseAdmin
      .from("recycle_bin")
      .select("*")
      .order("deleted_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("admin_activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60),
    supabaseAdmin
      .from("site_import_jobs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(15),
    supabaseAdmin
      .from("series_import_sources")
      .select("*, series:series_id (title, slug)")
      .order("updated_at", { ascending: false })
      .limit(20),
  ]);
  const dbLatencyMs = Date.now() - startDbProbe;

  const actorIds = Array.from(
    new Set(
      (logsRes.data || [])
        .map((l) => l.actor_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const actorMap = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profs } = await supabaseAdmin
      .from("profiles")
      .select("user_id, display_name, username")
      .in("user_id", actorIds);
    for (const p of profs || []) {
      actorMap.set(p.user_id, p.display_name || p.username || "Staff");
    }
  }

  return adminJson({
    health: {
      checkedAt: new Date().toISOString(),
      databaseStatus: "healthy",
      databaseLatencyMs: dbLatencyMs,
      r2Configured: Boolean(
        process.env.R2_BUCKET_NAME &&
          process.env.R2_ACCOUNT_ID &&
          process.env.R2_ACCESS_KEY_ID
      ),
      r2Bucket: process.env.R2_BUCKET_NAME || "vnrscans-media",
      r2PublicBaseUrl: process.env.R2_PUBLIC_BASE_URL || null,
      adminSubdomainRedirectEnabled:
        process.env.ADMIN_SUBDOMAIN_REDIRECT === "true",
    },
    discrepancySummary: {
      seriesWithCounterDrift: snapshot.totals.seriesWithCounterDrift,
      driftedSeries: snapshot.discrepancies.filter((d) => d.hasCountDiscrepancy),
      totals: snapshot.totals,
    },
    recycleBin: recycleRes.data || [],
    auditLogs: (logsRes.data || []).map((log) => ({
      ...log,
      actorName: (log.actor_id && actorMap.get(log.actor_id)) || "System / Staff",
    })),
    importJobs: importJobsRes.data || [],
    importSources: importSourcesRes.data || [],
  });
}

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  const action = String(body?.action || "");

  // 1. Dry-run or Execute DB Counter Reconciliation
  if (action === "reconcile_counters") {
    const dryRun = body?.dryRun !== false;
    const snapshot = await getAuthoritativeIntegritySnapshot({ forceRefresh: true });
    const drifted = snapshot.discrepancies.filter((d) => d.hasCountDiscrepancy);

    if (dryRun) {
      return adminJson({
        dryRun: true,
        driftCount: drifted.length,
        driftedSeries: drifted,
      });
    }

    const repaired: Array<{ seriesId: string; title: string; before: number; after: number }> = [];
    for (const d of drifted) {
      const nextCount = await reconcileSeriesChapterCount(d.seriesId);
      repaired.push({
        seriesId: d.seriesId,
        title: d.title,
        before: d.storedChapterCount,
        after: nextCount,
      });
    }

    invalidateAdminIntegrityCache();
    revalidatePublicReaderCache();

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "operations.reconcile_counters",
      resourceType: "series",
      next: { repairedCount: repaired.length, repaired },
    });

    return adminJson({
      dryRun: false,
      repairedCount: repaired.length,
      repaired,
    });
  }

  // 2. Purge / Revalidate Public ISR & Integrity Caches
  if (action === "revalidate_cache") {
    const seriesSlug = body?.seriesSlug ? String(body.seriesSlug).trim() : null;
    invalidateAdminIntegrityCache();
    revalidatePublicReaderCache({ seriesSlug });

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "operations.cache_revalidated",
      resourceType: "cache",
      next: { seriesSlug: seriesSlug || "all_public_routes" },
    });

    return adminJson({
      ok: true,
      revalidatedAt: new Date().toISOString(),
      target: seriesSlug ? `/title/${seriesSlug}` : "All public routes",
    });
  }

  // 3. Restore item from Recycle Bin
  if (action === "restore_recycle_item") {
    const recycleId = String(body?.recycleId || "").trim();
    if (!recycleId) return adminJson({ error: "Missing recycleId." }, 400);

    const { data: entry, error } = await supabaseAdmin
      .from("recycle_bin")
      .select("*")
      .eq("id", recycleId)
      .maybeSingle();

    if (error || !entry) {
      return adminJson({ error: "Recycle Bin item not found." }, 404);
    }

    const meta = (entry.metadata || {}) as Record<string, any>;

    if (entry.item_type === "series") {
      const { error: unhideErr } = await supabaseAdmin
        .from("series")
        .update({ is_hidden: false, updated_at: new Date().toISOString() })
        .eq("id", entry.item_id);
      if (unhideErr) return adminJson({ error: unhideErr.message }, 500);
      await supabaseAdmin.from("recycle_bin").delete().eq("id", recycleId);
      invalidateAdminIntegrityCache();
      revalidatePublicReaderCache({ seriesSlug: meta?.series?.slug });
    } else if (entry.item_type === "chapter" && meta?.chapter) {
      const ch = meta.chapter;
      const pages = Array.isArray(meta.pages) ? meta.pages : [];
      const { error: chInsErr } = await supabaseAdmin.from("chapters").upsert({
        id: ch.id,
        series_id: ch.series_id,
        chapter_number: ch.chapter_number,
        slug: ch.slug,
        title: ch.title,
        chapter_type: ch.chapter_type,
        status: ch.status,
        workflow_stage: ch.workflow_stage,
        novel_content: ch.novel_content,
        credits: ch.credits,
        scanlation_group: ch.scanlation_group,
      });
      if (chInsErr) return adminJson({ error: chInsErr.message }, 500);
      if (pages.length > 0) {
        await supabaseAdmin.from("chapter_pages").delete().eq("chapter_id", ch.id);
        await supabaseAdmin.from("chapter_pages").insert(
          pages.map((p: any, idx: number) => ({
            chapter_id: ch.id,
            page_number: idx + 1,
            image_url: p.image_url,
            storage_key: p.storage_key ?? null,
            width: p.width ?? null,
            height: p.height ?? null,
          }))
        );
      }
      await reconcileSeriesChapterCount(ch.series_id);
      await supabaseAdmin.from("recycle_bin").delete().eq("id", recycleId);
      revalidatePublicReaderCache();
    } else if (entry.item_type === "comment" && meta?.comment) {
      const c = meta.comment;
      await supabaseAdmin.from("comments").upsert(c);
      await supabaseAdmin.from("recycle_bin").delete().eq("id", recycleId);
    } else {
      return adminJson(
        {
          error: `Revision snapshots (${entry.item_type}) are restored directly inside the Chapter Manifest drawer.`,
        },
        400
      );
    }

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "operations.recycle_item_restored",
      resourceType: entry.item_type,
      resourceId: entry.item_id,
      next: { title: entry.title },
    });

    return adminJson({ restored: true, itemType: entry.item_type, title: entry.title });
  }

  return adminJson({ error: `Unsupported operations action: ${action}` }, 400);
}
