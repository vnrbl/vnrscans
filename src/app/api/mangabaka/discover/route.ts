import { NextRequest, NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { loadAllSeriesCmsMetaMap } from "@/lib/admin/server-service";
import {
  getMangaBakaHiddenGems,
  getMangaBakaMixRecommendations,
  getMangaBakaReadersAlsoLike,
  getMangaBakaRising,
  getMangaBakaSeriesFull,
  matchMangaBakaSeries,
  pickMangaBakaPrimaryTitle,
  resolveMangaBakaCoverUrl,
  type MangaBakaSeriesRecord,
} from "@/lib/mangabaka";

export const dynamic = "force-dynamic";

const PUBLIC_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=7200",
};

function normKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, "");
}

export interface DiscoverCardItem {
  mangabakaId: number;
  title: string;
  type: string;
  status: string;
  rating10: string | null;
  coverUrl: string | null;
  fallbackCoverUrl?: string | null;
  canonicalUrl: string;
  sharedUsers?: number | null;
  hostedOnSite: boolean;
  localSlug: string | null;
  localSeriesId: string | null;
}

async function loadLocalCatalogIndex() {
  if (!isSupabaseConfigured()) {
    return {
      seeds: [] as Array<{ slug: string; title: string; coverUrl: string | null; type: string; mangabakaId: number | null }>,
      byTitle: new Map<string, any>(),
      byMbId: new Map<number, any>(),
      bySlug: new Map<string, any>(),
    };
  }

  const [{ data: rows }, cmsMap] = await Promise.all([
    supabase
      .from("series")
      .select("id, slug, title, alternative_titles, cover_url, type, status, rating_average, view_count")
      .eq("is_hidden", false)
      .order("view_count", { ascending: false })
      .limit(120),
    loadAllSeriesCmsMetaMap().catch(() => ({} as Record<string, any>)),
  ]);

  const byTitle = new Map<string, any>();
  const byMbId = new Map<number, any>();
  const bySlug = new Map<string, any>();
  const seeds: Array<{
    slug: string;
    title: string;
    coverUrl: string | null;
    type: string;
    mangabakaId: number | null;
  }> = [];

  for (const s of rows || []) {
    const meta: any = (cmsMap as any)[s.id] || {};
    const mbId = Number(meta.mangabaka_id || 0) > 0 ? Number(meta.mangabaka_id) : null;
    const enriched = { ...s, mangabakaId: mbId, cmsMeta: meta };
    bySlug.set(s.slug, enriched);
    if (mbId) byMbId.set(mbId, enriched);
    const tk = normKey(s.title || "");
    if (tk) byTitle.set(tk, enriched);
    if (s.alternative_titles) {
      for (const alt of String(s.alternative_titles).split(/[|,/;\n]+/)) {
        const ak = normKey(alt);
        if (ak.length >= 3 && !byTitle.has(ak)) byTitle.set(ak, enriched);
      }
    }
    seeds.push({
      slug: s.slug,
      title: s.title,
      coverUrl: s.cover_url,
      type: s.type,
      mangabakaId: mbId,
    });
  }

  return { seeds, byTitle, byMbId, bySlug };
}

function mapMbToDiscoverCard(
  rec: MangaBakaSeriesRecord,
  index: Awaited<ReturnType<typeof loadLocalCatalogIndex>>,
  sharedUsers?: number | null
): DiscoverCardItem {
  const title = pickMangaBakaPrimaryTitle(rec);
  let local = index.byMbId.get(Number(rec.id)) || index.byTitle.get(normKey(title)) || null;
  if (!local && Array.isArray(rec.titles)) {
    for (const t of rec.titles) {
      if (t?.title) {
        const hit = index.byTitle.get(normKey(t.title));
        if (hit) {
          local = hit;
          break;
        }
      }
    }
  }

  const rawRating = Number(rec.rating || 0);
  const rating10 =
    rawRating > 0
      ? (rawRating > 10 ? rawRating / 10 : rawRating).toFixed(1)
      : local?.rating_average && Number(local.rating_average) > 0
        ? (Number(local.rating_average) <= 5
            ? Number(local.rating_average) * 2
            : Number(local.rating_average)
          ).toFixed(1)
        : null;

  const mbCoverUrl = resolveMangaBakaCoverUrl(rec.cover, 360, "jpg");

  return {
    mangabakaId: Number(rec.id),
    title: local?.title || title,
    type: String(local?.type || rec.type || "manhwa"),
    status: String(local?.status || rec.status || "ongoing"),
    rating10,
    coverUrl: local?.cover_url || mbCoverUrl,
    fallbackCoverUrl: mbCoverUrl,
    canonicalUrl:
      rec.canonical_url && rec.canonical_url.startsWith("https://mangabaka.org/")
        ? rec.canonical_url
        : `https://mangabaka.org/manga/${rec.id}`,
    sharedUsers: sharedUsers ?? null,
    hostedOnSite: Boolean(local),
    localSlug: local?.slug ?? null,
    localSeriesId: local?.id ?? null,
  };
}

