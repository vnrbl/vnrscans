import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { NO_STORE_HEADERS, verifySupabaseStaffRequest } from "@/lib/security";
import {
  auditCatalogManifestIntegrity,
  computeContentSha256,
  normalizeAssetKey,
} from "@/lib/chapter-integrity";

export const dynamic = "force-dynamic";

async function resolveLiveSampleHashes(
  origin: string,
  urls: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const uniqueNorm = new Map<string, string>();
  for (const raw of urls) {
    const norm = normalizeAssetKey(raw);
    if (!norm || uniqueNorm.has(norm)) continue;
    uniqueNorm.set(norm, raw);
    if (uniqueNorm.size >= 24) break;
  }

  await Promise.all(
    Array.from(uniqueNorm.entries()).map(async ([norm, raw]) => {
      try {
        const target = /^https?:\/\//i.test(raw)
          ? raw
          : `${origin}${raw.startsWith("/") ? "" : "/"}${raw}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(target, {
          signal: controller.signal,
          headers: { Accept: "image/*" },
        });
        clearTimeout(timer);
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0 && buf.byteLength <= 12 * 1024 * 1024) {
          const sha = await computeContentSha256(buf);
          map.set(norm, sha);
        }
      } catch {
        // Best-effort hash enrichment; URL fingerprint remains fallback
      }
    })
  );

  return map;
}

export async function GET(req: Request) {
  const auth = await verifySupabaseStaffRequest(req, ["admin", "moderator", "uploader"]);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, error: "Supabase is not configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const [seriesRes, chaptersFullRes] = await Promise.all([
    supabaseAdmin
      .from("series")
      .select("id, slug, title, type, status")
      .eq("is_hidden", false)
      .order("title", { ascending: true }),
    supabaseAdmin
      .from("chapters")
      .select(
        "id, series_id, slug, chapter_number, chapter_type, novel_content, status, is_sample, manifest_status"
      )
      .in("status", ["published", "scheduled"]),
  ]);

  let chapters: any[] = chaptersFullRes.data || [];
  if (chaptersFullRes.error) {
    const fallbackCh = await supabaseAdmin
      .from("chapters")
      .select("id, series_id, slug, chapter_number, chapter_type, novel_content, status")
      .in("status", ["published", "scheduled"]);
    chapters = (fallbackCh.data || []).map((c: any) => ({
      ...c,
      is_sample: null,
      manifest_status: null,
    }));
  }

  // Paginate chapter_pages safely in batches of 1000 so large catalogs never truncate at PostgREST default 1000
  const allPages: any[] = [];
  const PAGE_BATCH = 1000;
  let offset = 0;
  let useExtendedCols = true;

  while (offset < 25000) {
    const selectCols = useExtendedCols
      ? "id, chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page"
      : "id, chapter_id, page_number, image_url, width, height";
    const res = await supabaseAdmin
      .from("chapter_pages")
      .select(selectCols)
      .order("chapter_id", { ascending: true })
      .order("page_number", { ascending: true })
      .range(offset, offset + PAGE_BATCH - 1);

    if (res.error && useExtendedCols) {
      useExtendedCols = false;
      continue;
    }
    if (res.error || !res.data || res.data.length === 0) break;
    allPages.push(...res.data);
    if (res.data.length < PAGE_BATCH) break;
    offset += PAGE_BATCH;
  }

  // Compute real SHA-256 content hashes for unhashed frequently reused assets
  const urlCounts = new Map<string, { raw: string; count: number }>();
  for (const p of allPages) {
    if (p.content_sha256) continue;
    const norm = normalizeAssetKey(p.image_url);
    if (!norm) continue;
    const cur = urlCounts.get(norm);
    if (cur) cur.count++;
    else urlCounts.set(norm, { raw: p.image_url, count: 1 });
  }

  const candidateUrls = Array.from(urlCounts.values())
    .filter((u) => u.count > 1)
    .sort((a, b) => b.count - a.count)
    .map((u) => u.raw);

  const origin = new URL(req.url).origin;
  const knownUrlHashes =
    candidateUrls.length > 0
      ? await resolveLiveSampleHashes(origin, candidateUrls)
      : new Map<string, string>();

  const report = auditCatalogManifestIntegrity({
    series: (seriesRes.data || []) as any[],
    chapters,
    pages: allPages,
    knownUrlHashes,
  });

  return NextResponse.json(
    {
      configured: true,
      schemaMigrated: !chaptersFullRes.error && useExtendedCols,
      ...report,
    },
    { headers: NO_STORE_HEADERS }
  );
}
