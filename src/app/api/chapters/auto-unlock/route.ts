import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";

export async function POST() {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    );

    const nowIso = new Date().toISOString();
    const { data: unlocked, error } = await supabaseAdmin
      .from("chapters")
      .update({ status: "published", scheduled_at: null })
      .eq("status", "scheduled")
      .lte("scheduled_at", nowIso)
      .select("id, chapter_number, series_id");

    if (error) {
      console.error("auto-unlock error:", error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    // Purge ISR pages + tagged data cache for every series that got a new
    // chapter published, so readers see it immediately instead of waiting
    // for the ISR TTL.
    if (unlocked && unlocked.length > 0) {
      try {
        const seriesIds = Array.from(
          new Set(unlocked.map((c: any) => c.series_id).filter(Boolean))
        );
        if (seriesIds.length > 0) {
          const { data: seriesRows } = await supabaseAdmin
            .from("series")
            .select("slug")
            .in("id", seriesIds);
          for (const row of seriesRows ?? []) {
            const slug = (row as any)?.slug;
            if (slug) {
              revalidateTag(`series:${slug}`);
              revalidateTag(`series-chapters:${slug}`);
            }
          }
        }
      } catch (revalidateErr) {
        // Never fail the publish because cache purging had an issue.
        console.error("auto-unlock revalidate error:", revalidateErr);
      }
    }

    return NextResponse.json({
      success: true,
      unlockedCount: unlocked?.length || 0,
      unlocked,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return POST();
}
