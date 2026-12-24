import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  adminJson,
  requireAdminApiAuth,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const kind = (url.searchParams.get("kind") || "all").toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(60, Math.max(1, Number(url.searchParams.get("pageSize") || "24") || 24));

  const [seriesRes, coversRes, recentPagesRes] = await Promise.all([
    supabaseAdmin
      .from("series")
      .select("id, slug, title, cover_url, updated_at")
      .order("title"),
    supabaseAdmin
      .from("series_covers")
      .select("id, series_id, image_url, position, created_at")
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("chapter_pages")
      .select(
        "id, chapter_id, page_number, image_url, storage_key, width, height, chapter:chapter_id (chapter_number, series_id)"
      )
      .order("id", { ascending: false })
      .limit(120),
  ]);

  const seriesMap = new Map(
    (seriesRes.data || []).map((s) => [s.id, { title: s.title, slug: s.slug }])
  );

  type MediaAssetItem = {
    id: string;
    kind: "primary_cover" | "variant_cover" | "chapter_page";
    imageUrl: string;
    storageKey: string | null;
    seriesId: string | null;
    seriesTitle: string;
    label: string;
    dimensions: string | null;
    isExternal: boolean;
  };

  const assets: MediaAssetItem[] = [];
  const seenCoverUrls = new Set<string>();

  for (const s of seriesRes.data || []) {
    if (!s.cover_url) continue;
    seenCoverUrls.add(`${s.id}:${s.cover_url}`);
    assets.push({
      id: `primary:${s.id}`,
      kind: "primary_cover",
      imageUrl: s.cover_url,
      storageKey: null,
      seriesId: s.id,
      seriesTitle: s.title,
      label: "Primary Cover",
      dimensions: null,
      isExternal: /^https?:\/\//i.test(s.cover_url) && !s.cover_url.includes("vnrscans"),
    });
  }

  for (const c of coversRes.data || []) {
    const key = `${c.series_id}:${c.image_url}`;
    if (seenCoverUrls.has(key)) continue;
    const s = seriesMap.get(c.series_id);
    assets.push({
      id: `cover:${c.id}`,
      kind: "variant_cover",
      imageUrl: c.image_url,
      storageKey: null,
      seriesId: c.series_id,
      seriesTitle: s?.title || "Series",
      label: `Alternate Cover #${c.position + 1}`,
      dimensions: null,
      isExternal: /^https?:\/\//i.test(c.image_url) && !c.image_url.includes("vnrscans"),
    });
  }

  for (const p of (recentPagesRes.data || []) as any[]) {
    const sid = p.chapter?.series_id || null;
    const s = sid ? seriesMap.get(sid) : null;
    assets.push({
      id: `page:${p.id}`,
      kind: "chapter_page",
      imageUrl: p.image_url,
      storageKey: p.storage_key || null,
      seriesId: sid,
      seriesTitle: s?.title || "Chapter Asset",
      label: `Ch. ${p.chapter?.chapter_number ?? "?"} · Page ${p.page_number}`,
      dimensions: p.width && p.height ? `${p.width}×${p.height}` : null,
      isExternal:
        /^https?:\/\//i.test(p.image_url) && !p.image_url.includes("vnrscans"),
    });
  }

  let filtered = assets;
  if (kind !== "all") {
    filtered = filtered.filter((a) => a.kind === kind);
  }
  if (q) {
    filtered = filtered.filter(
      (a) =>
        a.seriesTitle.toLowerCase().includes(q) ||
        a.label.toLowerCase().includes(q) ||
        a.imageUrl.toLowerCase().includes(q)
    );
  }

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return adminJson({
    r2Configured: Boolean(
      process.env.R2_BUCKET_NAME && process.env.R2_ACCOUNT_ID
    ),
    bucketName: process.env.R2_BUCKET_NAME || "vnrscans-media",
    pagination: {
      page: safePage,
      pageSize,
      totalItems,
      totalPages,
    },
    items,
  });
}
