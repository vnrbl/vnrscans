"use server";

import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  applyImportedMetadataToSeries,
  fetchExternalSeriesMetadataDetails,
  searchExternalSeriesMetadata,
} from "@/lib/series-metadata-import";

export interface ComickExtractedMetadata {
  hid?: string;
  atsuId?: string | null;
  slug: string;
  title: string;
  description: string;
  coverUrl?: string;
  altTitles?: string[];
  alternativeTitles?: string;
  genres: string[];
  tags: string[];
  author: string;
  artist: string;
  status: string;
  type?: string;
  year?: number | null;
  releaseYear?: number | null;
  [key: string]: any;
}

async function verifyStaffToken(accessToken?: string | null): Promise<boolean> {
  if (!accessToken) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data?.user?.id) return false;
  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id);
  return (roles ?? []).some((r: { role: string }) =>
    ["admin", "moderator", "uploader"].includes(r.role)
  );
}

export async function $searchComickList(args?: {
  data?: { query?: string; accessToken?: string };
}): Promise<any> {
  const q = args?.data?.query?.trim() || "";
  if (!q) return { success: true, items: [] };
  const items = await searchExternalSeriesMetadata(q);
  return { success: true, items };
}

export async function $enrichComickItemDetails(args?: {
  data?: {
    atsuId?: string | null;
    comickHid?: string | null;
    comickSlug?: string | null;
    slug?: string | null;
    hid?: string | null;
    title?: string | null;
    [key: string]: any;
  };
}): Promise<any> {
  const d = args?.data || {};
  const details = await fetchExternalSeriesMetadataDetails({
    atsuId: d.atsuId,
    comickHid: d.comickHid ?? d.hid ?? null,
    comickSlug: d.comickSlug ?? d.slug ?? null,
    title: d.title ?? null,
  });
  if (!details) return { success: false, error: "Metadata not found" };
  return { success: true, metadata: details, data: details };
}

export async function $importComickMetadataToSeries(args?: {
  data?: {
    seriesId: string;
    accessToken?: string;
    importCover?: boolean;
    importSynopsis?: boolean;
    importAlternativeTitles?: boolean;
    importGenresAndTags?: boolean;
    importAuthorArtist?: boolean;
    overrideMetadata?: Partial<ComickExtractedMetadata>;
    [key: string]: any;
  };
}): Promise<any> {
  const payload = args?.data;
  if (!payload?.seriesId || !payload.overrideMetadata) {
    return { success: false, error: "Missing seriesId or metadata" };
  }
  const authorized = await verifyStaffToken(payload.accessToken);
  if (!authorized) {
    return { success: false, error: "Staff authorization required" };
  }
  const res = await applyImportedMetadataToSeries(
    payload.seriesId,
    {
      description: payload.overrideMetadata.description,
      author: payload.overrideMetadata.author,
      artist: payload.overrideMetadata.artist,
      alternativeTitles: payload.overrideMetadata.alternativeTitles,
      genres: payload.overrideMetadata.genres,
      tags: payload.overrideMetadata.tags,
      type: payload.overrideMetadata.type as any,
      status: payload.overrideMetadata.status as any,
      releaseYear: payload.overrideMetadata.releaseYear ?? payload.overrideMetadata.year ?? null,
    },
    {
      importSynopsis: payload.importSynopsis ?? false,
      importAlternativeTitles: payload.importAlternativeTitles ?? false,
      importGenresAndTags: payload.importGenresAndTags ?? true,
      importAuthorArtist: payload.importAuthorArtist ?? false,
      importStatusAndYear: false,
      importOriginType: false,
    }
  );
  return { success: true, ...res };
}
