"use client";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { DEMO_SERIES, isDemoSeriesId } from "@/data/demo-catalog";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { uploadMediaFile } from "@/lib/media-upload";
import { safeUrlOrNull } from "@/lib/safe-url";

export interface MomentRecord {
  id: string;
  user_id: string;
  series_id: string;
  chapter_id: string | null;
  page_number: number;
  /** Vertical anchor in the source page, 0 (top) to 1 (bottom). */
  page_offset: number;
  media_key: string;
  media_url: string;
  width: number;
  height: number;
  caption: string | null;
  like_count: number;
  visibility?: string;
  created_at: string;
  chapter_number?: number | null;
  chapter_slug?: string | null;
  series_slug?: string | null;
  series_title?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  own?: boolean;
  demo?: boolean;
}

export type MomentSort = "top" | "newest";

const DEMO_MOMENTS_KEY = "vnr_demo_moments_v1";
const MAX_DEMO_MOMENTS = 80;

function firstRelation(value: unknown): any {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function safeMomentUrl(value: unknown): string {
  return typeof value === "string" ? safeUrlOrNull(value) || "" : "";
}

export function isDemoMoment(moment: Pick<MomentRecord, "id" | "demo">): boolean {
  return Boolean(moment.demo || moment.id.startsWith("demo-moment-"));
}

export function parseMomentAnchor(hash: string, search = ""): { page: number; offset: number } | null {
  const parse = (raw: string): { page: number; offset: number } | null => {
    const match = /(?:^|[#&;])rs=p:(\d+);o:(\d+(?:\.\d+)?)/i.exec(raw || "");
    if (!match) return null;
    const page = Number(match[1]);
    const pct = Number(match[2]);
    if (!Number.isFinite(page) || page < 1) return null;
    if (!Number.isFinite(pct)) return null;
    return { page, offset: Math.max(0, Math.min(1, pct / 100)) };
  };
  const fromHash = parse(hash);
  if (fromHash) return fromHash;
  try {
    const params = new URLSearchParams(search);
    const page = Number(params.get("page") || params.get("p") || 0);
    const offset = Number(params.get("offset") || params.get("o") || 0);
    if (Number.isFinite(page) && page >= 1) {
      return {
        page: Math.floor(page),
        offset: Number.isFinite(offset)
          ? Math.max(0, Math.min(1, offset > 1 ? offset / 100 : offset))
          : 0.5,
      };
    }
  } catch {}
  return null;
}

export function buildMomentDeepLink(
  moment: Pick<MomentRecord, "id" | "page_number" | "page_offset" | "chapter_slug" | "chapter_number">,
  seriesSlug: string
): string | null {
  const chapterSlug =
    moment.chapter_slug ||
    (moment.chapter_number != null ? `chapter-${moment.chapter_number}` : null);
  if (!seriesSlug || !chapterSlug) return null;
  const pct = Math.max(0, Math.min(100, Math.round(moment.page_offset * 100)));
  return `/title/${encodeURIComponent(seriesSlug)}/${encodeURIComponent(
    chapterSlug
  )}?momentId=${encodeURIComponent(moment.id)}#rs=p:${moment.page_number};o:${pct}`;
}

export function getDemoSeedMoments(seriesId?: string): MomentRecord[] {
  const seeds: MomentRecord[] = [];
  DEMO_SERIES.forEach((series, seriesIndex) => {
    if (seriesId && series.id !== seriesId && series.slug !== seriesId) return;
    const chapter = series.chapters[seriesIndex % series.chapters.length] || series.chapters[0];
    if (!chapter) return;
    const pageOne = chapter.pages[0];
    const pageTwo = chapter.pages[1] || pageOne;
    if (!pageOne) return;
    const created = new Date(Date.UTC(2026, 11, 12 + seriesIndex, 14, 20 + seriesIndex)).toISOString();
    seeds.push({
      id: `demo-moment-${series.id}-p1`,
      demo: true,
      user_id: "demo-user-vnrbl0",
      username: "vnrbl0",
      series_id: series.id,
      series_slug: series.slug,
      series_title: series.title,
      chapter_id: chapter.id,
      chapter_number: chapter.chapter_number,
      chapter_slug: getCleanChapterSlug(chapter),
      page_number: pageOne.page_number,
      page_offset: 0.38,
      media_key: `demo/${series.slug}/${pageOne.page_number}`,
      media_url: pageOne.image_url,
      width: 3,
      height: 4,
      caption: `${series.title} — Ch. ${chapter.chapter_number} panel`,
      like_count: 14 + seriesIndex * 9,
      visibility: "public",
      created_at: created,
    });
    if (pageTwo) {
      seeds.push({
        id: `demo-moment-${series.id}-p2`,
        demo: true,
        user_id: "demo-user-vnrbl0",
        username: "vnrbl0",
        series_id: series.id,
        series_slug: series.slug,
        series_title: series.title,
        chapter_id: chapter.id,
        chapter_number: chapter.chapter_number,
        chapter_slug: getCleanChapterSlug(chapter),
        page_number: pageTwo.page_number,
        page_offset: 0.56,
        media_key: `demo/${series.slug}/${pageTwo.page_number}`,
        media_url: pageTwo.image_url,
        width: 4,
        height: 3,
        caption: `Peak panel from Chapter ${chapter.chapter_number}`,
        like_count: 8 + seriesIndex * 5,
        visibility: "public",
        created_at: new Date(Date.parse(created) - 1000 * 60 * 60 * 18).toISOString(),
      });
    }
  });
  return seeds;
}

export function loadLocalDemoMoments(): MomentRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DEMO_MOMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m) => m && typeof m.id === "string" && typeof m.media_url === "string")
      .map((m: any) => ({
        ...m,
        media_url: safeMomentUrl(m.media_url) || m.media_url,
        demo: true,
        own: m.own !== false,
      }));
  } catch {
    return [];
  }
}

