import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  adminJson,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

async function fetchAllTagsAdmin() {
  const all: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    color: string | null;
  }> = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 10000; offset += pageSize) {
    const { data, error } = await supabaseAdmin
      .from("tags")
      .select("id, name, slug, description, color")
      .order("name")
      .range(offset, offset + pageSize - 1);
    if (error || !data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const [genresRes, allTags, seriesGenresRes, seriesTagsRes, seriesRes] =
    await Promise.all([
      supabaseAdmin.from("genres").select("id, name, slug").order("name"),
      fetchAllTagsAdmin(),
      supabaseAdmin.from("series_genres").select("genre_id").limit(10000),
      supabaseAdmin.from("series_tags").select("tag_id").limit(10000),
      supabaseAdmin.from("series").select("id, author, artist"),
    ]);

  const genreUsage = new Map<string, number>();
  for (const r of seriesGenresRes.data || []) {
    genreUsage.set(r.genre_id, (genreUsage.get(r.genre_id) || 0) + 1);
  }

  const tagUsage = new Map<string, number>();
  for (const r of seriesTagsRes.data || []) {
    tagUsage.set(r.tag_id, (tagUsage.get(r.tag_id) || 0) + 1);
  }

  const creatorsMap = new Map<string, { name: string; role: string; count: number }>();
  for (const s of seriesRes.data || []) {
    if (s.author?.trim()) {
      const k = `author:${s.author.trim().toLowerCase()}`;
      const cur = creatorsMap.get(k);
      if (cur) cur.count++;
      else creatorsMap.set(k, { name: s.author.trim(), role: "Author", count: 1 });
    }
    if (s.artist?.trim()) {
      const k = `artist:${s.artist.trim().toLowerCase()}`;
      const cur = creatorsMap.get(k);
      if (cur) cur.count++;
      else creatorsMap.set(k, { name: s.artist.trim(), role: "Artist", count: 1 });
    }
  }

  return adminJson({
    genres: (genresRes.data || []).map((g) => ({
      ...g,
      seriesCount: genreUsage.get(g.id) || 0,
    })),
    tags: allTags.map((t) => ({
      ...t,
      seriesCount: tagUsage.get(t.id) || 0,
    })),
    creators: Array.from(creatorsMap.values()).sort((a, b) => b.count - a.count),
  });
}

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator"]);
  if (!guard.ok) return guard.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  const entity = body?.entity === "tag" ? "tag" : "genre";
  const name = String(body?.name || "").trim();
  if (name.length < 2) {
    return adminJson({ error: "Name must be at least 2 characters." }, 400);
  }
  const slug = slugify(String(body?.slug || name));

  if (entity === "genre") {
    const { data, error } = await supabaseAdmin
      .from("genres")
      .insert({ name, slug })
      .select("id, name, slug")
      .single();
    if (error) return adminJson({ error: error.message }, 409);
    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "taxonomy.genre_created",
      resourceType: "genre",
      resourceId: data.id,
      next: data,
    });
    revalidatePublicReaderCache();
    return adminJson({ item: data }, 201);
  }

  const { data, error } = await supabaseAdmin
    .from("tags")
    .insert({
      name,
      slug,
      description: body?.description ? String(body.description).trim() : null,
      color: body?.color ? String(body.color).trim() : null,
    })
    .select("id, name, slug, description, color")
    .single();

  if (error) return adminJson({ error: error.message }, 409);
  await writeAdminAuditLog({
    req,
    auth: guard.auth,
    action: "taxonomy.tag_created",
    resourceType: "tag",
    resourceId: data.id,
    next: data,
  });
  revalidatePublicReaderCache();
  return adminJson({ item: data }, 201);
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") === "tag" ? "tag" : "genre";
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) return adminJson({ error: "Missing id parameter." }, 400);

  if (entity === "genre") {
    await supabaseAdmin.from("series_genres").delete().eq("genre_id", id);
    const { error } = await supabaseAdmin.from("genres").delete().eq("id", id);
    if (error) return adminJson({ error: error.message }, 500);
  } else {
    await supabaseAdmin.from("series_tags").delete().eq("tag_id", id);
    const { error } = await supabaseAdmin.from("tags").delete().eq("id", id);
    if (error) return adminJson({ error: error.message }, 500);
  }

  await writeAdminAuditLog({
    req,
    auth: guard.auth,
    action: `taxonomy.${entity}_deleted`,
    resourceType: entity,
    resourceId: id,
  });
  revalidatePublicReaderCache();
  return adminJson({ deleted: true });
}
