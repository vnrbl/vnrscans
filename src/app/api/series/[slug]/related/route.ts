import { NextRequest, NextResponse } from "next/server";
import { getRelatedSeriesCached, getSeriesBySlugCached } from "@/lib/catalog-cache";
import { NO_STORE_HEADERS } from "@/lib/security";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const cleanSlug = decodeURIComponent(slug || "").trim();
    if (!cleanSlug) {
      return NextResponse.json({ items: [] }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const limitParam = Number(req.nextUrl.searchParams.get("limit") || "6");
    const limit = Number.isFinite(limitParam)
      ? Math.max(1, Math.min(12, Math.floor(limitParam)))
      : 6;

    const series = await getSeriesBySlugCached(cleanSlug);
    if (!series?.id) {
      return NextResponse.json({ items: [] }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const items = await getRelatedSeriesCached(series, limit);

    return NextResponse.json(
      { seriesSlug: series.slug, items },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          Vary: "Accept-Encoding",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { items: [], error: "Failed to load related series" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
