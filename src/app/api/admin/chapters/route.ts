import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  isExplicitCreditPage,
  isSharedSampleImageUrl,
} from "@/lib/chapter-integrity";
import { validateChapterPageImageUrl } from "@/lib/media";
import {
  adminJson,
  archiveToRecycleBin,
  invalidateAdminIntegrityCache,
  reconcileSeriesChapterCount,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const seriesId = (url.searchParams.get("seriesId") || "").trim();
  const status = (url.searchParams.get("status") || "all").toLowerCase();
  const stage = (url.searchParams.get("stage") || "all").toLowerCase();
  const format = (url.searchParams.get("format") || "all").toLowerCase();
  const manifestFilter = (url.searchParams.get("manifest") || "all").toLowerCase();
  const sort = (url.searchParams.get("sort") || "updated_desc").toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const includeStaff = url.searchParams.get("includeStaff") === "1";
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") || "25") || 25)
  );

  let chQuery = (supabaseAdmin.from("chapters") as any).select(
    "id, series_id, slug, chapter_number, volume_number, chapter_type, title, status, workflow_stage, scheduled_at, scanlation_group, credits, view_count, is_sample, manifest_status, created_at, updated_at, series:series_id (id, title, slug, type, cover_url)"
  );

  if (seriesId) chQuery = chQuery.eq("series_id", seriesId);
  if (status !== "all") chQuery = chQuery.eq("status", status);
  if (stage !== "all") chQuery = chQuery.eq("workflow_stage", stage);

  chQuery = chQuery
    .order("updated_at", { ascending: false })
    .order("chapter_number", { ascending: false });

  let { data: rows, error } = await chQuery;
  if (error) {
    // Fallback if is_sample / manifest_status columns are absent
    let fbQuery = supabaseAdmin
      .from("chapters")
      .select(
        "id, series_id, slug, chapter_number, chapter_type, title, status, workflow_stage, scheduled_at, scanlation_group, credits, view_count, created_at, updated_at, series:series_id (id, title, slug, type, cover_url)"
      );
    if (seriesId) fbQuery = fbQuery.eq("series_id", seriesId);
    if (status !== "all") {
      fbQuery = fbQuery.eq(
        "status",
        status as Database["public"]["Enums"]["chapter_status"]
      );
    }
    if (stage !== "all") fbQuery = fbQuery.eq("workflow_stage", stage);
    const fb = await fbQuery.order("updated_at", { ascending: false });
    if (fb.error) return adminJson({ error: fb.error.message }, 500);
    rows = (fb.data || []).map((r) => ({
      ...r,
      is_sample: null,
      manifest_status: null,
    }));
  }

  let items = (rows || []).map((r: any) => {
    const rawStatus =
      r.manifest_status === "sample" ||
      r.manifest_status === "incomplete" ||
      r.manifest_status === "ready"
        ? r.manifest_status
        : null;
    const isSample = Boolean(r.is_sample || rawStatus === "sample");
    const manifestStatus: "ready" | "sample" | "incomplete" = isSample
      ? "sample"
      : rawStatus || "ready";
    return {
      id: r.id,
      seriesId: r.series_id,
      seriesTitle: r.series?.title || "Unknown Series",
      seriesSlug: r.series?.slug || "",
      seriesType: r.series?.type || "manhwa",
      seriesCoverUrl: r.series?.cover_url || "",
      slug: r.slug,
      chapterNumber: Number(r.chapter_number),
      volumeNumber:
        r.volume_number !== null && r.volume_number !== undefined
          ? Number(r.volume_number)
          : null,
      chapterType: r.chapter_type === "novel" ? "novel" : "comic",
      title: r.title || "",
      status: r.status,
      workflowStage:
        r.workflow_stage ||
        (r.status === "published"
          ? "published"
          : r.status === "scheduled"
            ? "scheduled"
            : "qc"),
      scheduledAt: r.scheduled_at,
      scanlationGroup: r.scanlation_group || "",
      credits: r.credits || {},
      viewCount: Number(r.view_count || 0),
      isSample,
      manifestStatus,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  if (format === "novel") {
    items = items.filter(
      (i: any) => i.seriesType === "novel" || i.chapterType === "novel"
    );
  } else if (format === "comic") {
    items = items.filter(
      (i: any) => i.seriesType !== "novel" && i.chapterType !== "novel"
    );
  }

  if (manifestFilter === "verified" || manifestFilter === "ready") {
    items = items.filter((i: any) => !i.isSample && i.manifestStatus === "ready");
  } else if (manifestFilter === "sample") {
    items = items.filter((i: any) => i.isSample);
  } else if (manifestFilter === "incomplete") {
    items = items.filter((i: any) => i.manifestStatus === "incomplete");
  }

  if (q) {
    items = items.filter(
      (i: any) =>
        i.seriesTitle.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.slug.toLowerCase().includes(q) ||
        String(i.chapterNumber).includes(q)
    );
  }

  if (sort === "chapter_desc") {
    items.sort(
      (a: any, b: any) =>
        b.chapterNumber - a.chapterNumber ||
        a.seriesTitle.localeCompare(b.seriesTitle)
    );
  } else if (sort === "chapter_asc") {
    items.sort(
      (a: any, b: any) =>
        a.chapterNumber - b.chapterNumber ||
        a.seriesTitle.localeCompare(b.seriesTitle)
    );
  } else if (sort === "views_desc") {
    items.sort(
      (a: any, b: any) =>
        b.viewCount - a.viewCount || b.chapterNumber - a.chapterNumber
    );
  } else if (sort === "series_asc") {
    items.sort(
      (a: any, b: any) =>
        a.seriesTitle.localeCompare(b.seriesTitle) ||
        b.chapterNumber - a.chapterNumber
    );
  }

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  // Count pages & capture first page preview URL for the paginated slice so queries stay fast
  const sliceIds = paged.map((c: any) => c.id);
  const pageCountMap = new Map<string, number>();
  const firstPageUrlMap = new Map<string, string>();
  if (sliceIds.length > 0) {
    const { data: pRows } = await supabaseAdmin
      .from("chapter_pages")
      .select("chapter_id, page_number, image_url")
      .in("chapter_id", sliceIds)
      .order("page_number", { ascending: true });
    for (const p of pRows || []) {
      pageCountMap.set(p.chapter_id, (pageCountMap.get(p.chapter_id) || 0) + 1);
      if (p.image_url && !firstPageUrlMap.has(p.chapter_id)) {
        firstPageUrlMap.set(p.chapter_id, p.image_url);
      }
    }
  }

  let staffRoster: Array<{
    userId: string;
    displayName: string;
    username: string;
    roles: string[];
  }> = [];
  if (includeStaff) {
    const { data: roleRows } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role")
      .in("role", ["admin", "moderator", "uploader"]);
    const roleMap = new Map<string, string[]>();
    for (const r of roleRows || []) {
      const arr = roleMap.get(r.user_id) || [];
      arr.push(r.role);
      roleMap.set(r.user_id, arr);
    }
    const staffIds = Array.from(roleMap.keys());
    if (staffIds.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("user_id, display_name, username")
        .in("user_id", staffIds);
      staffRoster = (profs || []).map((p) => ({
        userId: p.user_id,
        displayName: p.display_name || p.username || "Staff",
        username: p.username || p.display_name || "staff",
        roles: roleMap.get(p.user_id) || [],
      }));
    }
  }

  return adminJson({
    pagination: {
      page: safePage,
      pageSize,
      totalItems,
      totalPages,
    },
    items: paged.map((c: any) => ({
      ...c,
      pageCount: pageCountMap.get(c.id) || 0,
      firstPageUrl: firstPageUrlMap.get(c.id) || "",
    })),
    ...(includeStaff ? { staffRoster } : {}),
  });
}

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  // Bulk stage / status transition action
  if (body?.action === "bulk_stage" && Array.isArray(body?.chapterIds)) {
    const chapterIds: string[] = body.chapterIds.filter(
      (id: unknown): id is string => typeof id === "string" && id.length > 0
    );
    if (chapterIds.length === 0) {
      return adminJson({ error: "No chapters selected." }, 400);
    }
    const nextStage = String(body.workflowStage || "qc");
    const nextStatus: Database["public"]["Enums"]["chapter_status"] =
      nextStage === "published"
        ? "published"
        : nextStage === "scheduled"
          ? "scheduled"
          : "draft";

    const { data: affectedRows } = await supabaseAdmin
      .from("chapters")
      .select("id, series_id")
      .in("id", chapterIds);

    const { error: bulkErr } = await supabaseAdmin
      .from("chapters")
      .update({
        status: nextStatus,
        workflow_stage: nextStage,
        updated_at: new Date().toISOString(),
      })
      .in("id", chapterIds);

    if (bulkErr) return adminJson({ error: bulkErr.message }, 500);

    const affectedSeriesIds = Array.from(
      new Set((affectedRows || []).map((r) => r.series_id))
    );
    for (const sid of affectedSeriesIds) {
      await reconcileSeriesChapterCount(sid);
    }
    revalidatePublicReaderCache();

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "chapters.bulk_stage_updated",
      resourceType: "chapter",
      reason: body?.reason || null,
      next: { count: chapterIds.length, status: nextStatus, workflowStage: nextStage },
    });

    return adminJson({ updatedCount: chapterIds.length, status: nextStatus });
  }

  // Single chapter create / atomic stage & publish
  const seriesId = String(body?.seriesId || "").trim();
  const chapterNumber = Number(body?.chapterNumber);
  if (!seriesId || !Number.isFinite(chapterNumber) || chapterNumber < 0) {
    return adminJson(
      { error: "Valid seriesId and non-negative chapterNumber are required." },
      400
    );
  }

  const { data: series, error: seriesErr } = await supabaseAdmin
    .from("series")
    .select("id, slug, title, type")
    .eq("id", seriesId)
    .maybeSingle();

  if (seriesErr || !series) {
    return adminJson({ error: "Target series not found." }, 404);
  }

  const requestedType: Database["public"]["Enums"]["chapter_type"] =
    body?.chapterType === "novel" || series.type === "novel" ? "novel" : "image";

  if (series.type === "novel" && requestedType !== "novel") {
    return adminJson(
      { error: "Novel series only accept novel prose chapters, not comic panels." },
      400
    );
  }
  if (series.type !== "novel" && requestedType === "novel") {
    return adminJson(
      {
        error: `Series "${series.title}" is a ${series.type}. Select a Novel series to publish prose.`,
      },
      400
    );
  }

  const workflowStage = String(body?.workflowStage || "qc");
  const status: Database["public"]["Enums"]["chapter_status"] =
    workflowStage === "published" || body?.status === "published"
      ? "published"
      : workflowStage === "scheduled" || body?.status === "scheduled"
        ? "scheduled"
        : "draft";

  const pagesInput: Array<{
    pageNumber: number;
    imageUrl: string;
    storageKey?: string | null;
    width?: number | null;
    height?: number | null;
    contentSha256?: string | null;
    content_sha256?: string | null;
    isCreditPage?: boolean;
    is_credit_page?: boolean;
  }> = Array.isArray(body?.pages) ? body.pages : [];

  // Strict server-side panel URL and intrinsic dimension validation
  const validatedPages: typeof pagesInput = [];
  if (requestedType === "image") {
    for (let i = 0; i < pagesInput.length; i++) {
      const p = pagesInput[i];
      const check = validateChapterPageImageUrl(p?.imageUrl);
      if (!check.ok) {
        return adminJson(
          { error: `Invalid image URL on page ${i + 1}: ${check.error}` },
          400
        );
      }
      const w = p.width != null ? Number(p.width) : null;
      const h = p.height != null ? Number(p.height) : null;
      if (
        (w !== null && (!Number.isInteger(w) || w < 1 || w > 25000)) ||
        (h !== null && (!Number.isInteger(h) || h < 1 || h > 25000))
      ) {
        return adminJson(
          { error: `Invalid intrinsic dimensions on page ${i + 1}. Width and height must be positive integers (1..25000).` },
          400
        );
      }
      validatedPages.push({
        ...p,
        imageUrl: check.url,
        width: w,
        height: h,
      });
    }
  }

  const novelContent =
    typeof body?.novelContent === "string" ? body.novelContent : null;

  const hasSharedSampleAsset =
    requestedType === "image" &&
    validatedPages.some((p) => isSharedSampleImageUrl(p.imageUrl));
  const resolvedIsSample = Boolean(body?.isSample) || hasSharedSampleAsset;
  const resolvedManifestStatus: "ready" | "sample" | "incomplete" =
    requestedType === "novel"
      ? !novelContent || novelContent.trim().length < 40
        ? "incomplete"
        : resolvedIsSample
          ? "sample"
          : "ready"
      : validatedPages.length === 0
        ? "incomplete"
        : resolvedIsSample
          ? "sample"
          : "ready";

  // Strict publication readiness validation before status='published' or 'scheduled'
  if (status === "published" || status === "scheduled") {
    if (requestedType === "image" && pagesInput.length === 0) {
      return adminJson(
        {
          error:
            "Cannot publish or schedule a comic chapter with 0 uploaded pages. Save as Draft (Raw/QC) or attach page images.",
        },
        400
      );
    }
    if (
      requestedType === "novel" &&
      (!novelContent || novelContent.trim().length < 40)
    ) {
      return adminJson(
        {
          error:
            "Cannot publish a novel chapter with fewer than 40 characters of prose. Save as Draft first.",
        },
        400
      );
    }
  }

  let scheduledAt: string | null = null;
  if (status === "scheduled") {
    if (!body?.scheduledAt || !Number.isFinite(Date.parse(body.scheduledAt))) {
      return adminJson(
        { error: "A valid ISO-8601 UTC scheduledAt timestamp is required." },
        400
      );
    }
    scheduledAt = new Date(body.scheduledAt).toISOString();
  }

  const slug =
    String(body?.slug || "").trim() ||
    `chapter-${String(chapterNumber).replace(".", "-")}`;

  const { data: existingCh } = await supabaseAdmin
    .from("chapters")
    .select("*")
    .eq("series_id", series.id)
    .eq("chapter_number", chapterNumber)
    .maybeSingle();

  if (existingCh && !body?.replaceExisting) {
    return adminJson(
      {
        error: `Chapter ${chapterNumber} already exists on "${series.title}". Enable "Replace existing chapter & snapshot revision" to update it safely.`,
        existingChapterId: existingCh.id,
      },
      409
    );
  }

  let chapterId: string;

  if (existingCh) {
    const { data: oldPages } = await supabaseAdmin
      .from("chapter_pages")
      .select("*")
      .eq("chapter_id", existingCh.id)
      .order("page_number", { ascending: true });

    // Snapshot previous revision to recycle_bin for 1-click rollback
    await archiveToRecycleBin({
      req,
      auth: guard.auth,
      itemId: existingCh.id,
      itemType: "chapter_revision",
      originalTable: "chapters",
      title: `${series.title} · Ch. ${chapterNumber} (Pre-update Revision)`,
      reason: body?.revisionReason || "Replaced via Upload Studio",
      snapshot: {
        chapter: existingCh,
        pages: oldPages || [],
      },
    });

    const extUpdate: Record<string, unknown> = {
      title: body?.title ? String(body.title).trim() : existingCh.title,
      slug,
      chapter_type: requestedType,
      status,
      workflow_stage: workflowStage,
      scheduled_at: scheduledAt,
      novel_content: requestedType === "novel" ? novelContent : null,
      scanlation_group: body?.scanlationGroup
        ? String(body.scanlationGroup).trim()
        : existingCh.scanlation_group,
      credits: (body?.credits && typeof body.credits === "object"
        ? body.credits
        : existingCh.credits) as Json,
      uploaded_by: guard.auth.userId,
      is_sample: resolvedIsSample,
      manifest_status: resolvedManifestStatus,
      updated_at: new Date().toISOString(),
    };

    let updRes = await (supabaseAdmin.from("chapters") as any)
      .update(extUpdate)
      .eq("id", existingCh.id)
      .select("*")
      .single();

    if (updRes.error) {
      delete extUpdate.is_sample;
      delete extUpdate.manifest_status;
      updRes = await supabaseAdmin
        .from("chapters")
        .update(extUpdate as Database["public"]["Tables"]["chapters"]["Update"])
        .eq("id", existingCh.id)
        .select("*")
        .single();
    }
    if (updRes.error || !updRes.data) {
      return adminJson(
        { error: updRes.error?.message || "Failed to update chapter." },
        500
      );
    }
    chapterId = existingCh.id;

    if (requestedType === "image") {
      await supabaseAdmin
        .from("chapter_pages")
        .delete()
        .eq("chapter_id", chapterId);
    }
  } else {
    const extInsert: Record<string, unknown> = {
      series_id: series.id,
      chapter_number: chapterNumber,
      slug,
      title: body?.title ? String(body.title).trim() : null,
      chapter_type: requestedType,
      status,
      workflow_stage: workflowStage,
      scheduled_at: scheduledAt,
      novel_content: requestedType === "novel" ? novelContent : null,
      scanlation_group: body?.scanlationGroup
        ? String(body.scanlationGroup).trim()
        : null,
      credits: (body?.credits && typeof body.credits === "object"
        ? body.credits
        : {}) as Json,
      uploaded_by: guard.auth.userId,
      is_sample: resolvedIsSample,
      manifest_status: resolvedManifestStatus,
    };

    let insRes = await (supabaseAdmin.from("chapters") as any)
      .insert(extInsert)
      .select("*")
      .single();

    if (insRes.error) {
      delete extInsert.is_sample;
      delete extInsert.manifest_status;
      insRes = await supabaseAdmin
        .from("chapters")
        .insert(extInsert as Database["public"]["Tables"]["chapters"]["Insert"])
        .select("*")
        .single();
    }
    if (insRes.error || !insRes.data) {
      return adminJson(
        { error: insRes.error?.message || "Failed to create chapter." },
        500
      );
    }
    chapterId = insRes.data.id;
  }

  if (requestedType === "image" && validatedPages.length > 0) {
    const orderedRows = validatedPages.map((p, idx) => {
      const imageUrl = String(p.imageUrl).trim();
      const storageKey = p.storageKey ? String(p.storageKey).trim() : null;
      const rawSha = String(p.contentSha256 || p.content_sha256 || "").trim().toLowerCase();
      return {
        chapter_id: chapterId,
        page_number: idx + 1,
        image_url: imageUrl,
        storage_key: storageKey,
        width: p.width && Number.isFinite(Number(p.width)) ? Number(p.width) : null,
        height:
          p.height && Number.isFinite(Number(p.height)) ? Number(p.height) : null,
        content_sha256: /^[a-f0-9]{64}$/.test(rawSha) ? rawSha : null,
        is_credit_page: isExplicitCreditPage({
          image_url: imageUrl,
          storage_key: storageKey,
          is_credit_page: p.isCreditPage ?? p.is_credit_page ?? false,
        }),
      };
    });

    let { error: pageErr } = await (supabaseAdmin.from("chapter_pages") as any).insert(
      orderedRows
    );
    if (pageErr && /content_sha256|is_credit_page/.test(pageErr.message || "")) {
      const legacyRows = orderedRows.map(
        ({ content_sha256: _s, is_credit_page: _c, ...rest }) => rest
      );
      const retry = await supabaseAdmin.from("chapter_pages").insert(legacyRows);
      pageErr = retry.error;
    }
    if (pageErr) {
      return adminJson(
        { error: `Chapter saved but page manifest failed: ${pageErr.message}` },
        500
      );
    }
  }

  await (supabaseAdmin.rpc as any)("recompute_chapter_manifest_status", {
    _chapter_id: chapterId,
  }).catch(() => null);

  const syncedChapterCount = await reconcileSeriesChapterCount(series.id);
  invalidateAdminIntegrityCache();
  revalidatePublicReaderCache({
    seriesSlug: series.slug,
    chapterSlug: slug,
  });

  await writeAdminAuditLog({
    req,
    auth: guard.auth,
    action: existingCh ? "chapter.replaced" : "chapter.created",
    resourceType: "chapter",
    resourceId: chapterId,
    next: {
      seriesId: series.id,
      seriesTitle: series.title,
      chapterNumber,
      status,
      workflowStage,
      pageCount: pagesInput.length,
    },
  });

  return adminJson(
    {
      chapterId,
      seriesSlug: series.slug,
      chapterSlug: slug,
      status,
      workflowStage,
      pageCount: pagesInput.length,
      syncedChapterCount,
    },
    existingCh ? 200 : 201
  );
}
