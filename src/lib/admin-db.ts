/**
 * Typed Admin Studio DB & R2 Media Helpers
 *
 * Bridges all `/admin/**` screens to live Supabase Postgres tables and the
 * Cloudflare R2 media bucket (`/api/media/upload`) when configured.
 */

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { analyzeChapterManifest } from "@/lib/chapter-integrity";
import type { DiscordRole, LocalMemberRecord } from "@/lib/roles-store";
import type { StudioAnnouncement, StudioChapter, StudioSeries, StudioStage } from "@/lib/studio-store";

export interface UploadedMediaResult {
  url: string;
  key: string;
  width?: number;
  height?: number;
}

export async function measureImageFile(file: File): Promise<{ width?: number; height?: number }> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) return {};
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth || undefined, height: img.naturalHeight || undefined };
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({});
    };
    img.src = objectUrl;
  });
}

export async function uploadAdminMedia(
  file: File,
  prefix: string
): Promise<UploadedMediaResult> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    throw new Error("Sign in as staff to upload media to R2.");
  }

  const dims = await measureImageFile(file);
  const form = new FormData();
  form.append("file", file);

  const res = await fetch(`/api/media/upload?prefix=${encodeURIComponent(prefix)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  const payload = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
  if (!res.ok || !payload?.url) {
    throw new Error(payload?.error || "Failed to upload media file");
  }
  return {
    url: payload.url as string,
    key: payload.key as string,
    width: dims.width,
    height: dims.height,
  };
}

export async function fetchAdminDashboardKpis() {
  if (!isSupabaseConfigured()) return null;
  const [seriesRes, chaptersRes, usersRes, commentsRes, recentChRes, annRes] = await Promise.all([
    supabase.from("series").select("id, slug, title, type, status, cover_url, description, is_featured, rating_average, view_count").order("updated_at", { ascending: false }),
    supabase.from("chapters").select("id, series_id, chapter_number, title, slug, status, workflow_stage, credits, created_at, scheduled_at, chapter_type, series(slug, title)").order("created_at", { ascending: false }).limit(80),
    supabase.from("profiles").select("user_id", { count: "exact", head: true }),
    supabase.from("comments").select("id, content, created_at, is_hidden, series(title), profiles(username)").order("created_at", { ascending: false }).limit(30),
    supabase.from("chapters").select("id", { count: "exact", head: true }),
    supabase.from("announcements").select("id, title, content, type, is_active, created_at").order("created_at", { ascending: false }),
  ]);

  const series: StudioSeries[] = (seriesRes.data || []).map((s) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    type: (s.type as StudioSeries["type"]) || "manhwa",
    status: s.status === "completed" ? "Completed" : s.status === "hiatus" ? "Hiatus" : "Ongoing",
    genres: [],
    cover_url: s.cover_url || "",
    banner_url: s.cover_url || "",
    description: s.description || "",
    featured: Boolean(s.is_featured),
    rating: Number(s.rating_average || 0),
    views: Number(s.view_count || 0),
  }));

  const chapters: StudioChapter[] = (chaptersRes.data || []).map((c) => {
    const ser = c.series as { slug?: string; title?: string } | null;
    const credits = (c.credits && typeof c.credits === "object" ? c.credits : {}) as Record<string, string>;
    const stage: StudioStage =
      c.workflow_stage && ["raw", "translating", "proofreading", "typesetting", "qc", "scheduled", "published"].includes(c.workflow_stage)
        ? (c.workflow_stage as StudioStage)
        : c.status === "scheduled"
          ? "scheduled"
          : c.status === "published"
            ? "published"
            : "raw";
    return {
      id: c.id,
      seriesSlug: ser?.slug || "",
      seriesTitle: ser?.title || "Unknown",
      chapterNumber: Number(c.chapter_number),
      title: c.title || `Chapter ${c.chapter_number}`,
      language: "EN",
      stage,
      scheduledAt: c.scheduled_at || undefined,
      publishedAt: c.created_at,
      pageCount: 0,
      isNovel: c.chapter_type === "novel",
      credits: {
        tl: credits.tl || "",
        pr: credits.pr || "",
        cl: credits.cl || "",
        ts: credits.ts || "",
        qc: credits.qc || "",
      },
      discordPosted: false,
    };
  });

  const announcements: StudioAnnouncement[] = (annRes.data || []).map((a) => ({
    id: a.id,
    title: a.title,
    message: a.content,
    type: a.type === "maintenance" ? "maintenance" : a.type === "release" ? "release" : "info",
    active: Boolean(a.is_active),
    createdAt: a.created_at || new Date().toISOString(),
  }));

  return {
    series,
    chapters,
    announcements,
    totalUsers: usersRes.count ?? 0,
    totalChapters: recentChRes.count ?? chapters.length,
    totalComments: commentsRes.data?.length ?? 0,
  };
}

export async function upsertDbSeries(item: StudioSeries): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const dbStatus =
    item.status === "Completed" ? "completed" : item.status === "Hiatus" ? "hiatus" : "ongoing";
  const { error } = await supabase
    .from("series")
    .upsert(
      {
        slug: item.slug,
        title: item.title,
        type: item.type,
        status: dbStatus,
        cover_url: item.cover_url || null,
        description: item.description || null,
        is_featured: item.featured,
        is_hidden: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "slug" }
    );
  if (error) throw error;
}

export async function deleteDbSeries(slug: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.from("series").delete().eq("slug", slug);
  if (error) throw error;
}

export async function advanceDbChapterStage(chapterId: string, nextStage: StudioStage): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const status = nextStage === "published" ? "published" : nextStage === "scheduled" ? "scheduled" : "draft";
  const { error } = await supabase
    .from("chapters")
    .update({ workflow_stage: nextStage, status, updated_at: new Date().toISOString() })
    .eq("id", chapterId);
  if (error) throw error;
}

export async function createDbChapterWithPages(input: {
  seriesSlug: string;
  chapterNumber: number;
  title: string;
  stage: StudioStage;
  scheduledAt?: string;
  isNovel?: boolean;
  novelContent?: string;
  credits?: Record<string, string>;
  pages?: Array<{
    url: string;
    key: string;
    width?: number;
    height?: number;
    contentSha256?: string;
    isCredit?: boolean;
  }>;
}): Promise<string> {
  if (!Number.isFinite(input.chapterNumber) || input.chapterNumber < 0) {
    throw new Error("Valid chapter number is required.");
  }

  const manifestReport = analyzeChapterManifest({
    chapterType: input.isNovel ? "novel" : "image",
    novelContent: input.novelContent,
    chapterStatus: input.stage === "published" ? "published" : "draft",
    pages: (input.pages || []).map((p, idx) => ({
      page_number: idx + 1,
      image_url: p.url,
      storage_key: p.key,
      width: p.width ?? null,
      height: p.height ?? null,
      content_sha256: p.contentSha256 ?? null,
      is_credit_page: Boolean(p.isCredit),
    })),
  });

  if (input.stage === "published" && manifestReport.status === "incomplete") {
    throw new Error(
      manifestReport.issues[0]?.message ||
        "Cannot publish an incomplete chapter manifest (missing pages or text)."
    );
  }
  if (input.stage === "published" && manifestReport.status === "corrupted") {
    throw new Error(
      manifestReport.issues[0]?.message ||
        "Cannot publish chapter: page manifest has ordering or URL errors."
    );
  }

  const { data: series, error: sErr } = await supabase
    .from("series")
    .select("id")
    .eq("slug", input.seriesSlug)
    .single();
  if (sErr || !series) throw new Error(`Series "${input.seriesSlug}" not found in database.`);

  const slug = `chapter-${String(input.chapterNumber).replace(/\./g, "-")}`;
  const status =
    input.stage === "published" ? "published" : input.stage === "scheduled" ? "scheduled" : "draft";

  const baseChapterPayload = {
    series_id: series.id,
    slug,
    chapter_number: input.chapterNumber,
    title: input.title || `Chapter ${input.chapterNumber}`,
    chapter_type: (input.isNovel ? "novel" : "image") as "novel" | "image",
    novel_content: input.isNovel ? input.novelContent || "" : null,
    status: status as "published" | "scheduled" | "draft",
    workflow_stage: input.stage,
    scheduled_at: input.scheduledAt || null,
    credits: input.credits || {},
    scanlation_group: "MommyScans",
  };

  let { data: ch, error: cErr } = await supabase
    .from("chapters")
    .insert({
      ...baseChapterPayload,
      is_sample: manifestReport.isSample,
      manifest_status:
        manifestReport.status === "corrupted" ? "incomplete" : manifestReport.status,
    } as any)
    .select("id")
    .single();

  if (cErr && (cErr.code === "42703" || /manifest_status|is_sample/i.test(cErr.message || ""))) {
    const fallbackCh = await supabase
      .from("chapters")
      .insert(baseChapterPayload)
      .select("id")
      .single();
    ch = fallbackCh.data;
    cErr = fallbackCh.error;
  }
  if (cErr || !ch) throw cErr || new Error("Failed to insert chapter");

  if (!input.isNovel && input.pages && input.pages.length > 0) {
    const extendedRows = input.pages.map((p, idx) => ({
      chapter_id: ch.id,
      page_number: idx + 1,
      image_url: p.url,
      storage_key: p.key,
      width: p.width ?? null,
      height: p.height ?? null,
      content_sha256: p.contentSha256 ?? null,
      is_credit_page: Boolean(p.isCredit),
    }));
    let { error: pErr } = await supabase.from("chapter_pages").insert(extendedRows as any);
    if (
      pErr &&
      (pErr.code === "42703" || /content_sha256|is_credit_page/i.test(pErr.message || ""))
    ) {
      const legacyRows = input.pages.map((p, idx) => ({
        chapter_id: ch.id,
        page_number: idx + 1,
        image_url: p.url,
        storage_key: p.key,
        width: p.width ?? null,
        height: p.height ?? null,
      }));
      const fbPages = await supabase.from("chapter_pages").insert(legacyRows);
      pErr = fbPages.error;
    }
    if (pErr) throw pErr;
  }

  // Update series.chapter_count
  const { count } = await supabase
    .from("chapters")
    .select("id", { count: "exact", head: true })
    .eq("series_id", series.id)
    .eq("status", "published");
  await supabase
    .from("series")
    .update({ chapter_count: count ?? 0, updated_at: new Date().toISOString() })
    .eq("id", series.id);

  return ch.id;
}

export async function fetchDbRolesAndMembers(): Promise<{
  roles: DiscordRole[];
  members: LocalMemberRecord[];
} | null> {
  if (!isSupabaseConfigured()) return null;
  const [rolesRes, profRes, assignRes] = await Promise.all([
    supabase.from("custom_roles").select("*").order("position", { ascending: false }),
    supabase.from("profiles").select("user_id, username, bio, avatar_url, banner_url, custom_status, presence, is_vip, is_banned, ban_reason, user_level, reading_streak, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("user_custom_roles").select("user_id, role_id"),
  ]);

  const roles: DiscordRole[] = (rolesRes.data || []).map((r) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    position: r.position,
    hoist: r.hoist,
    mentionable: r.mentionable,
    description: r.description,
    permissions: r.permissions as unknown as DiscordRole["permissions"],
  }));

  const roleMap = new Map<string, string[]>();
  for (const a of assignRes.data || []) {
    const arr = roleMap.get(a.user_id) || [];
    arr.push(a.role_id);
    roleMap.set(a.user_id, arr);
  }

  const members: LocalMemberRecord[] = (profRes.data || []).map((p) => ({
    id: p.user_id,
    username: p.username || "reader",
    displayName: p.username || "reader",
    email: "",
    bio: p.bio || "",
    avatarUrl: p.avatar_url,
    bannerUrl: p.banner_url || "",
    customStatus: p.custom_status || "",
    presence: (p.presence as LocalMemberRecord["presence"]) || "online",
    roleIds: roleMap.get(p.user_id) || ["role-member"],
    isVip: Boolean(p.is_vip),
    isBanned: Boolean(p.is_banned),
    banReason: p.ban_reason || undefined,
    level: p.user_level ?? 1,
    streak: p.reading_streak ?? 0,
    chaptersRead: 0,
    joinedAt: p.created_at,
  }));

  return { roles, members };
}

export async function upsertDbCustomRole(role: DiscordRole): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.from("custom_roles").upsert({
    id: role.id,
    name: role.name,
    color: role.color,
    position: role.position,
    hoist: role.hoist,
    mentionable: role.mentionable,
    description: role.description,
    permissions: role.permissions as unknown as Record<string, boolean>,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function setDbMemberRole(userId: string, roleId: string, assign: boolean): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (assign) {
    const { error } = await supabase
      .from("user_custom_roles")
      .upsert({ user_id: userId, role_id: roleId }, { onConflict: "user_id,role_id" });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("user_custom_roles")
      .delete()
      .eq("user_id", userId)
      .eq("role_id", roleId);
    if (error) throw error;
  }
}

export async function setDbMemberBan(userId: string, banned: boolean, reason?: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase
    .from("profiles")
    .update({
      is_banned: banned,
      ban_reason: banned ? reason || "Banned by staff" : null,
      banned_at: banned ? new Date().toISOString() : null,
    })
    .eq("user_id", userId);
  if (error) throw error;
}

export interface AdminCarouselItem {
  id: string;
  series_id: string;
  position: number;
  is_active: boolean;
  headline_top: string | null;
  headline_bottom: string | null;
  accent_tagline: string | null;
  banner_url: string | null;
  series: {
    id: string;
    slug: string;
    title: string;
    cover_url: string | null;
    type: string;
    chapter_count: number | null;
  } | null;
}

export const MAX_SPOTLIGHT_SLIDES = 20;

export async function fetchAdminCarouselItems(): Promise<AdminCarouselItem[]> {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await supabase
    .from("carousel_items")
    .select(
      "id, series_id, position, is_active, headline_top, headline_bottom, accent_tagline, banner_url, series:series_id(id, slug, title, cover_url, type, chapter_count)"
    )
    .order("position", { ascending: true })
    .limit(MAX_SPOTLIGHT_SLIDES);
  if (error) throw error;
  return (data || []).map((row: any) => ({
    id: row.id,
    series_id: row.series_id,
    position: Number(row.position ?? 0),
    is_active: Boolean(row.is_active),
    headline_top: row.headline_top ?? null,
    headline_bottom: row.headline_bottom ?? null,
    accent_tagline: row.accent_tagline ?? null,
    banner_url: row.banner_url ?? null,
    series: row.series ?? null,
  }));
}

export async function addDbCarouselItem(
  seriesId: string,
  defaults?: {
    headline_top?: string | null;
    headline_bottom?: string | null;
    accent_tagline?: string | null;
    banner_url?: string | null;
  }
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { count } = await supabase
    .from("carousel_items")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_SPOTLIGHT_SLIDES) {
    throw new Error(`Spotlight Deck is limited to ${MAX_SPOTLIGHT_SLIDES} slides.`);
  }
  const nextPosition = (count ?? 0) + 1;
  const { error } = await supabase.from("carousel_items").upsert(
    {
      series_id: seriesId,
      position: nextPosition,
      is_active: true,
      headline_top: defaults?.headline_top ?? null,
      headline_bottom: defaults?.headline_bottom ?? null,
      accent_tagline: defaults?.accent_tagline ?? null,
      banner_url: defaults?.banner_url ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "series_id" }
  );
  if (error) throw error;
}

export async function updateDbCarouselItem(
  id: string,
  patch: {
    position?: number;
    is_active?: boolean;
    headline_top?: string | null;
    headline_bottom?: string | null;
    accent_tagline?: string | null;
    banner_url?: string | null;
  }
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase
    .from("carousel_items")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteDbCarouselItem(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase.from("carousel_items").delete().eq("id", id);
  if (error) throw error;
}

export async function reorderDbCarouselItems(orderedIds: string[]): Promise<void> {
  if (!isSupabaseConfigured()) return;
  await Promise.all(
    orderedIds.map((id, idx) =>
      supabase
        .from("carousel_items")
        .update({ position: idx + 1, updated_at: new Date().toISOString() })
        .eq("id", id)
    )
  );
}

export async function fillAllSeriesToCarousel(
  seriesList: Array<{ id: string; slug: string; title: string }>
): Promise<number> {
  if (!isSupabaseConfigured()) return 0;
  const existing = await fetchAdminCarouselItems();
  const existingSeriesIds = new Set(existing.map((e) => e.series_id));
  const remainingSlots = Math.max(0, MAX_SPOTLIGHT_SLIDES - existing.length);
  if (remainingSlots === 0) return 0;
  const toInsert = seriesList
    .filter((s) => s.id && !existingSeriesIds.has(s.id))
    .slice(0, remainingSlots)
    .map((s, idx) => {
      const words = s.title.trim().split(/\s+/);
      const mid = Math.ceil(words.length / 2);
      return {
        series_id: s.id,
        position: existing.length + idx + 1,
        is_active: true,
        headline_top: words.slice(0, mid).join(" ").toUpperCase(),
        headline_bottom: (words.slice(mid).join(" ") || "READ NOW").toUpperCase(),
        accent_tagline: "PREMIUM SCANLATION EDITION",
        updated_at: new Date().toISOString(),
      };
    });
  if (toInsert.length === 0) return 0;
  const { error } = await supabase
    .from("carousel_items")
    .upsert(toInsert, { onConflict: "series_id" });
  if (error) throw error;
  return toInsert.length;
}

export async function setBannerForAllCarouselItems(bannerUrl: string | null): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await supabase
    .from("carousel_items")
    .update({ banner_url: bannerUrl, updated_at: new Date().toISOString() })
    .not("id", "is", null);
  if (error) throw error;
}
