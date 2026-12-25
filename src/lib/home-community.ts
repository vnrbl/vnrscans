import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import type { HomeLatestComment, HomeTopMember } from "@/components/home/LatestCommentsSection";
import { runWithServerCache } from "@/lib/catalog-cache";

export interface HomeCommunityData {
  latestComments: HomeLatestComment[];
  topMembers: HomeTopMember[];
}

async function loadHomeCommunityDataUncached(): Promise<HomeCommunityData> {
  if (!isSupabaseConfigured()) {
    return { latestComments: [], topMembers: [] };
  }

  try {
    // 2-step lookup: comments has FKs to series & chapters, NOT to profiles.
    const [commentsRes, topMembersRes] = await Promise.all([
      supabase
        .from("comments")
        .select(
          "id, content, is_spoiler, created_at, user_id, series:series_id(title, slug), chapter:chapter_id(slug, chapter_number, title)"
        )
        .eq("is_hidden", false)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("profiles")
        .select("user_id, username, display_name, avatar_url, user_level")
        .eq("profile_visibility","public").eq("show_statistics",true).eq("is_banned",false)
        .order("user_level", { ascending: false, nullsFirst: false })
        .order("reading_streak", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: true })
        .limit(5),
    ]);

    const rawComments = (commentsRes.data ?? []) as Array<{
      id: string;
      content: string;
      is_spoiler: boolean;
      created_at: string;
      user_id: string;
      series: { title: string; slug: string } | null;
      chapter: { slug: string; chapter_number: number; title: string | null } | null;
    }>;

    const uniqueUserIds = Array.from(
      new Set(rawComments.map((c) => c.user_id).filter(Boolean))
    );
    const topRaw = topMembersRes.data ?? [];
    const topIds = topRaw.map((m) => m.user_id).filter(Boolean);

    const [authorRowsRes, roleRowsRes] = await Promise.all([
      uniqueUserIds.length > 0
        ? supabase
            .from("profiles")
            .select("user_id, username, display_name, avatar_url")
            .eq("profile_visibility", "public")
            .eq("is_banned", false)
            .in("user_id", uniqueUserIds)
        : Promise.resolve({ data: [] as Array<{ user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }> }),
      topIds.length > 0
        ? supabase
            .from("user_roles")
            .select("user_id, role")
            .in("user_id", topIds)
            .eq("role", "admin")
        : Promise.resolve({ data: [] as Array<{ user_id: string; role: string }> }),
    ]);

    const authorMap = new Map<
      string,
      { username: string | null; display_name: string | null; avatar_url: string | null }
    >();
    for (const p of authorRowsRes.data ?? []) {
      authorMap.set(p.user_id, {
        username: p.username ?? null,
        display_name: p.display_name ?? null,
        avatar_url: p.avatar_url ?? null,
      });
    }

    const latestComments: HomeLatestComment[] = rawComments.map((c) => ({
      id: c.id,
      content: c.content,
      is_spoiler: Boolean(c.is_spoiler),
      created_at: c.created_at,
      author: {
        user_id: c.user_id,
        ...(authorMap.get(c.user_id) ?? {
          username: null,
          display_name: null,
          avatar_url: null,
        }),
      },
      series: c.series ?? null,
      chapter: c.chapter ?? null,
    }));

    const adminMemberIds = new Set<string>();
    for (const r of roleRowsRes.data ?? []) {
      if (r.user_id) adminMemberIds.add(r.user_id);
    }

    const topMembers: HomeTopMember[] = topRaw.map((m) => ({
      user_id: m.user_id,
      username: m.username ?? null,
      display_name: m.display_name ?? null,
      avatar_url: m.avatar_url ?? null,
      user_level: Number(m.user_level ?? 1),
      is_admin: adminMemberIds.has(m.user_id),
    }));

    return { latestComments, topMembers };
  } catch {
    return { latestComments: [], topMembers: [] };
  }
}

export async function fetchHomeCommunityData(): Promise<HomeCommunityData> {
  return runWithServerCache(
    loadHomeCommunityDataUncached,
    ["home-community-data-v2"],
    {
      revalidate: 60,
      tags: ["home", "catalog"],
    }
  );
}
