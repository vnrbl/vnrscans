import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  getClientIp,
  isAllowedRequestOrigin,
  NO_STORE_HEADERS,
  sanitizeHeaderValue,
  type StaffAuthSuccess,
  verifySupabaseStaffRequest,
} from "@/lib/security";
import {
  auditCatalogManifestIntegrity,
  type CatalogIntegrityAudit,
} from "@/lib/chapter-integrity";

export type AdminRole = "admin" | "moderator" | "uploader";

export interface SeriesCmsExtendedMeta {
  originCountry?: "KR" | "JP" | "CN" | "EN" | "OTHER";
  originalLanguage?: string;
  publisher?: string;
  serialization?: string;
  originalChapterTotal?: number | null;
  hostedCompletenessNote?: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  ageGateConfirmed?: boolean;
  commentsEnabled?: boolean;
  staffNotes?: string;
  bannerUrl?: string;
  thumbnailFocalPoint?: string;
  externalTrackers?: {
    anilist?: string;
    mal?: string;
    mangaupdates?: string;
    kitsu?: string;
    officialUrl?: string;
  };
  relations?: Array<{
    targetSeriesId: string;
    targetTitle?: string;
    relationType:
      | "sequel"
      | "prequel"
      | "spin_off"
      | "side_story"
      | "adaptation"
      | "novel_counterpart"
      | "shared_universe";
  }>;
}

export function adminJson(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
    },
  });
}

/**
 * Enforces server-side authentication, staff role membership, and (for state-changing
 * methods) trusted Origin verification against CSRF across vnrscans.com & admin.vnrscans.com.
 */
export async function requireAdminApiAuth(
  req: Request,
  allowedRoles: AdminRole[] = ["admin"]
): Promise<{ ok: true; auth: StaffAuthSuccess } | { ok: false; response: NextResponse }> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: adminJson(
        { error: "Database service is not configured.", configured: false },
        503
      ),
    };
  }

  const method = req.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const originHeader = req.headers.get("origin");
    if (originHeader && !isAllowedRequestOrigin(req)) {
      return {
        ok: false,
        response: adminJson({ error: "Untrusted request origin rejected." }, 403),
      };
    }
  }

  const auth = await verifySupabaseStaffRequest(req, allowedRoles);
  if (!auth.ok) {
    return {
      ok: false,
      response: adminJson({ error: auth.error }, auth.status),
    };
  }

  return { ok: true, auth };
}

/**
 * Compares client's expected `updated_at` timestamp against the authoritative row's
 * current `updated_at` to prevent concurrent edits from silently overwriting each other.
 */
export function hasOptimisticLockConflict(
  currentUpdatedAt: string | null | undefined,
  expectedUpdatedAt: string | null | undefined
): boolean {
  if (!expectedUpdatedAt || !currentUpdatedAt) return false;
  const currentMs = Date.parse(currentUpdatedAt);
  const expectedMs = Date.parse(expectedUpdatedAt);
  if (!Number.isFinite(currentMs) || !Number.isFinite(expectedMs)) {
    return currentUpdatedAt.trim() !== expectedUpdatedAt.trim();
  }
  return Math.abs(currentMs - expectedMs) > 50;
}

/**
 * Writes an immutable, structured before/after audit entry into `public.admin_activity_logs`.
 */
export async function writeAdminAuditLog(params: {
  req: Request;
  auth: StaffAuthSuccess;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  reason?: string | null;
  previous?: unknown;
  next?: unknown;
  extra?: Record<string, unknown>;
}) {
  try {
    const ipAddress = getClientIp(params.req);
    const userAgent = sanitizeHeaderValue(
      params.req.headers.get("user-agent") || "unknown",
      240
    );
    const detailsPayload: Record<string, unknown> = {
      actor_email: params.auth.email,
      actor_roles: params.auth.roles,
      ...(params.reason ? { reason: params.reason } : {}),
      ...(params.previous !== undefined ? { previous: params.previous } : {}),
      ...(params.next !== undefined ? { next: params.next } : {}),
      ...(params.extra || {}),
    };

    await supabaseAdmin.from("admin_activity_logs").insert({
      actor_id: params.auth.userId,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId ?? null,
      ip_address: ipAddress,
      user_agent: userAgent,
      details: detailsPayload as Json,
    });
  } catch (err) {
    console.error("[admin-audit] Failed to persist admin_activity_logs entry:", err);
  }
}