export async function GET(req: NextRequest) {
  const mode = (req.nextUrl.searchParams.get("mode") || "overview").toLowerCase();

  try {
    const index = await loadLocalCatalogIndex();

    if (mode === "series") {
      const slug = (req.nextUrl.searchParams.get("slug") || "").trim();
      const titleParam = (req.nextUrl.searchParams.get("title") || "").trim();
      const localSeries = slug ? index.bySlug.get(slug) : null;
      const lookupTitle = titleParam || localSeries?.title || slug.replace(/-/g, " ");

      let mbId: number | null = localSeries?.mangabakaId ?? null;
      let fullRecord: MangaBakaSeriesRecord | null = null;

      if (mbId) {
        fullRecord = await getMangaBakaSeriesFull(mbId);
      } else if (lookupTitle) {
        const matches = await matchMangaBakaSeries(lookupTitle, 2);
        if (matches[0]?.id) {
          mbId = Number(matches[0].id);
          fullRecord = await getMangaBakaSeriesFull(mbId);
        }
      }

      if (!mbId) {
        return NextResponse.json(
          { found: false, anime: null, readersAlsoLike: [] },
          { headers: PUBLIC_CACHE_HEADERS }
        );
      }

      const alsoRaw = await getMangaBakaReadersAlsoLike(mbId, 12);
      const cards = alsoRaw
        .filter((r) => r?.series?.id && Number(r.series.id) !== mbId)
        .map((r) => mapMbToDiscoverCard(r.series, index, r.shared_users))
        .filter((c) => c.localSlug !== slug)
        .sort((a, b) => Number(b.hostedOnSite) - Number(a.hostedOnSite));

      return NextResponse.json(
        {
          found: true,
          mangabakaId: mbId,
          canonicalUrl:
            fullRecord?.canonical_url || `https://mangabaka.org/manga/${mbId}`,
          anime: fullRecord?.anime ?? localSeries?.cmsMeta?.anime ?? null,
          totalChapters: fullRecord?.total_chapters ?? null,
          finalVolume: fullRecord?.final_volume ?? null,
          readersAlsoLike: cards.slice(0, 8),
        },
        { headers: PUBLIC_CACHE_HEADERS }
      );
    }

    if (mode === "mix") {
      const rawSeeds = (req.nextUrl.searchParams.get("seeds") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);

      const seedMbIds: number[] = [];
      const seedSlugsSet = new Set(rawSeeds);

      await Promise.all(
        rawSeeds.map(async (slugOrTitle) => {
          const local = index.bySlug.get(slugOrTitle);
          if (local?.mangabakaId) {
            seedMbIds.push(local.mangabakaId);
            return;
          }
          const q = local?.title || slugOrTitle.replace(/-/g, " ");
          const matches = await matchMangaBakaSeries(q, 1);
          if (matches[0]?.id) {
            seedMbIds.push(Number(matches[0].id));
          }
        })
      );

      const uniqueSeeds = Array.from(new Set(seedMbIds));
      const mixRaw = await getMangaBakaMixRecommendations(uniqueSeeds, 18);
      const items = mixRaw
        .map((rec) => mapMbToDiscoverCard(rec, index))
        .filter((item) => !item.localSlug || !seedSlugsSet.has(item.localSlug))
        .sort((a, b) => Number(b.hostedOnSite) - Number(a.hostedOnSite));

      return NextResponse.json(
        {
          seedCount: uniqueSeeds.length,
          items: items.slice(0, 12),
        },
        { headers: PUBLIC_CACHE_HEADERS }
      );
    }

    // Default: mode === "overview" (Rising + Hidden Gems + Catalog Seeds)
    const [risingRaw, gemsRaw] = await Promise.all([
      getMangaBakaRising(7, 18),
      getMangaBakaHiddenGems(18),
    ]);

    const rising = risingRaw
      .map((r) => mapMbToDiscoverCard(r, index))
      .sort((a, b) => Number(b.hostedOnSite) - Number(a.hostedOnSite))
      .slice(0, 12);

    const hiddenGems = gemsRaw
      .map((r) => mapMbToDiscoverCard(r, index))
      .sort((a, b) => Number(b.hostedOnSite) - Number(a.hostedOnSite))
      .slice(0, 12);

    return NextResponse.json(
      {
        catalogSeeds: index.seeds.slice(0, 24),
        rising,
        hiddenGems,
      },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        catalogSeeds: [],
        rising: [],
        hiddenGems: [],
        items: [],
        readersAlsoLike: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