function saveLocalDemoMoments(moments: MomentRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DEMO_MOMENTS_KEY,
      JSON.stringify(moments.slice(0, MAX_DEMO_MOMENTS))
    );
  } catch {
    // localStorage may be full if many data URLs were captured. Keep the newest.
    try {
      window.localStorage.setItem(
        DEMO_MOMENTS_KEY,
        JSON.stringify(moments.slice(0, 10))
      );
    } catch {}
  }
}

export function addLocalDemoMoment(moment: MomentRecord) {
  const next = [moment, ...loadLocalDemoMoments().filter((m) => m.id !== moment.id)];
  saveLocalDemoMoments(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("vnr-demo-moments-change"));
  }
  return moment;
}

export function removeLocalDemoMoment(id: string) {
  saveLocalDemoMoments(loadLocalDemoMoments().filter((m) => m.id !== id));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("vnr-demo-moments-change"));
  }
}

function mapMomentRow(row: any, currentUserId?: string | null): MomentRecord {
  const chapter = firstRelation(row.chapters);
  const series = firstRelation(row.series);
  const profile = firstRelation(row.profiles);
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    series_id: String(row.series_id),
    chapter_id: row.chapter_id ? String(row.chapter_id) : null,
    page_number: Number(row.page_number) || 1,
    page_offset: Math.max(0, Math.min(1, Number(row.page_offset ?? 0.5))),
    media_key: String(row.media_key || ""),
    media_url: safeMomentUrl(row.media_url),
    width: Math.max(1, Number(row.width) || 3),
    height: Math.max(1, Number(row.height) || 4),
    caption: row.caption ? String(row.caption) : null,
    like_count: Math.max(0, Number(row.like_count) || 0),
    visibility: row.visibility || "public",
    created_at: String(row.created_at || new Date().toISOString()),
    chapter_number: chapter?.chapter_number != null ? Number(chapter.chapter_number) : null,
    chapter_slug:
      (chapter && getCleanChapterSlug(chapter)) ||
      (chapter?.chapter_number != null ? `chapter-${chapter.chapter_number}` : null),
    series_slug: series?.slug ?? row.series_slug ?? null,
    series_title: series?.title ?? row.series_title ?? null,
    username: profile?.username ?? row.username ?? null,
    avatar_url: profile?.avatar_url ?? row.avatar_url ?? null,
    own: Boolean(currentUserId && row.user_id === currentUserId),
  };
}

async function attachProfiles(rows: any[], currentUserId?: string | null): Promise<MomentRecord[]> {
  const mapped = rows.map((row) => mapMomentRow(row, currentUserId));
  const ids = Array.from(
    new Set(mapped.map((m) => m.user_id).filter((id) => id && !id.startsWith("demo-")))
  );
  if (ids.length === 0 || !isSupabaseConfigured()) return mapped;
  try {
    const { data } = await supabase
      .from("profiles")
      .select("user_id,username,avatar_url")
      .in("user_id", ids);
    const byId = new Map((data || []).map((p: any) => [p.user_id, p]));
    return mapped.map((m) => {
      const profile = byId.get(m.user_id);
      return profile
        ? { ...m, username: profile.username || m.username, avatar_url: profile.avatar_url || m.avatar_url }
        : m;
    });
  } catch {
    return mapped;
  }
}

