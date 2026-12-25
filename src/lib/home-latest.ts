import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { getDemoHomeInitialData } from "@/data/demo-catalog";
import { runWithServerCache } from "@/lib/catalog-cache";

/** Number of series sent with the initial /home HTML. */
export const INITIAL_LATEST_UPDATES_LIMIT = 48;
/** Full catalog size fetched only when the reader clicks "Load More". */
export const FULL_LATEST_UPDATES_LIMIT = 1000;

export type LatestUpdateSeries = {
  id: string;
  slug: string;
  title: string;
  cover_url: string | null;
  type: string;
  recent_chapters: Array<{
    id: string;
    slug: string;
    chapter_number: number;
    title: string | null;
    created_at: string;
    scheduled_at?: string | null;
    status?: string | null;
  }>;
};

/**
 * Server-side fetch for the /home "Latest Updates" list.
 * `limit` is clamped to [1, FULL_LATEST_UPDATES_LIMIT].
 * Throws when Supabase is configured but a query fails, so callers can fall back.
 */
async function loadLatestUpdatesUncached(safeLimit: number): Promise<LatestUpdateSeries[]> {
  if (!isSupabaseConfigured()) {
    return (getDemoHomeInitialData().latestUpdates ?? []) as LatestUpdateSeries[];
  }

  const isFull = safeLimit >= FULL_LATEST_UPDATES_LIMIT;
  const [rpcRes, allSeriesRes] = await Promise.all([
    supabase.rpc("get_series_with_latest_chapters", {
      limit_count: isFull ? FULL_LATEST_UPDATES_LIMIT : safeLimit,
    }),
    isFull
      ? supabase.from("series").select("id,slug,title,cover_url,type,updated_at").order("title")
      : supabase
          .from("series")
          .select("id,slug,title,cover_url,type,updated_at")
          .order("updated_at", { ascending: false })
          .limit(safeLimit),
  ]);
  if (rpcRes.error) throw rpcRes.error;

  const rpcMap = new Map((rpcRes.data ?? []).map((s: any) => [s.id, s]));
  const fullSeriesList = (allSeriesRes.data ?? []).map((s: any) => {
    const existing = rpcMap.get(s.id);
    if (existing) {
      // Pick the newest timestamp between the DB record and the visible chapter cards.
      const chTimestamps = (existing.recent_chapters ?? [])
        .map((c: any) => new Date(c.created_at || 0).getTime())
        .filter((t: number) => !isNaN(t) && t > 0);
      const dbTimestamp = existing.latest_chapter_created_at
        ? new Date(existing.latest_chapter_created_at).getTime()
        : 0;
      const bestTimestamp = Math.max(dbTimestamp, ...chTimestamps);
      const bestDateStr =
        bestTimestamp > 0 ? new Date(bestTimestamp).toISOString() : existing.latest_chapter_created_at;

      return {
        ...existing,
        latest_chapter_created_at: bestDateStr,
      };
    }
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      cover_url: s.cover_url,
      type: s.type,
      latest_chapter_created_at: s.updated_at,
      recent_chapters: [],
    };
  });

  fullSeriesList.sort(
    (a: any, b: any) =>
      new Date(b.latest_chapter_created_at || 0).getTime() -
      new Date(a.latest_chapter_created_at || 0).getTime()
  );

  return fullSeriesList.slice(0, safeLimit).map((series: any) => ({
    id: series.id,
    slug: series.slug,
    title: series.title,
    cover_url: series.cover_url,
    type: series.type,
    recent_chapters: (series.recent_chapters ?? []).map((ch: any) => ({
      id: ch.id,
      slug: ch.slug,
      chapter_number: Number(ch.chapter_number),
      title: ch.title,
      created_at: ch.created_at,
      scheduled_at: ch.scheduled_at || null,
      status:
        ch.status ||
        (ch.scheduled_at && new Date(ch.scheduled_at) > new Date() ? "scheduled" : "published"),
    })),
  }));
}

export async function getLatestUpdates(limit: number): Promise<LatestUpdateSeries[]> {
  const safeLimit = Math.min(
    Math.max(Math.trunc(limit) || INITIAL_LATEST_UPDATES_LIMIT, 1),
    FULL_LATEST_UPDATES_LIMIT
  );

  return runWithServerCache(
    () => loadLatestUpdatesUncached(safeLimit),
    ["home-latest-updates-v2", String(safeLimit)],
    {
      revalidate: 60,
      tags: ["home", "catalog", "series", "chapters"],
    }
  );
}
