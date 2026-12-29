import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { analyzeChapterManifest } from "@/lib/chapter-integrity";
import { resolveChapterImageUrl } from "@/lib/chapter-utils";
import { NO_STORE_HEADERS, verifySupabaseStaffRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

const PRIVATE_READER_HEADERS = {
  ...NO_STORE_HEADERS,
  Vary: "Authorization, Cookie",
};

/**
 * Permission-checked reader payload endpoint for private/scheduled/draft chapters.
 *
 * Security & Cache Isolation invariants:
 * - Always returns `Cache-Control: private, no-store, no-cache, must-revalidate` + `Vary: Authorization, Cookie`
 *   so private, hidden-series, draft, or early-hold chapters can NEVER leak through CDN caches.
 * - Regular visitors receive 403/404 for drafts, hidden series, and future-scheduled chapters.
 * - Verified staff (`admin`, `moderator`, `uploader`) receive the canonical DB manifest + readiness status.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json(
      { error: "Invalid chapter identifier." },
      { status: 400, headers: PRIVATE_READER_HEADERS }
    );
  }

  const { data: chapter, error: chErr } = await (supabaseAdmin.from("chapters") as any)
    .select(
      "id, series_id, slug, chapter_number, title, chapter_type, novel_content, status, scheduled_at, scanlation_group, is_sample, manifest_status, series:series_id(id, slug, title, type, cover_url, is_hidden)"
    )
    .eq("id", id)
    .maybeSingle();

  if (chErr || !chapter || !chapter.series) {
    return NextResponse.json(
      { error: "Chapter not found." },
      { status: 404, headers: PRIVATE_READER_HEADERS }
    );
  }

  const nowMs = Date.now();
  const isFutureScheduled =
    chapter.status === "scheduled" &&
    chapter.scheduled_at &&
    new Date(chapter.scheduled_at).getTime() > nowMs;
  const isHiddenSeries = Boolean(chapter.series?.is_hidden);
  const isDraft = chapter.status === "draft";
  const requiresStaffPermission = isDraft || isHiddenSeries || isFutureScheduled;

  let staffVerified = false;
  if (requiresStaffPermission) {
    const staff = await verifySupabaseStaffRequest(req, [
      "admin",
      "moderator",
      "uploader",
    ]);
    if (!staff.ok) {
      return NextResponse.json(
        {
          error: isFutureScheduled
            ? "Chapter is currently on early-access hold."
            : "Chapter is not publicly available.",
          locked: Boolean(isFutureScheduled),
          scheduledAt: isFutureScheduled ? chapter.scheduled_at : null,
        },
        {
          status: isFutureScheduled ? 403 : 404,
          headers: PRIVATE_READER_HEADERS,
        }
      );
    }
    staffVerified = true;
  }

  let pages: Array<{
    id: string;
    page_number: number;
    image_url: string;
    width: number | null;
    height: number | null;
    is_credit_page?: boolean | null;
    content_sha256?: string | null;
  }> = [];

  if (chapter.chapter_type !== "novel") {
    const fullRes = await (supabaseAdmin.from("chapter_pages") as any)
      .select("id,page_number,image_url,width,height,is_credit_page,content_sha256")
      .eq("chapter_id", chapter.id)
      .order("page_number", { ascending: true });

    let rows = fullRes.data;
    if (fullRes.error) {
      const fb = await supabaseAdmin
        .from("chapter_pages")
        .select("id,page_number,image_url,width,height")
        .eq("chapter_id", chapter.id)
        .order("page_number", { ascending: true });
      rows = fb.data ?? [];
    }
    pages = (rows ?? []).map((p: any) => ({
      ...p,
      image_url: resolveChapterImageUrl(p.image_url),
    }));
  }

  const manifest = analyzeChapterManifest({
    chapterType: chapter.chapter_type,
    novelContent: chapter.novel_content,
    chapterStatus: chapter.status,
    isSampleFlag: chapter.is_sample,
    manifestStatus: chapter.manifest_status,
    pages,
  });

  return NextResponse.json(
    {
      chapter,
      pages,
      manifest: {
        status: manifest.status,
        isSample: manifest.isSample,
        isIncomplete: manifest.isIncomplete,
        isEligibleForProgression: manifest.isEligibleForProgression,
        pageCount: manifest.pageCount,
        badgeLabel: manifest.badgeLabel,
        readerNotice: manifest.readerNotice,
      },
      staffBypass: staffVerified,
    },
    { status: 200, headers: PRIVATE_READER_HEADERS }
  );
}
