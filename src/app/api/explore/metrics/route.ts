import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const dynamic = "force-dynamic";

/**
 * Aggregated public series engagement metrics powering atsu.moe/explore curated sorts:
 * - `Most Bookmarked` (`user_library` + `bookmarks`)
 * - `Most Talked About` (`comments` + `ratings`)
 * - `Most Polarizing` (rating standard deviation / variance from `ratings`)
 *
 * Exposes strictly aggregate per-series numeric counters (zero user IDs or private rows).
 */
export async function GET() {
  try {
    const [libRes, bmRes, commentsRes, ratingsRes] = await Promise.all([
      supabaseAdmin.from("user_library").select("series_id").limit(5000),
      supabaseAdmin.from("bookmarks").select("series_id").limit(5000),
      supabaseAdmin.from("comments").select("series_id").not("series_id", "is", null).limit(5000),
      supabaseAdmin.from("ratings").select("series_id, rating").limit(5000),
    ]);

    const bookmarksBySeries: Record<string, number> = {};
    const talkCountBySeries: Record<string, number> = {};
    const ratingBuckets = new Map<string, number[]>();

    for (const r of libRes.data || []) {
      if (r.series_id) {
        bookmarksBySeries[r.series_id] = (bookmarksBySeries[r.series_id] || 0) + 1;
      }
    }
    for (const r of bmRes.data || []) {
      if (r.series_id) {
        bookmarksBySeries[r.series_id] = (bookmarksBySeries[r.series_id] || 0) + 1;
      }
    }
    for (const r of commentsRes.data || []) {
      if (r.series_id) {
        talkCountBySeries[r.series_id] = (talkCountBySeries[r.series_id] || 0) + 1;
      }
    }
    for (const r of ratingsRes.data || []) {
      if (!r.series_id) continue;
      talkCountBySeries[r.series_id] = (talkCountBySeries[r.series_id] || 0) + 1;
      const num = Number(r.rating);
      if (Number.isFinite(num)) {
        const list = ratingBuckets.get(r.series_id) || [];
        list.push(num);
        ratingBuckets.set(r.series_id, list);
      }
    }

    const ratingVarianceBySeries: Record<string, number> = {};
    ratingBuckets.forEach((vals, seriesId) => {
      if (vals.length < 2) {
        ratingVarianceBySeries[seriesId] = 0;
        return;
      }
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const variance = vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / vals.length;
      ratingVarianceBySeries[seriesId] = Number(variance.toFixed(3));
    });

    return NextResponse.json(
      {
        bookmarksBySeries,
        talkCountBySeries,
        ratingVarianceBySeries,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        bookmarksBySeries: {},
        talkCountBySeries: {},
        ratingVarianceBySeries: {},
      },
      { status: 200 }
    );
  }
}
