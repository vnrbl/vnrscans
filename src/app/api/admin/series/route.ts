import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  adminJson,
  getAuthoritativeIntegritySnapshot,
  inferOriginCountry,
  invalidateAdminIntegrityCache,
  loadAllSeriesCmsMetaMap,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  saveSeriesCmsMetaFallback,
  type SeriesCmsExtendedMeta,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

function normalizeContentRating(
  raw: unknown
): Database["public"]["Enums"]["content_rating"] {
  if (raw === "safe" || raw === "all") return "safe";
  if (raw === "suggestive" || raw === "teen") return "suggestive";
  if (raw === "nsfw" || raw === "mature") return "nsfw";
  if (raw === "pornographic" || raw === "adult") return "pornographic";
  return "safe";
}
function slugifyTitle(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const typeFilter = (url.searchParams.get("type") || "all").toLowerCase();
  const statusFilter = (url.searchParams.get("status") || "all").toLowerCase();
  const visibilityFilter = (url.searchParams.get("visibility") || "all").toLowerCase();
  const integrityFilter = (url.searchParams.get("integrity") || "all").toLowerCase();
  const sort = (url.searchParams.get("sort") || "updated_desc").toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") || "20") || 20)
  );

  const [seriesRes, snapshot, cmsMetaMap, genresRes, seriesGenresRes] =
    await Promise.all([
      supabaseAdmin
        .from("series")
        .select(
          "id, slug, title, alternative_titles, author, artist, type, status, content_rating, cover_url, chapter_count, release_year, release_cadence, is_featured, is_trending, is_hidden, rating_average, view_count, created_at, updated_at"
        ),
      getAuthoritativeIntegritySnapshot(),
      loadAllSeriesCmsMetaMap(),
      supabaseAdmin.from("genres").select("id, name, slug").order("name"),
      supabaseAdmin.from("series_genres").select("series_id, genre_id"),
    ]);

  if (seriesRes.error) {
    return adminJson({ error: seriesRes.error.message }, 500);
  }

  const discrepancyMap = new Map(
    snapshot.discrepancies.map((d) => [d.seriesId, d])
  );
  const genreNameMap = new Map(
    (genresRes.data || []).map((g) => [g.id, g.name])
  );
  const genresBySeries = new Map<string, string[]>();
  for (const sg of seriesGenresRes.data || []) {
    const gName = genreNameMap.get(sg.genre_id);
    if (!gName) continue;
    const arr = genresBySeries.get(sg.series_id) || [];
    arr.push(gName);
    genresBySeries.set(sg.series_id, arr);
  }

  let items = (seriesRes.data || []).map((s) => {
    const disc = discrepancyMap.get(s.id);
    const meta = cmsMetaMap[s.id] || {};
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      alternativeTitles: s.alternative_titles || "",
      author: s.author || "",
      artist: s.artist || "",
      type: s.type,
      originCountry: inferOriginCountry(s.type, meta.originCountry),
      status: s.status,
      contentRating: s.content_rating,
      coverUrl: s.cover_url || "",
      releaseYear: s.release_year,
      releaseCadence: s.release_cadence || "",
      isFeatured: s.is_featured,
      isTrending: s.is_trending,
      isHidden: s.is_hidden,
      ratingAverage: Number(s.rating_average || 0),
      viewCount: Number(s.view_count || 0),
      storedChapterCount: Number(s.chapter_count ?? 0),
      chapterCount: disc?.actualPublishedCount ?? Number(s.chapter_count ?? 0),
      verifiedChapterCount: disc?.verifiedPublishedCount ?? 0,
      sampleChapterCount: disc?.samplePublishedCount ?? 0,
      incompleteChapterCount: disc?.incompletePublishedCount ?? 0,
      draftChapterCount: disc?.draftPipelineCount ?? 0,
      scheduledChapterCount: disc?.scheduledCount ?? 0,
      minPublishedChapter: disc?.minPublishedChapter ?? null,
      maxPublishedChapter: disc?.maxPublishedChapter ?? null,
      hasCountDiscrepancy: disc?.hasCountDiscrepancy ?? false,
      genres: genresBySeries.get(s.id) || [],
      updatedAt: s.updated_at,
      createdAt: s.created_at,
    };
  });

  if (q) {
    items = items.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.alternativeTitles.toLowerCase().includes(q) ||
        s.author.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q)
    );
  }

  if (typeFilter !== "all") {
    items = items.filter((s) => s.type.toLowerCase() === typeFilter);
  }

  if (statusFilter !== "all") {
    items = items.filter((s) => s.status.toLowerCase() === statusFilter);
  }

  if (visibilityFilter === "visible") {
    items = items.filter((s) => !s.isHidden);
  } else if (visibilityFilter === "hidden") {
    items = items.filter((s) => s.isHidden);
  } else if (visibilityFilter === "featured") {
    items = items.filter((s) => s.isFeatured);
  }

  if (integrityFilter === "verified") {
    items = items.filter((s) => s.verifiedChapterCount > 0 && s.sampleChapterCount === 0);
  } else if (integrityFilter === "sample_only") {
    items = items.filter((s) => s.sampleChapterCount > 0);
  } else if (integrityFilter === "drift") {
    items = items.filter((s) => s.hasCountDiscrepancy);
  } else if (integrityFilter === "empty") {
    items = items.filter((s) => s.chapterCount === 0);
  }

  items.sort((a, b) => {
    if (sort === "title_asc") return a.title.localeCompare(b.title);
    if (sort === "views_desc") return b.viewCount - a.viewCount;
    if (sort === "chapters_desc") return b.chapterCount - a.chapterCount;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });

  const totalFiltered = items.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pagedItems = items.slice(start, start + pageSize);

  return adminJson({
    calculatedAt: snapshot.calculatedAt,
    totals: snapshot.totals,
    pagination: {
      page: safePage,
      pageSize,
      totalItems: totalFiltered,
      totalPages,
    },
    items: pagedItems,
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

  const title = String(body?.title || "").trim();
  if (title.length < 2) {
    return adminJson({ error: "Series title must be at least 2 characters." }, 400);
  }

  const slug = slugifyTitle(String(body?.slug || title));
  if (!slug) {
    return adminJson({ error: "Valid URL slug is required." }, 400);
  }

  const { data: existing } = await supabaseAdmin
    .from("series")
    .select("id, slug")
    .eq("slug", slug)
    .maybeSingle();

  if (existing) {
    return adminJson(
      { error: `A series with slug "${slug}" already exists.` },
      409
    );
  }

  const validTypes: Database["public"]["Enums"]["series_type"][] = [
    "manga",
    "manhwa",
    "manhua",
    "novel",
  ];
  const validStatuses: Database["public"]["Enums"]["series_status"][] = [
    "ongoing",
    "completed",
    "hiatus",
    "cancelled",
  ];

  const type: Database["public"]["Enums"]["series_type"] = validTypes.includes(
    body?.type
  )
    ? body.type
    : "manhwa";
  const status: Database["public"]["Enums"]["series_status"] =
    validStatuses.includes(body?.status) ? body.status : "ongoing";
  const contentRating = normalizeContentRating(body?.contentRating);

  const releaseYearNum = body?.releaseYear ? Number(body.releaseYear) : null;
  const coverUrl = body?.coverUrl ? String(body.coverUrl).trim() : null;

  const insertPayload: Database["public"]["Tables"]["series"]["Insert"] = {
    title,
    slug,
    type,
    status,
    content_rating: contentRating,
    alternative_titles: body?.alternativeTitles
      ? String(body.alternativeTitles).trim()
      : null,
    author: body?.author ? String(body.author).trim() : null,
    artist: body?.artist ? String(body.artist).trim() : null,
    description: body?.description ? String(body.description).trim() : null,
    cover_url: coverUrl,
    release_year:
      releaseYearNum && Number.isFinite(releaseYearNum) ? releaseYearNum : null,
    release_cadence: body?.releaseCadence
      ? String(body.releaseCadence).trim()
      : null,
    is_featured: Boolean(body?.isFeatured),
    is_trending: Boolean(body?.isTrending),
    is_hidden: body?.isHidden !== undefined ? Boolean(body.isHidden) : false,
    chapter_count: 0,
  };

  const { data: created, error: insertError } = await supabaseAdmin
    .from("series")
    .insert(insertPayload)
    .select("*")
    .single();

  if (insertError || !created) {
    return adminJson(
      { error: insertError?.message || "Failed to create series." },
      500
    );
  }

  if (coverUrl) {
    await supabaseAdmin.from("series_covers").insert({
      series_id: created.id,
      image_url: coverUrl,
      position: 0,
    });
  }

  const genreIds: string[] = Array.isArray(body?.genreIds)
    ? body.genreIds.filter((g: unknown): g is string => typeof g === "string" && g.length > 0)
    : [];
  if (genreIds.length > 0) {
    await supabaseAdmin.from("series_genres").insert(
      genreIds.map((genre_id) => ({ series_id: created.id, genre_id }))
    );
  }

  const tagIds: string[] = Array.isArray(body?.tagIds)
    ? body.tagIds.filter((t: unknown): t is string => typeof t === "string" && t.length > 0)
    : [];
  if (tagIds.length > 0) {
    await supabaseAdmin.from("series_tags").insert(
      tagIds.map((tag_id) => ({ series_id: created.id, tag_id }))
    );
  }

  if (body?.cmsMeta && typeof body.cmsMeta === "object") {
    await saveSeriesCmsMetaFallback(
      created.id,
      body.cmsMeta as SeriesCmsExtendedMeta
    );
  }

  invalidateAdminIntegrityCache();
  revalidatePublicReaderCache({ seriesSlug: created.slug });

  await writeAdminAuditLog({
    req,
    auth: guard.auth,
    action: "series.created",
    resourceType: "series",
    resourceId: created.id,
    next: { title: created.title, slug: created.slug, type: created.type },
  });

  return adminJson({ item: created }, 201);
}
