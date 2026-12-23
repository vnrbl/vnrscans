import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import {
  NO_STORE_HEADERS,
  isAllowedRequestOrigin,
  timingSafeEqualStr,
  verifySupabaseStaffRequest,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const PUBLIC_THROTTLE_MS = 30_000;
let lastPublicUnlockAt = 0;

/**
 * Only POST is permitted — state-changing GET requests are intentionally disallowed.
 * Callers with a valid CRON_SECRET Bearer token or staff JWT execute immediately;
 * trusted same-origin browser countdown triggers are throttled globally.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
    const cronSecret = (process.env.CRON_SECRET || "").trim();

    let authorized = false;

    if (cronSecret.length >= 16 && bearer && timingSafeEqualStr(bearer, cronSecret)) {
      authorized = true;
    }

    if (!authorized && bearer) {
      const staff = await verifySupabaseStaffRequest(req, ["admin", "moderator", "uploader"]);
      if (staff.ok) authorized = true;
    }

    if (!authorized) {
      if (!isAllowedRequestOrigin(req)) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }
      const now = Date.now();
      if (now - lastPublicUnlockAt < PUBLIC_THROTTLE_MS) {
        return NextResponse.json(
          { success: true, unlockedCount: 0, throttled: true },
          { headers: NO_STORE_HEADERS }
        );
      }
      lastPublicUnlockAt = now;
    }

    const supabaseUrl = (
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      ""
    ).trim();
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { success: false, error: "Server credentials unavailable" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const nowIso = new Date().toISOString();
    const { data: unlocked, error } = await supabaseAdmin
      .from("chapters")
      .update({ status: "published", scheduled_at: null })
      .eq("status", "scheduled")
      .lte("scheduled_at", nowIso)
      .select("series_id");

    if (error) {
      console.error("auto-unlock error:", error.message);
      return NextResponse.json(
        { success: false, error: "Failed to process scheduled chapters" },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    if (unlocked && unlocked.length > 0) {
      try {
        const seriesIds = Array.from(
          new Set(unlocked.map((c: { series_id?: string }) => c.series_id).filter(Boolean))
        );
        if (seriesIds.length > 0) {
          const { data: seriesRows } = await supabaseAdmin
            .from("series")
            .select("slug")
            .in("id", seriesIds);
          for (const row of seriesRows ?? []) {
            const slug = (row as { slug?: string })?.slug;
            if (slug) {
              revalidateTag(`series:${slug}`);
              revalidateTag(`series-chapters:${slug}`);
            }
          }
        }
      } catch (revalidateErr) {
        console.error(
          "auto-unlock revalidate error:",
          revalidateErr instanceof Error ? revalidateErr.message : "unknown"
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        unlockedCount: unlocked?.length || 0,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("auto-unlock exception:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { success: false, error: "Internal error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
