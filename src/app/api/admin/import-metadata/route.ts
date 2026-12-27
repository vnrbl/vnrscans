import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NO_STORE_HEADERS } from "@/lib/security";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  applyImportedMetadataToSeries,
  fetchExternalSeriesMetadataDetails,
  searchExternalSeriesMetadata,
} from "@/lib/series-metadata-import";

export const dynamic = "force-dynamic";

async function authenticateStaffUser(req: NextRequest): Promise<{ userId: string } | null> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user?.id) return null;

  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id);

  const canManage = (roles ?? []).some((r: { role: string }) =>
    ["admin", "moderator", "uploader"].includes(r.role)
  );
  if (!canManage) return null;

  return { userId: data.user.id };
}

const SearchSchema = z.object({
  action: z.literal("search"),
  query: z.string().trim().min(1).max(240),
});

const DetailsSchema = z.object({
  action: z.literal("details"),
  atsuId: z.string().trim().max(60).nullable().optional(),
  comickHid: z.string().trim().max(60).nullable().optional(),
  comickSlug: z.string().trim().max(160).nullable().optional(),
  anilistId: z.number().int().positive().nullable().optional(),
  mangabakaId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().max(240).nullable().optional(),
  releaseYear: z.number().int().min(1950).max(2100).nullable().optional(),
});

const ApplySchema = z.object({
  action: z.literal("apply"),
  seriesId: z.string().uuid(),
  metadata: z.object({
    atsuId: z.string().max(80).nullable().optional(),
    comickHid: z.string().max(80).nullable().optional(),
    comickSlug: z.string().max(160).nullable().optional(),
    anilistId: z.number().int().positive().nullable().optional(),
    malId: z.number().int().positive().nullable().optional(),
    mangabakaId: z.number().int().positive().nullable().optional(),
    trackerLinks: z.record(z.string().max(40), z.string().url().max(500)).optional(),
    coverGalleryUrls: z.array(z.string().url().max(600)).max(16).optional(),
    anime: z
      .object({
        exists: z.boolean(),
        start: z.string().max(160).nullable().optional(),
        end: z.string().max(160).nullable().optional(),
      })
      .nullable()
      .optional(),
    totalChapters: z.number().positive().nullable().optional(),
    finalVolume: z.number().positive().nullable().optional(),
    publisher: z.string().max(200).nullable().optional(),
    originalLanguage: z.string().max(40).nullable().optional(),
    title: z.string().max(300).optional(),
    alternativeTitles: z.string().max(4000).optional(),
    description: z.string().max(20000).optional(),
    author: z.string().max(500).optional(),
    artist: z.string().max(500).optional(),
    genres: z.array(z.string().max(100)).max(40).optional(),
    tags: z.array(z.string().max(100)).max(120).optional(),
    type: z.enum(["manhwa", "manhua", "manga", "novel"]).optional(),
    status: z.enum(["ongoing", "completed", "hiatus"]).optional(),
    releaseYear: z.number().int().min(1950).max(2100).nullable().optional(),
  }),
  selection: z
    .object({
      importSynopsis: z.boolean().optional(),
      importAuthorArtist: z.boolean().optional(),
      importAlternativeTitles: z.boolean().optional(),
      importGenresAndTags: z.boolean().optional(),
      importStatusAndYear: z.boolean().optional(),
      importOriginType: z.boolean().optional(),
      importTrackers: z.boolean().optional(),
      importVolumeCovers: z.boolean().optional(),
      replaceTaxonomy: z.boolean().optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const staff = await authenticateStaffUser(req);
  if (!staff) {
    return NextResponse.json(
      { error: "Staff permission required (Admin, Moderator, or Uploader)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const action = (body as any)?.action;

  try {
    if (action === "search") {
      const parsed = SearchSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Enter a series title or an atsu.moe / comick.dev / anilist.co link." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const items = await searchExternalSeriesMetadata(parsed.data.query);
      return NextResponse.json({ success: true, items }, { headers: NO_STORE_HEADERS });
    }

    if (action === "details") {
      const parsed = DetailsSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid lookup parameters" },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const details = await fetchExternalSeriesMetadataDetails(parsed.data);
      if (!details) {
        return NextResponse.json(
          { error: "Could not resolve full metadata for that entry." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json({ success: true, metadata: details }, { headers: NO_STORE_HEADERS });
    }

    if (action === "apply") {
      const parsed = ApplySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid series metadata payload" },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const result = await applyImportedMetadataToSeries(
        parsed.data.seriesId,
        parsed.data.metadata,
        parsed.data.selection
      );

      // Revalidate server-rendered series, catalog, and home caches immediately
      try {
        const { data: seriesRow } = await supabaseAdmin
          .from("series")
          .select("slug")
          .eq("id", parsed.data.seriesId)
          .maybeSingle();

        revalidateTag("catalog-series");
        revalidatePath("/browse");
        revalidatePath("/home");
        if (seriesRow?.slug) {
          revalidateTag(`series:${seriesRow.slug}`);
          revalidatePath(`/title/${seriesRow.slug}`);
        }
      } catch {
        // Non-fatal in standalone test runners outside Next.js request store
      }

      return NextResponse.json({ success: true, ...result }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { error: "Unsupported action" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Metadata import failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