export async function fetchSeriesMoments(params: {
  seriesId: string;
  seriesSlug?: string;
  seriesTitle?: string;
  chapterId?: string | null;
  mineOnly?: boolean;
  userId?: string | null;
  sort?: MomentSort;
  limit?: number;
}): Promise<MomentRecord[]> {
  const { seriesId, seriesSlug, seriesTitle, chapterId, mineOnly, userId, sort = "newest" } = params;
  const limit = Math.min(100, Math.max(1, params.limit ?? 60));
  if (mineOnly && !userId) return [];

  if (!isSupabaseConfigured() || isDemoSeriesId(seriesId)) {
    const localForSeries = loadLocalDemoMoments().filter(
      (m) => m.series_id === seriesId || (seriesSlug && m.series_slug === seriesSlug)
    );
    let list = [...localForSeries, ...getDemoSeedMoments(seriesId)];
    if (seriesSlug || seriesTitle) {
      list = list.map((m) => ({
        ...m,
        series_slug: m.series_slug || seriesSlug || null,
        series_title: m.series_title || seriesTitle || null,
      }));
    }
    if (mineOnly) list = list.filter((m) => m.own || (userId && m.user_id === userId));
    if (chapterId) list = list.filter((m) => m.chapter_id === chapterId);
    list = list.sort((a, b) =>
      sort === "top"
        ? b.like_count - a.like_count || Date.parse(b.created_at) - Date.parse(a.created_at)
        : Date.parse(b.created_at) - Date.parse(a.created_at)
    );
    return list.slice(0, limit);
  }

  let query = supabase
    .from("moments")
    .select(
      "id,user_id,series_id,chapter_id,page_number,page_offset,media_key,media_url,width,height,caption,like_count,visibility,created_at,chapters(chapter_number,slug,title),series(slug,title)"
    )
    .eq("series_id", seriesId)
    .limit(limit);

  if (mineOnly && userId) {
    query = query.eq("user_id", userId);
  } else {
    query = query.eq("visibility", "public");
  }
  if (chapterId) query = query.eq("chapter_id", chapterId);
  if (sort === "top") {
    query = query.order("like_count", { ascending: false }).order("created_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message || "Couldn't load Moments.");
  return attachProfiles((data || []) as any[], userId);
}

export async function fetchUserMoments(params: {
  userId: string;
  currentUserId?: string | null;
  limit?: number;
  includePrivate?: boolean;
}): Promise<MomentRecord[]> {
  const { userId, currentUserId, includePrivate = false } = params;
  const limit = Math.min(100, Math.max(1, params.limit ?? 60));

  if (!isSupabaseConfigured() || userId.startsWith("demo")) {
    const list = [
      ...loadLocalDemoMoments().map((m) => ({ ...m, own: true })),
      ...getDemoSeedMoments(),
    ];
    return list.slice(0, limit);
  }

  let query = supabase
    .from("moments")
    .select(
      "id,user_id,series_id,chapter_id,page_number,page_offset,media_key,media_url,width,height,caption,like_count,visibility,created_at,chapters(chapter_number,slug,title),series(slug,title,id)"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (!includePrivate) query = query.eq("visibility", "public");

  const { data, error } = await query;
  if (error) throw new Error(error.message || "Couldn't load Moments.");
  return attachProfiles((data || []) as any[], currentUserId);
}

export async function fetchMomentById(momentId: string, currentUserId?: string | null): Promise<MomentRecord | null> {
  if (!momentId) return null;
  if (!isSupabaseConfigured() || momentId.startsWith("demo-moment-")) {
    const found = [...loadLocalDemoMoments(), ...getDemoSeedMoments()].find((m) => m.id === momentId);
    return found || null;
  }
  const { data, error } = await supabase
    .from("moments")
    .select(
      "id,user_id,series_id,chapter_id,page_number,page_offset,media_key,media_url,width,height,caption,like_count,visibility,created_at,chapters(chapter_number,slug,title),series(slug,title,id)"
    )
    .eq("id", momentId)
    .maybeSingle();
  if (error || !data) return null;
  return mapMomentRow(data, currentUserId);
}

export async function fetchMomentsByIds(
  ids: Array<string | null | undefined>
): Promise<Map<string, MomentRecord>> {
  const unique = Array.from(new Set((ids || []).filter((id): id is string => Boolean(id))));
  const map = new Map<string, MomentRecord>();
  if (unique.length === 0) return map;

  if (!isSupabaseConfigured()) {
    const all = [...loadLocalDemoMoments(), ...getDemoSeedMoments()];
    for (const m of all) {
      if (unique.includes(m.id)) map.set(m.id, m);
    }
    return map;
  }

  const liveIds = unique.filter((id) => !id.startsWith("demo-moment-"));
  if (liveIds.length > 0) {
    try {
      const { data, error } = await supabase
        .from("moments")
        .select(
          "id,user_id,series_id,chapter_id,page_number,page_offset,media_key,media_url,width,height,caption,like_count,visibility,created_at,chapters(chapter_number,slug,title),series(slug,title,id)"
        )
        .in("id", liveIds);
      if (!error && data) {
        for (const row of data as any[]) {
          const moment = mapMomentRow(row, null);
          map.set(moment.id, moment);
        }
      }
    } catch {
      // Moments table may not be migrated yet; comment chips stay hidden.
    }
  }
  return map;
}

export interface SeriesMomentsStats {
  moments: number;
  readers: number;
  chapters: number;
}

function countFromMomentList(list: MomentRecord[]): SeriesMomentsStats {
  return {
    moments: list.length,
    readers: new Set(list.map((m) => m.user_id || m.username || "reader")).size,
    chapters: new Set(
      list.map((m) =>
        m.chapter_id || (m.chapter_number != null ? `ch:${m.chapter_number}` : null)
      ).filter(Boolean)
    ).size,
  };
}

/**
 * Counts for a series Moments header. Uses the aggregate RPC when Supabase
 * is live (and falls back to the loaded list if the RPC is not applied yet).
 */
export async function getSeriesMomentsStats(params: {
  seriesId: string;
  seriesSlug?: string;
  seriesTitle?: string;
}): Promise<SeriesMomentsStats> {
  const { seriesId } = params;
  if (!isSupabaseConfigured() || isDemoSeriesId(seriesId)) {
    const list = await fetchSeriesMoments({
      seriesId,
      seriesSlug: params.seriesSlug,
      seriesTitle: params.seriesTitle,
      limit: 100,
    });
    return countFromMomentList(list);
  }
  try {
    const { data, error } = await (supabase as any).rpc("get_series_moments_stats", {
      _series_id: seriesId,
    });
    const row = Array.isArray(data) ? data[0] : data;
    if (!error && row) {
      return {
        moments: Number(row.moment_count) || 0,
        readers: Number(row.reader_count) || 0,
        chapters: Number(row.chapter_count) || 0,
      };
    }
  } catch {
    // Fall back to the loaded list below.
  }
  const list = await fetchSeriesMoments({ seriesId, limit: 100 });
  return countFromMomentList(list);
}

export async function reportMoment(
  momentId: string,
  userId: string,
  reason?: string
): Promise<void> {
  if (!userId) throw new Error("Sign in to report Moments");
  if (!momentId) return;
  if (!isSupabaseConfigured() || momentId.startsWith("demo-moment-")) {
    throw new Error("Reports are unavailable in demo mode");
  }
  const { error } = await (supabase.from("reports") as any).insert({
    user_id: userId,
    target_type: "moment",
    target_id: momentId,
    reason: (reason || "Reported Moment from gallery").slice(0, 1000),
  });
  if (error) throw new Error(error.message || "Could not report this Moment");
}

export async function deleteMoment(moment: MomentRecord): Promise<void> {
  if (isDemoMoment(moment) || !isSupabaseConfigured()) {
    removeLocalDemoMoment(moment.id);
    return;
  }
  const { error } = await supabase.from("moments").delete().eq("id", moment.id);
  if (error) throw new Error(error.message || "Couldn't delete Moment.");
}

async function imageBlobFromUrl(url: string): Promise<Blob> {
  let requestUrl: string;
  if (url.startsWith("/") && !url.startsWith("//")) {
    requestUrl = url;
  } else {
    // `img.currentSrc` returns an absolute URL. Same-origin assets (demo
    // images, R2 media) must be fetched directly instead of through the
    // SSRF-guarded proxy, which rejects local/private hosts.
    try {
      const parsed = new URL(url, window.location.origin);
      requestUrl =
        parsed.origin === window.location.origin
          ? `${parsed.pathname}${parsed.search}`
          : `/api/proxy/image?url=${encodeURIComponent(url)}`;
    } catch {
      requestUrl = `/api/proxy/image?url=${encodeURIComponent(url)}`;
    }
  }
  const res = await fetch(requestUrl, { credentials: "same-origin" });
  if (!res.ok) throw new Error("Could not read the page image");
  return await res.blob();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode the page image"));
    img.src = src;
  });
}

/**
 * Crops a panel-like 3:4 (or source-bounded) image around the long-press
 * position. Works for both same-origin demo assets and remote chapter pages
 * routed through the SSRF-guarded image proxy.
 */
export async function captureMomentImage(
  imageUrl: string,
  offsetRatio: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const sourceBlob = await imageBlobFromUrl(imageUrl);
  const objectUrl = URL.createObjectURL(sourceBlob);
  try {
    const img = await loadImage(objectUrl);
    const naturalWidth = img.naturalWidth || 1200;
    const naturalHeight = img.naturalHeight || 1600;
    const offset = Math.max(0, Math.min(1, Number.isFinite(offsetRatio) ? offsetRatio : 0.5));

    // Capture a panel around the anchor. Wide pages use their full width;
    // tall webtoon strips use roughly a 3:4 crop centered on the press point.
    const cropWidth = naturalWidth;
    const cropHeight = Math.min(
      naturalHeight,
      Math.max(Math.round(naturalWidth * 1.12), Math.round(naturalHeight * 0.24))
    );
    const cropY = Math.max(
      0,
      Math.min(naturalHeight - cropHeight, Math.round(offset * naturalHeight - cropHeight / 2))
    );
    const cropX = 0;

    const scale = Math.min(1, 720 / cropWidth);
    const outWidth = Math.max(1, Math.round(cropWidth * scale));
    const outHeight = Math.max(1, Math.round(cropHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available in this browser");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      img,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      outWidth,
      outHeight
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", 0.9)
    );
    if (!blob) {
      const jpeg = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9)
      );
      if (!jpeg) throw new Error("Could not capture this panel");
      return { blob: jpeg, width: outWidth, height: outHeight };
    }
    return { blob, width: outWidth, height: outHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface CaptureMomentInput {
  imageUrl: string;
  offsetRatio: number;
  seriesId: string;
  seriesSlug: string;
  seriesTitle: string;
  chapterId: string;
  chapterNumber: number;
  chapterSlug: string;
  pageNumber: number;
  userId: string;
  caption?: string;
  /** Optional already-cropped blob from the reader preview so it isn't encoded twice. */
  captured?: { blob: Blob; width: number; height: number };
}

export interface CaptureMomentResult {
  moment: MomentRecord;
  demo: boolean;
}

export async function createMomentFromPageCapture(
  input: CaptureMomentInput
): Promise<CaptureMomentResult> {
  if (!input.userId) throw new Error("Sign in to capture Moments");
  const captured =
    input.captured || (await captureMomentImage(input.imageUrl, input.offsetRatio));
  const caption = (input.caption || "").trim().slice(0, 280) || null;
  const demo = !isSupabaseConfigured() || isDemoSeriesId(input.seriesId);

  if (demo) {
    let dataUrl = "";
    try {
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not save capture"));
        reader.readAsDataURL(captured.blob);
      });
    } catch {
      dataUrl = input.imageUrl;
    }
    const moment: MomentRecord = {
      id: `demo-moment-capture-${crypto.randomUUID().slice(0, 8)}`,
      demo: true,
      own: true,
      user_id: "demo-user-vnrbl0",
      username: "You",
      series_id: input.seriesId,
      series_slug: input.seriesSlug,
      series_title: input.seriesTitle,
      chapter_id: input.chapterId,
      chapter_number: input.chapterNumber,
      chapter_slug: input.chapterSlug,
      page_number: input.pageNumber,
      page_offset: input.offsetRatio,
      media_key: `demo/local/${crypto.randomUUID().slice(0, 8)}`,
      media_url: dataUrl,
      width: captured.width,
      height: captured.height,
      caption,
      like_count: 0,
      visibility: "public",
      created_at: new Date().toISOString(),
    };
    addLocalDemoMoment(moment);
    return { moment, demo: true };
  }

  const file =
    captured.blob instanceof File
      ? captured.blob
      : new File([captured.blob], "moment.webp", { type: captured.blob.type || "image/webp" });
  const uploaded = await uploadMediaFile(file, { prefix: "moments", filename: "moment.webp" });
  const row = {
    user_id: input.userId,
    series_id: input.seriesId,
    chapter_id: input.chapterId,
    page_number: Math.max(1, Math.floor(input.pageNumber)),
    page_offset: Math.max(0, Math.min(1, input.offsetRatio)),
    media_key: uploaded.key,
    media_url: uploaded.url,
    width: captured.width,
    height: captured.height,
    caption,
    visibility: "public",
  };
  const { data, error } = await supabase.from("moments").insert(row).select("*").single();
  if (error || !data) {
    throw new Error(error?.message || "Could not save this Moment");
  }
  return {
    moment: {
      ...(data as any),
      series_slug: input.seriesSlug,
      series_title: input.seriesTitle,
      chapter_number: input.chapterNumber,
      chapter_slug: input.chapterSlug,
      username: "You",
      own: true,
    },
    demo: false,
  };
}

export interface GlobalMomentsParams {
  scope: "all" | "mine" | "others";
  currentUserId?: string | null;
  sort?: MomentSort;
  page?: number;
  limit?: number;
}

/**
 * Paginated Moments feed used by the profile Moments page.
 * Demo mode blends local captures with deterministic demo seeds.
 */
export async function fetchGlobalMoments(
  params: GlobalMomentsParams
): Promise<{ items: MomentRecord[]; hasMore: boolean; total: number }> {
  const { scope, currentUserId, sort = "newest" } = params;
  const limit = Math.min(60, Math.max(1, params.limit ?? 24));
  const page = Math.max(0, Math.floor(params.page ?? 0));
  const offset = page * limit;

  if (!isSupabaseConfigured()) {
    const local = loadLocalDemoMoments().map((m) => ({
      ...m,
      own: true,
      username: m.username && m.username !== "You" ? m.username : "You",
    }));
    const seeds = getDemoSeedMoments().map((m) => ({ ...m, own: false }));
    let list = [...local, ...seeds];
    if (scope === "mine") list = list.filter((m) => m.own);
    if (scope === "others") list = list.filter((m) => !m.own);
    list.sort((a, b) =>
      sort === "top"
        ? b.like_count - a.like_count || Date.parse(b.created_at) - Date.parse(a.created_at)
        : Date.parse(b.created_at) - Date.parse(a.created_at)
    );
    const items = list.slice(offset, offset + limit);
    return { items, hasMore: offset + limit < list.length, total: list.length };
  }

  let query = supabase
    .from("moments")
    .select(
      "id,user_id,series_id,chapter_id,page_number,page_offset,media_key,media_url,width,height,caption,like_count,visibility,created_at,chapters(chapter_number,slug,title),series(slug,title,id)",
      { count: "exact" }
    );

  if (scope === "mine") {
    if (!currentUserId) return { items: [], hasMore: false, total: 0 };
    query = query.eq("user_id", currentUserId);
  } else if (scope === "others") {
    if (currentUserId) query = query.neq("user_id", currentUserId);
    query = query.eq("visibility", "public");
  } else if (currentUserId) {
    query = query.or(`visibility.eq.public,user_id.eq.${currentUserId}`);
  } else {
    query = query.eq("visibility", "public");
  }

  if (sort === "top") {
    query = query
      .order("like_count", { ascending: false })
      .order("created_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data, error, count } = await query.range(offset, offset + limit - 1);
  if (error) throw new Error(error.message || "Couldn't load your Moments");
  const items = await attachProfiles((data || []) as any[], currentUserId);
  const total = typeof count === "number" ? count : offset + items.length;
  return { items, hasMore: items.length === limit && offset + items.length < total, total };
}

export async function setMomentLike(
  momentId: string,
  userId: string,
  liked: boolean
): Promise<void> {
  if (!momentId || !userId) return;
  if (!isSupabaseConfigured() || momentId.startsWith("demo-moment-")) return;
  if (liked) {
    const { error } = await supabase
      .from("moment_likes")
      .insert({ moment_id: momentId, user_id: userId });
    if (error && error.code !== "23505") throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("moment_likes")
      .delete()
      .eq("moment_id", momentId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
}

export function subscribeToDemoMoments(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: StorageEvent) => {
    if (!e.key || e.key === DEMO_MOMENTS_KEY) callback();
  };
  window.addEventListener("storage", handler);
  window.addEventListener("vnr-demo-moments-change", callback as EventListener);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener("vnr-demo-moments-change", callback as EventListener);
  };
}
