import { NextRequest, NextResponse } from "next/server";
import { getOrFetchSeriesCharacters } from "@/lib/character-fetcher";
import { fetchSeriesBySlug } from "@/lib/series-slug";
import { verifySupabaseStaffRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,120}$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const normalizedSlug = (slug || "").trim().toLowerCase();
    if (!normalizedSlug || !SLUG_RE.test(normalizedSlug)) {
      return NextResponse.json({ error: "Invalid series slug" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const wantsForce = searchParams.get("force") === "true";

    // Only staff may bypass cache and trigger fresh external Fandom/AniList fetches
    let force = false;
    if (wantsForce) {
      const auth = await verifySupabaseStaffRequest(request, ["admin", "moderator", "uploader"]);
      force = auth.ok;
    }

    const rawTitle = searchParams.get("title");
    let title = rawTitle ? rawTitle.trim().slice(0, 150) : null;

    if (!title) {
      const series = await fetchSeriesBySlug(normalizedSlug, "title");
      title = series?.title || normalizedSlug.replace(/-/g, " ");
    }

    const effectiveTitle: string = (title || normalizedSlug.replace(/-/g, " ")).slice(0, 150);
    const characters = await getOrFetchSeriesCharacters(effectiveTitle, normalizedSlug, force);

    return NextResponse.json(
      {
        characters,
        total: characters.length,
        seriesSlug: normalizedSlug,
        seriesTitle: effectiveTitle,
      },
      {
        headers: {
          "Cache-Control": force
            ? "no-store, private"
            : "public, s-maxage=300, stale-while-revalidate=3600",
        },
      }
    );
  } catch (err) {
    console.error("[api/series/characters] Error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to load series characters" },
      { status: 500 }
    );
  }
}