/**
 * Archives a deleted or superseded record into `public.recycle_bin` so deletions and
 * chapter manifest replacements are always reversible for 30 days.
 */
export async function archiveToRecycleBin(params: {
  req: Request;
  auth: StaffAuthSuccess;
  itemId: string;
  itemType: "series" | "chapter" | "chapter_revision" | "announcement" | "comment";
  originalTable: string;
  title: string;
  snapshot: Record<string, unknown>;
  reason?: string | null;
}) {
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const metadataPayload = {
    ...params.snapshot,
    archive_reason: params.reason || null,
    archived_by_roles: params.auth.roles,
  } as unknown as NonNullable<Json>;

  const { data, error } = await supabaseAdmin
    .from("recycle_bin")
    .insert({
      item_id: params.itemId,
      item_type: params.itemType,
      original_table: params.originalTable,
      title: params.title.slice(0, 240),
      deleted_by: params.auth.userId,
      deleted_by_username: params.auth.email || "staff",
      expires_at: expiresAt,
      metadata: metadataPayload,
    })
    .select("id, deleted_at, expires_at")
    .single();

  if (error) {
    throw new Error(`Failed to create recycle_bin snapshot: ${error.message}`);
  }

  await writeAdminAuditLog({
    req: params.req,
    auth: params.auth,
    action: `${params.itemType}.archived`,
    resourceType: params.itemType,
    resourceId: params.itemId,
    reason: params.reason,
    extra: { recycleBinId: data?.id, title: params.title },
  });

  return data;
}

/**
 * Dual-layer reader/writer for extended Series CMS metadata:
 * Uses `series.cms_metadata` when migration 20261224190000 is applied, and seamlessly
 * falls back to `site_settings.features.seriesCmsMeta[seriesId]` on pre-migration schemas.
 */
export async function loadAllSeriesCmsMetaMap(): Promise<
  Record<string, SeriesCmsExtendedMeta>
> {
  try {
    const { data } = await supabaseAdmin
      .from("site_settings")
      .select("features")
      .eq("id", "cms_series_meta")
      .maybeSingle();
    const features =
      data?.features && typeof data.features === "object" && !Array.isArray(data.features)
        ? (data.features as Record<string, unknown>)
        : {};
    const map = features.seriesCmsMeta;
    if (map && typeof map === "object" && !Array.isArray(map)) {
      return map as Record<string, SeriesCmsExtendedMeta>;
    }
  } catch {
    // ignore fallback error
  }
  return {};
}

