import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  adminJson,
  archiveToRecycleBin,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const [carouselRes, announcementsRes, seriesRes] = await Promise.all([
    supabaseAdmin
      .from("carousel_items")
      .select("*, series:series_id (id, title, slug, type, cover_url, status, chapter_count)")
      .order("position", { ascending: true }),
    supabaseAdmin
      .from("announcements")
      .select("*")
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("series")
      .select("id, title, slug, type, cover_url, is_featured, is_hidden, chapter_count")
      .eq("is_hidden", false)
      .order("title"),
  ]);

  return adminJson({
    carouselItems: carouselRes.data || [],
    announcements: announcementsRes.data || [],
    candidateSeries: seriesRes.data || [],
  });
}

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  const action = String(body?.action || "");

  // Save / upsert Hero Spotlight Deck item
  if (action === "upsert_spotlight") {
    const seriesId = String(body?.seriesId || "").trim();
    if (!seriesId) return adminJson({ error: "Missing seriesId." }, 400);

    const payload = {
      series_id: seriesId,
      position: Number.isFinite(Number(body?.position)) ? Number(body.position) : 0,
      is_active: body?.isActive !== false,
      headline_top: body?.headlineTop ? String(body.headlineTop).trim() : null,
      headline_bottom: body?.headlineBottom ? String(body.headlineBottom).trim() : null,
      accent_tagline: body?.accentTagline ? String(body.accentTagline).trim() : null,
      banner_url: body?.bannerUrl ? String(body.bannerUrl).trim() : null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("carousel_items")
      .upsert(payload, { onConflict: "series_id" })
      .select("*")
      .single();

    if (error) return adminJson({ error: error.message }, 500);

    await supabaseAdmin
      .from("series")
      .update({ is_featured: payload.is_active })
      .eq("id", seriesId);

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "presentation.spotlight_upserted",
      resourceType: "carousel_item",
      resourceId: data.id,
      next: payload,
    });
    revalidatePublicReaderCache();
    return adminJson({ item: data });
  }

  // Remove Hero Spotlight Deck item
  if (action === "remove_spotlight") {
    const seriesId = String(body?.seriesId || "").trim();
    if (!seriesId) return adminJson({ error: "Missing seriesId." }, 400);

    await supabaseAdmin.from("carousel_items").delete().eq("series_id", seriesId);
    await supabaseAdmin
      .from("series")
      .update({ is_featured: false })
      .eq("id", seriesId);

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "presentation.spotlight_removed",
      resourceType: "carousel_item",
      resourceId: seriesId,
    });
    revalidatePublicReaderCache();
    return adminJson({ removed: true });
  }

  // Create or update site-wide Announcement
  if (action === "upsert_announcement") {
    const title = String(body?.title || "").trim();
    const content = String(body?.content || "").trim();
    if (title.length < 2 || content.length < 2) {
      return adminJson(
        { error: "Announcement title and content are required." },
        400
      );
    }

    if (body?.id) {
      const { data, error } = await supabaseAdmin
        .from("announcements")
        .update({
          title,
          content,
          type: body?.type ? String(body.type) : "info",
          is_active: body?.isActive !== false,
          show_banner: Boolean(body?.showBanner),
          priority: Number.isFinite(Number(body?.priority))
            ? Number(body.priority)
            : 1,
          expires_at: body?.expiresAt ? String(body.expiresAt) : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", String(body.id))
        .select("*")
        .single();
      if (error) return adminJson({ error: error.message }, 500);
      await writeAdminAuditLog({
        req,
        auth: guard.auth,
        action: "presentation.announcement_updated",
        resourceType: "announcement",
        resourceId: data.id,
        next: { title, showBanner: Boolean(body?.showBanner) },
      });
      revalidatePublicReaderCache();
      return adminJson({ item: data });
    } else {
      const { data, error } = await supabaseAdmin
        .from("announcements")
        .insert({
          title,
          content,
          type: body?.type ? String(body.type) : "info",
          is_active: body?.isActive !== false,
          show_banner: Boolean(body?.showBanner),
          priority: Number.isFinite(Number(body?.priority))
            ? Number(body.priority)
            : 1,
          expires_at: body?.expiresAt ? String(body.expiresAt) : null,
          created_by: guard.auth.userId,
          updated_at: new Date().toISOString(),
        })
        .select("*")
        .single();
      if (error) return adminJson({ error: error.message }, 500);
      await writeAdminAuditLog({
        req,
        auth: guard.auth,
        action: "presentation.announcement_created",
        resourceType: "announcement",
        resourceId: data.id,
        next: { title, showBanner: Boolean(body?.showBanner) },
      });
      revalidatePublicReaderCache();
      return adminJson({ item: data }, 201);
    }
  }

  if (action === "delete_announcement") {
    const id = String(body?.id || "").trim();
    if (!id) return adminJson({ error: "Missing announcement id." }, 400);

    const { data: existing } = await supabaseAdmin
      .from("announcements")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (existing) {
      await archiveToRecycleBin({
        req,
        auth: guard.auth,
        itemId: id,
        itemType: "announcement",
        originalTable: "announcements",
        title: `Announcement: ${existing.title}`,
        snapshot: { announcement: existing },
      });
      await supabaseAdmin.from("announcements").delete().eq("id", id);
    }
    revalidatePublicReaderCache();
    return adminJson({ deleted: true });
  }

  return adminJson({ error: `Unsupported presentation action: ${action}` }, 400);
}
