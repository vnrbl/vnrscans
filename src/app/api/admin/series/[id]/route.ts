import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  adminJson,
  archiveToRecycleBin,
  getAuthoritativeIntegritySnapshot,
  hasOptimisticLockConflict,
  inferOriginCountry,
  invalidateAdminIntegrityCache,
  loadAllSeriesCmsMetaMap,
  reconcileSeriesChapterCount,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  saveSeriesCmsMetaFallback,
  type SeriesCmsExtendedMeta,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findSeriesByIdOrSlug(idOrSlug: string) {
  const query = supabaseAdmin.from("series").select("*");
  const res = UUID_RE.test(idOrSlug)
    ? await query.eq("id", idOrSlug).maybeSingle()
    : await query.eq("slug", idOrSlug).maybeSingle();
  return res;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const { data: series, error } = await findSeriesByIdOrSlug(id);
  if (error || !series) {
    return adminJson({ error: "Series record not found." }, 404);
  }

  const [
    cmsMetaMap,
    snapshot,
    allGenresRes,
    allTagsRes,
    seriesGenresRes,
    seriesTagsRes,
    coversRes,
    chaptersExtRes,
    carouselRes,
    bookmarksCountRes,
    followsCountRes,
    commentsCountRes,
    auditLogsRes,
    otherSeriesRes,
  ] = await Promise.all([
    loadAllSeriesCmsMetaMap(),
    getAuthoritativeIntegritySnapshot(),
    supabaseAdmin.from("genres").select("id, name, slug").order("name"),
    supabaseAdmin.from("tags").select("id, name, slug, color").order("name"),
    supabaseAdmin
      .from("series_genres")
      .select("genre_id")
      .eq("series_id", series.id),
    supabaseAdmin.from("series_tags").select("tag_id").eq("series_id", series.id),
    supabaseAdmin
      .from("series_covers")
      .select("id, image_url, position, created_at")
      .eq("series_id", series.id)
      .order("position", { ascending: true }),
    (supabaseAdmin.from("chapters") as any)
      .select(
        "id, slug, chapter_number, chapter_type, title, status, workflow_stage, scheduled_at, scanlation_group, credits, view_count, is_sample, manifest_status, created_at, updated_at"
      )
      .eq("series_id", series.id)
      .order("chapter_number", { ascending: false }),
    supabaseAdmin
      .from("carousel_items")
      .select("*")
      .eq("series_id", series.id)
      .maybeSingle(),
    supabaseAdmin
      .from("bookmarks")
      .select("id", { count: "exact", head: true })
      .eq("series_id", series.id),
    supabaseAdmin
      .from("series_follows")
      .select("id", { count: "exact", head: true })
      .eq("series_id", series.id),
    supabaseAdmin
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("series_id", series.id),
    supabaseAdmin
      .from("admin_activity_logs")
      .select("id, actor_id, action, resource_type, resource_id, details, created_at")
      .eq("resource_id", series.id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabaseAdmin
      .from("series")
      .select("id, title, slug, type")
      .neq("id", series.id)
      .order("title"),
  ]);

  let chapters: any[] = chaptersExtRes.data || [];
  if (chaptersExtRes.error) {
    const fallbackCh = await supabaseAdmin
      .from("chapters")
      .select(
        "id, slug, chapter_number, chapter_type, title, status, workflow_stage, scheduled_at, scanlation_group, credits, view_count, created_at, updated_at"
      )
      .eq("series_id", series.id)
      .order("chapter_number", { ascending: false });
    chapters = (fallbackCh.data || []).map((c) => ({
      ...c,
      is_sample: null,
      manifest_status: null,
    }));
  }

  // Count pages per chapter + capture page 1 preview thumbnail
  const chapterIds = chapters.map((c) => c.id);
  const pageCountMap = new Map<string, number>();
  const firstPageMap = new Map<string, string>();
  if (chapterIds.length > 0) {
    const { data: pageRows } = await supabaseAdmin
      .from("chapter_pages")
      .select("chapter_id, page_number, image_url")
      .in("chapter_id", chapterIds)
      .order("page_number", { ascending: true });
    for (const p of pageRows || []) {
      pageCountMap.set(p.chapter_id, (pageCountMap.get(p.chapter_id) || 0) + 1);
      if (!firstPageMap.has(p.chapter_id) && p.image_url) {
        firstPageMap.set(p.chapter_id, p.image_url);
      }
    }
  }

  const nativeCmsMeta =
    (series as any).cms_metadata &&
    typeof (series as any).cms_metadata === "object" &&
    Object.keys((series as any).cms_metadata).length > 0
      ? ((series as any).cms_metadata as SeriesCmsExtendedMeta)
      : null;

  const cmsMeta: SeriesCmsExtendedMeta = {
    ...(cmsMetaMap[series.id] || {}),
    ...(nativeCmsMeta || {}),
  };
  cmsMeta.originCountry = inferOriginCountry(series.type, cmsMeta.originCountry);

  const discrepancy =
    snapshot.discrepancies.find((d) => d.seriesId === series.id) || null;
  const genreIds = (seriesGenresRes.data || []).map((g) => g.genre_id);
  const tagIds = (seriesTagsRes.data || []).map((t) => t.tag_id);

  const readinessChecklist = [
    {
      id: "cover",
      label: "Primary cover artwork configured",
      passed: Boolean(series.cover_url && series.cover_url.trim().length > 4),
      detail: series.cover_url ? "Cover URL present" : "Missing primary cover",
    },
    {
      id: "synopsis",
      label: "Editorial synopsis (>= 60 characters)",
      passed: Boolean(series.description && series.description.trim().length >= 60),
      detail: `${(series.description || "").trim().length} characters`,
    },
    {
      id: "taxonomy",
      label: "Genres & themes classified",
      passed: genreIds.length > 0,
      detail: `${genreIds.length} genres · ${tagIds.length} tags`,
    },
    {
      id: "creators",
      label: "Author / artist attribution",
      passed: Boolean(
        (series.author && series.author.trim()) ||
          (series.artist && series.artist.trim())
      ),
      detail: [series.author, series.artist].filter(Boolean).join(" / ") || "Missing",
    },
    {
      id: "counter_sync",
      label: "Hosted chapter counter synchronized",
      passed: !discrepancy?.hasCountDiscrepancy,
      detail: discrepancy
        ? `Stored ${discrepancy.storedChapterCount} vs Actual ${discrepancy.actualPublishedCount}`
        : "Synchronized",
    },
    {
      id: "verified_manifests",
      label: "Verified non-sample chapters hosted",
      passed: (discrepancy?.verifiedPublishedCount ?? 0) > 0,
      detail: `${discrepancy?.verifiedPublishedCount ?? 0} verified · ${discrepancy?.samplePublishedCount ?? 0} sample previews`,
    },
  ];

  const maxChapterNum = chapters.reduce((acc, ch) => {
    const n = Number(ch.chapter_number);
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);

  return adminJson({
    series: {
      ...series,
      originCountry: cmsMeta.originCountry,
    },
    cmsMeta,
    genreIds,
    tagIds,
    allGenres: allGenresRes.data || [],
    allTags: allTagsRes.data || [],
    relatedCandidates: otherSeriesRes.data || [],
    covers: coversRes.data || [],
    carouselItem: carouselRes.data || null,
    discrepancy,
    nextCanonicalChapterNumber: maxChapterNum > 0 ? Math.floor(maxChapterNum) + 1 : 1,
    chapters: chapters.map((ch) => ({
      id: ch.id,
      slug: ch.slug,
      chapterNumber: Number(ch.chapter_number),
      chapterType: ch.chapter_type,
      title: ch.title || "",
      status: ch.status,
      workflowStage:
        ch.workflow_stage ||
        (ch.status === "published"
          ? "published"
          : ch.status === "scheduled"
            ? "scheduled"
            : "qc"),
      scheduledAt: ch.scheduled_at,
      scanlationGroup: ch.scanlation_group || "",
      credits: ch.credits || {},
      viewCount: Number(ch.view_count || 0),
      pageCount: pageCountMap.get(ch.id) || 0,
      firstPageUrl: firstPageMap.get(ch.id) || "",
      isSample: Boolean(ch.is_sample || ch.manifest_status === "sample"),
      manifestStatus:
        ch.manifest_status || (ch.is_sample ? "sample" : "verified"),
      createdAt: ch.created_at,
      updatedAt: ch.updated_at,
    })),
    analytics: {
      views: Number(series.view_count || 0),
      ratingAverage: Number(series.rating_average || 0),
      bookmarks: bookmarksCountRes.count ?? 0,
      followers: followsCountRes.count ?? 0,
      comments: commentsCountRes.count ?? 0,
    },
    readinessChecklist,
    auditHistory: auditLogsRes.data || [],
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const { data: current, error: fetchErr } = await findSeriesByIdOrSlug(id);
  if (fetchErr || !current) {
    return adminJson({ error: "Series record not found." }, 404);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  if (hasOptimisticLockConflict(current.updated_at, body?.expectedUpdatedAt)) {
    return adminJson(
      {
        error:
          "Conflict detected: another staff member updated this series since you opened it. Reload to merge changes.",
        currentUpdatedAt: current.updated_at,
      },
      409
    );
  }

  const updatePayload: Database["public"]["Tables"]["series"]["Update"] = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body?.title === "string") {
    const t = body.title.trim();
    if (t.length < 2) {
      return adminJson({ error: "Series title must be at least 2 characters." }, 400);
    }
    updatePayload.title = t;
  }

  if (typeof body?.slug === "string") {
    const cleanSlug = body.slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!cleanSlug) {
      return adminJson({ error: "Slug cannot be empty." }, 400);
    }
    if (cleanSlug !== current.slug) {
      const { data: conflict } = await supabaseAdmin
        .from("series")
        .select("id")
        .eq("slug", cleanSlug)
        .neq("id", current.id)
        .maybeSingle();
      if (conflict) {
        return adminJson({ error: `Slug "${cleanSlug}" is already in use.` }, 409);
      }
      updatePayload.slug = cleanSlug;
    }
  }

  if (
    body?.type === "manga" ||
    body?.type === "manhwa" ||
    body?.type === "manhua" ||
    body?.type === "novel"
  ) {
    updatePayload.type = body.type;
  }

  if (
    body?.status === "ongoing" ||
    body?.status === "completed" ||
    body?.status === "hiatus" ||
    body?.status === "cancelled"
  ) {
    updatePayload.status = body.status;
  }

  if (body?.contentRating !== undefined) {
    const cr = String(body.contentRating);
    if (cr === "safe" || cr === "all") updatePayload.content_rating = "safe";
    else if (cr === "suggestive" || cr === "teen")
      updatePayload.content_rating = "suggestive";
    else if (cr === "nsfw" || cr === "mature")
      updatePayload.content_rating = "nsfw";
    else if (cr === "pornographic" || cr === "adult")
      updatePayload.content_rating = "pornographic";
  }

  if (body?.alternativeTitles !== undefined) {
    updatePayload.alternative_titles = body.alternativeTitles
      ? String(body.alternativeTitles).trim()
      : null;
  }
  if (body?.author !== undefined) {
    updatePayload.author = body.author ? String(body.author).trim() : null;
  }
  if (body?.artist !== undefined) {
    updatePayload.artist = body.artist ? String(body.artist).trim() : null;
  }
  if (body?.description !== undefined) {
    updatePayload.description = body.description
      ? String(body.description).trim()
      : null;
  }
  if (body?.coverUrl !== undefined) {
    updatePayload.cover_url = body.coverUrl ? String(body.coverUrl).trim() : null;
  }
  if (body?.releaseYear !== undefined) {
    const yr = body.releaseYear ? Number(body.releaseYear) : null;
    updatePayload.release_year = yr && Number.isFinite(yr) ? yr : null;
  }
  if (body?.releaseCadence !== undefined) {
    updatePayload.release_cadence = body.releaseCadence
      ? String(body.releaseCadence).trim()
      : null;
  }
  if (body?.estimatedNextReleaseAt !== undefined) {
    updatePayload.estimated_next_release_at = body.estimatedNextReleaseAt || null;
  }
  if (body?.universe !== undefined) {
    updatePayload.universe = body.universe ? String(body.universe).trim() : null;
  }
  if (body?.universeRole !== undefined) {
    updatePayload.universe_role = body.universeRole
      ? String(body.universeRole).trim()
      : null;
  }
  if (typeof body?.isFeatured === "boolean") {
    updatePayload.is_featured = body.isFeatured;
  }
  if (typeof body?.isTrending === "boolean") {
    updatePayload.is_trending = body.isTrending;
  }
  if (typeof body?.isHidden === "boolean") {
    updatePayload.is_hidden = body.isHidden;
  }

  const { data: updated, error: updateErr } = await supabaseAdmin
    .from("series")
    .update(updatePayload)
    .eq("id", current.id)
    .select("*")
    .single();

  if (updateErr || !updated) {
    return adminJson(
      { error: updateErr?.message || "Failed to update series." },
      500
    );
  }

  if (Array.isArray(body?.genreIds)) {
    const cleanGenres: string[] = Array.from(
      new Set(
        (body.genreIds as unknown[]).filter(
          (g): g is string => typeof g === "string" && g.length > 0
        )
      )
    );
    await supabaseAdmin.from("series_genres").delete().eq("series_id", current.id);
    if (cleanGenres.length > 0) {
      await supabaseAdmin.from("series_genres").insert(
        cleanGenres.map((genre_id) => ({ series_id: current.id, genre_id }))
      );
    }
  }

  if (Array.isArray(body?.tagIds)) {
    const cleanTags: string[] = Array.from(
      new Set(
        (body.tagIds as unknown[]).filter(
          (t): t is string => typeof t === "string" && t.length > 0
        )
      )
    );
    await supabaseAdmin.from("series_tags").delete().eq("series_id", current.id);
    if (cleanTags.length > 0) {
      await supabaseAdmin.from("series_tags").insert(
        cleanTags.map((tag_id) => ({ series_id: current.id, tag_id }))
      );
    }
  }

  if (Array.isArray(body?.covers)) {
    const cleanCovers = body.covers
      .map((c: any) => String(c?.image_url || c?.imageUrl || "").trim())
      .filter(Boolean);
    await supabaseAdmin.from("series_covers").delete().eq("series_id", current.id);
    if (cleanCovers.length > 0) {
      await supabaseAdmin.from("series_covers").insert(
        cleanCovers.map((image_url: string, idx: number) => ({
          series_id: current.id,
          image_url,
          position: idx,
        }))
      );
      if (!body?.coverUrl && cleanCovers[0] !== updated.cover_url) {
        await supabaseAdmin
          .from("series")
          .update({ cover_url: cleanCovers[0] })
          .eq("id", current.id);
        updated.cover_url = cleanCovers[0];
      }
    }
  }

  if (body?.cmsMeta && typeof body.cmsMeta === "object") {
    const existingMap = await loadAllSeriesCmsMetaMap();
    const currentNativeMeta =
      (current as any).cms_metadata &&
      typeof (current as any).cms_metadata === "object" &&
      !Array.isArray((current as any).cms_metadata)
        ? ((current as any).cms_metadata as SeriesCmsExtendedMeta)
        : {};
    const mergedMeta: SeriesCmsExtendedMeta = {
      ...(existingMap[current.id] || {}),
      ...currentNativeMeta,
      ...(body.cmsMeta as SeriesCmsExtendedMeta),
    };
    await saveSeriesCmsMetaFallback(current.id, mergedMeta);

    // Sync relational links into public.series_relations when provided
    if (Array.isArray(mergedMeta.relations)) {
      try {
        await (supabaseAdmin.from("series_relations" as any) as any)
          .delete()
          .eq("source_series_id", current.id);
        const validRelations = mergedMeta.relations.filter(
          (r) =>
            r &&
            typeof r.targetSeriesId === "string" &&
            r.targetSeriesId !== current.id &&
            r.targetSeriesId.length > 0
        );
        if (validRelations.length > 0) {
          await (supabaseAdmin.from("series_relations" as any) as any).upsert(
            validRelations.map((r) => ({
              source_series_id: current.id,
              target_series_id: r.targetSeriesId,
              relation_type: r.relationType || "shared_universe",
              created_by: guard.auth.userId,
            })),
            { onConflict: "source_series_id,target_series_id,relation_type" }
          );
        }
      } catch {
        // Safe fallback if series_relations is unavailable
      }
    }
  }

  if (body?.reconcileCounter === true) {
    updated.chapter_count = await reconcileSeriesChapterCount(current.id);
  } else {
    invalidateAdminIntegrityCache();
  }

  // Re-fetch authoritative updated_at & row_version after all sub-updates finish
  const { data: latestRow } = await supabaseAdmin
    .from("series")
    .select("*")
    .eq("id", current.id)
    .maybeSingle();
  const finalSeries = latestRow || updated;

  revalidatePublicReaderCache({ seriesSlug: current.slug });
  if (finalSeries.slug !== current.slug) {
    revalidatePublicReaderCache({ seriesSlug: finalSeries.slug });
  }

  await writeAdminAuditLog({
    req,
    auth: guard.auth,
    action: "series.updated",
    resourceType: "series",
    resourceId: current.id,
    reason: body?.auditReason || null,
    previous: {
      title: current.title,
      slug: current.slug,
      status: current.status,
      type: current.type,
      is_hidden: current.is_hidden,
      is_featured: current.is_featured,
    },
    next: {
      title: finalSeries.title,
      slug: finalSeries.slug,
      status: finalSeries.status,
      type: finalSeries.type,
      is_hidden: finalSeries.is_hidden,
      is_featured: finalSeries.is_featured,
    },
  });

  return adminJson({
    series: finalSeries,
    updatedAt: finalSeries.updated_at,
  });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Only full administrators may archive or delete a series
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const { data: current, error } = await findSeriesByIdOrSlug(id);
  if (error || !current) {
    return adminJson({ error: "Series record not found." }, 404);
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const [genresRes, tagsRes, coversRes, chaptersCountRes] = await Promise.all([
    supabaseAdmin
      .from("series_genres")
      .select("genre_id")
      .eq("series_id", current.id),
    supabaseAdmin.from("series_tags").select("tag_id").eq("series_id", current.id),
    supabaseAdmin
      .from("series_covers")
      .select("image_url, position")
      .eq("series_id", current.id),
    supabaseAdmin
      .from("chapters")
      .select("id", { count: "exact", head: true })
      .eq("series_id", current.id),
  ]);

  // Soft-archive into recycle_bin + hide from public catalog (no silent permanent data loss)
  const recycleEntry = await archiveToRecycleBin({
    req,
    auth: guard.auth,
    itemId: current.id,
    itemType: "series",
    originalTable: "series",
    title: `${current.title} (/${current.slug})`,
    reason: body?.reason || "Archived from Series Workspace",
    snapshot: {
      series: current,
      genreIds: (genresRes.data || []).map((g) => g.genre_id),
      tagIds: (tagsRes.data || []).map((t) => t.tag_id),
      covers: coversRes.data || [],
      hostedChapterCount: chaptersCountRes.count ?? 0,
    },
  });

  const { error: hideErr } = await supabaseAdmin
    .from("series")
    .update({
      is_hidden: true,
      is_featured: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", current.id);

  if (hideErr) {
    return adminJson({ error: hideErr.message }, 500);
  }

  invalidateAdminIntegrityCache();
  revalidatePublicReaderCache({ seriesSlug: current.slug });

  return adminJson({
    archived: true,
    seriesId: current.id,
    recycleBinId: recycleEntry?.id,
    message:
      "Series soft-archived to Recycle Bin and hidden from public routes. Restore within 30 days from Operations → Recycle Bin.",
  });
}