export async function saveSeriesCmsMetaFallback(
  seriesId: string,
  meta: SeriesCmsExtendedMeta
): Promise<void> {
  // Try writing to native `series.cms_metadata` first if column exists
  await (supabaseAdmin.from("series") as any)
    .update({ cms_metadata: meta })
    .eq("id", seriesId);

  // Persist into isolated `site_settings` row `id = 'cms_series_meta'` so global branding PUTs never collide
  const { data: current } = await supabaseAdmin
    .from("site_settings")
    .select("id, features")
    .eq("id", "cms_series_meta")
    .maybeSingle();

  const existingFeatures =
    current?.features &&
    typeof current.features === "object" &&
    !Array.isArray(current.features)
      ? ({ ...(current.features as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  const existingMap =
    existingFeatures.seriesCmsMeta &&
    typeof existingFeatures.seriesCmsMeta === "object" &&
    !Array.isArray(existingFeatures.seriesCmsMeta)
      ? ({ ...(existingFeatures.seriesCmsMeta as Record<string, unknown>) } as Record<
          string,
          unknown
        >)
      : {};

  existingMap[seriesId] = meta;
  existingFeatures.seriesCmsMeta = existingMap;

  await supabaseAdmin.from("site_settings").upsert(
    {
      id: "cms_series_meta",
      features: existingFeatures as NonNullable<Json>,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
}

export function inferOriginCountry(
  type: string | null | undefined,
  explicit?: string | null
): "KR" | "JP" | "CN" | "EN" | "OTHER" {
  if (
    explicit === "KR" ||
    explicit === "JP" ||
    explicit === "CN" ||
    explicit === "EN" ||
    explicit === "OTHER"
  ) {
    return explicit;
  }
  const normalized = String(type || "").toLowerCase();
  if (normalized === "manhwa") return "KR";
  if (normalized === "manga") return "JP";
  if (normalized === "manhua") return "CN";
  return "OTHER";
}

// ============================================================================
// Incremental / TTL Content-Integrity & Counter Discrepancy Cache (Phase 7 & 8)
// ============================================================================

export interface SeriesDiscrepancyItem {
  seriesId: string;
  slug: string;
  title: string;
  type: string;
  originalStatus: string;
  isHidden: boolean;
  storedChapterCount: number;
  actualPublishedCount: number;
  verifiedPublishedCount: number;
  samplePublishedCount: number;
  incompletePublishedCount: number;
  draftPipelineCount: number;
  scheduledCount: number;
  minPublishedChapter: number | null;
  maxPublishedChapter: number | null;
  hasCountDiscrepancy: boolean;
}

export interface AuthoritativeIntegritySnapshot {
  calculatedAt: string;
  integrityReport: CatalogIntegrityAudit;
  discrepancies: SeriesDiscrepancyItem[];
  totals: {
    totalSeries: number;
    visibleSeries: number;
    hiddenSeries: number;
    novelSeries: number;
    totalChaptersAllStates: number;
    publishedChaptersTotal: number;
    verifiedReadyChapters: number;
    samplePreviewChapters: number;
    incompletePublishedChapters: number;
    draftPipelineChapters: number;
    scheduledChapters: number;
    totalPageRows: number;
    uniqueAssetHashes: number;
    seriesWithCounterDrift: number;
  };
}

let cachedSnapshot: { expiresAt: number; value: AuthoritativeIntegritySnapshot } | null =
  null;

export function invalidateAdminIntegrityCache() {
  cachedSnapshot = null;
}

export async function getAuthoritativeIntegritySnapshot(options?: {
  forceRefresh?: boolean;
}): Promise<AuthoritativeIntegritySnapshot> {
  const now = Date.now();
  if (!options?.forceRefresh && cachedSnapshot && cachedSnapshot.expiresAt > now) {
    return cachedSnapshot.value;
  }

  const [seriesRes, chaptersExtRes] = await Promise.all([
    supabaseAdmin
      .from("series")
      .select("id, slug, title, type, status, is_hidden, chapter_count")
      .order("title", { ascending: true }),
    (supabaseAdmin.from("chapters") as any).select(
      "id, series_id, slug, chapter_number, chapter_type, novel_content, status, workflow_stage, is_sample, manifest_status"
    ),
  ]);

  let chapters: any[] = chaptersExtRes.data || [];
  if (chaptersExtRes.error) {
    const fallbackRes = await supabaseAdmin
      .from("chapters")
      .select(
        "id, series_id, slug, chapter_number, chapter_type, novel_content, status, workflow_stage"
      );
    chapters = (fallbackRes.data || []).map((c) => ({
      ...c,
      is_sample: null,
      manifest_status: null,
    }));
  }

  const allPages: any[] = [];
  const BATCH = 1000;
  let offset = 0;
  let extendedPageCols = true;

  while (offset < 30000) {
    const cols = extendedPageCols
      ? "id, chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page"
      : "id, chapter_id, page_number, image_url, width, height";
    const pageRes = await (supabaseAdmin.from("chapter_pages") as any)
      .select(cols)
      .order("chapter_id", { ascending: true })
      .order("page_number", { ascending: true })
      .range(offset, offset + BATCH - 1);

    if (pageRes.error && extendedPageCols) {
      extendedPageCols = false;
      continue;
    }
    if (pageRes.error || !pageRes.data || pageRes.data.length === 0) break;
    allPages.push(...pageRes.data);
    if (pageRes.data.length < BATCH) break;
    offset += BATCH;
  }

  const seriesRows = (seriesRes.data || []) as Array<{
    id: string;
    slug: string;
    title: string;
    type: string;
    status: string;
    is_hidden: boolean;
    chapter_count: number | null;
  }>;

  const publishedOrScheduled = chapters.filter(
    (c) => c.status === "published" || c.status === "scheduled"
  );

  const integrityReport = auditCatalogManifestIntegrity({
    series: seriesRows.filter((s) => !s.is_hidden),
    chapters: publishedOrScheduled,
    pages: allPages,
  });

  const seriesReadinessMap = new Map(
    integrityReport.seriesReadiness.map((sr) => [sr.seriesId, sr])
  );

  const pagesCountByChapter = new Map<string, number>();
  for (const pg of allPages) {
    pagesCountByChapter.set(
      pg.chapter_id,
      (pagesCountByChapter.get(pg.chapter_id) || 0) + 1
    );
  }

  const chaptersBySeries = new Map<string, any[]>();
  for (const ch of chapters) {
    const arr = chaptersBySeries.get(ch.series_id) || [];
    arr.push(ch);
    chaptersBySeries.set(ch.series_id, arr);
  }

  let verifiedReadyChapters = 0;
  let samplePreviewChapters = 0;
  let incompletePublishedChapters = 0;
  let draftPipelineChapters = 0;
  let scheduledChapters = 0;
  let publishedChaptersTotal = 0;

  const discrepancies: SeriesDiscrepancyItem[] = seriesRows.map((s) => {
    const sChs = chaptersBySeries.get(s.id) || [];
    let pub = 0;
    let ver = 0;
    let samp = 0;
    let inc = 0;
    let drf = 0;
    let sch = 0;
    let minNum: number | null = null;
    let maxNum: number | null = null;

    for (const c of sChs) {
      if (c.status === "draft") {
        drf++;
        draftPipelineChapters++;
      } else if (c.status === "scheduled") {
        sch++;
        scheduledChapters++;
      } else if (c.status === "published") {
        pub++;
        publishedChaptersTotal++;
        const num = Number(c.chapter_number);
        if (Number.isFinite(num)) {
          if (minNum === null || num < minNum) minNum = num;
          if (maxNum === null || num > maxNum) maxNum = num;
        }
        const pgCount = pagesCountByChapter.get(c.id) || 0;
        const isNovel = c.chapter_type === "novel" || s.type === "novel";
        const hasValidNovel =
          isNovel && typeof c.novel_content === "string" && c.novel_content.trim().length >= 40;
        const explicitSample =
          c.is_sample === true || c.manifest_status === "sample";
        if (!isNovel && pgCount === 0) {
          inc++;
          incompletePublishedChapters++;
        } else if (isNovel && !hasValidNovel) {
          inc++;
          incompletePublishedChapters++;
        } else if (explicitSample) {
          samp++;
          samplePreviewChapters++;
        } else {
          ver++;
          verifiedReadyChapters++;
        }
      }
    }

    const sr = seriesReadinessMap.get(s.id);
    if (sr && pub > 0) {
      ver = sr.readyChapters;
      samp = sr.sampleChapters;
      inc = sr.incompleteChapters;
    }
    const stored = Number(s.chapter_count ?? 0);
    return {
      seriesId: s.id,
      slug: s.slug,
      title: s.title,
      type: s.type,
      originalStatus: s.status,
      isHidden: Boolean(s.is_hidden),
      storedChapterCount: stored,
      actualPublishedCount: pub,
      verifiedPublishedCount: ver,
      samplePublishedCount: samp,
      incompletePublishedCount: inc,
      draftPipelineCount: drf,
      scheduledCount: sch,
      minPublishedChapter: minNum,
      maxPublishedChapter: maxNum,
      hasCountDiscrepancy: stored !== pub,
    };
  });

  const snapshot: AuthoritativeIntegritySnapshot = {
    calculatedAt: new Date().toISOString(),
    integrityReport,
    discrepancies,
    totals: {
      totalSeries: seriesRows.length,
      visibleSeries: seriesRows.filter((s) => !s.is_hidden).length,
      hiddenSeries: seriesRows.filter((s) => s.is_hidden).length,
      novelSeries: seriesRows.filter((s) => s.type === "novel").length,
      totalChaptersAllStates: chapters.length,
      publishedChaptersTotal,
      verifiedReadyChapters: integrityReport.totals.readyChapters,
      samplePreviewChapters: integrityReport.totals.sampleChapters,
      incompletePublishedChapters: integrityReport.totals.incompleteChapters,
      draftPipelineChapters,
      scheduledChapters,
      totalPageRows: allPages.length,
      uniqueAssetHashes: integrityReport.totals.distinctPageFingerprints,
      seriesWithCounterDrift: discrepancies.filter((d) => d.hasCountDiscrepancy).length,
    },
  };

  cachedSnapshot = {
    expiresAt: now + 60_000,
    value: snapshot,
  };

  return snapshot;
}

/**
 * Synchronizes `series.chapter_count` directly from authoritative `chapters` (`status='published'`)
 * and invalidates both the admin integrity cache and Next.js public ISR paths.
 */
export async function reconcileSeriesChapterCount(seriesId: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("chapters")
    .select("id", { count: "exact", head: true })
    .eq("series_id", seriesId)
    .eq("status", "published");

  const nextCount = count ?? 0;
  await supabaseAdmin
    .from("series")
    .update({ chapter_count: nextCount })
    .eq("id", seriesId);

  invalidateAdminIntegrityCache();
  return nextCount;
}

export function revalidatePublicReaderCache(opts?: {
  seriesSlug?: string | null;
  chapterSlug?: string | null;
  includeTaxonomy?: boolean;
}) {
  try {
    // 1. Purge Next.js Data Cache (unstable_cache) tags first so ISR regeneration reads fresh DB state
    revalidateTag("home");
    revalidateTag("catalog");
    revalidateTag("series");
    revalidateTag("chapters");
    if (opts?.includeTaxonomy || !opts?.seriesSlug) {
      revalidateTag("tags");
    }
    if (opts?.seriesSlug) {
      revalidateTag(`series:${opts.seriesSlug}`);
      revalidateTag(`series-chapters:${opts.seriesSlug}`);
      if (opts?.chapterSlug) {
        revalidateTag(`chapter:${opts.seriesSlug}:${opts.chapterSlug}`);
      }
    }

    // 2. Purge Vercel regional CDN & durable ISR route entries (~300ms global propagation)
    revalidatePath("/");
    revalidatePath("/home");
    revalidatePath("/browse");
    revalidatePath("/novels");
    revalidatePath("/rankings");
    revalidatePath("/tags");
    revalidatePath("/articles");
    if (opts?.seriesSlug) {
      revalidatePath(`/title/${opts.seriesSlug}`);
      if (opts?.chapterSlug) {
        revalidatePath(`/title/${opts.seriesSlug}/${opts.chapterSlug}`);
      }
    }
  } catch {
    // revalidateTag / revalidatePath may throw outside Next request lifecycle (e.g. unit test runner)
  }
}
