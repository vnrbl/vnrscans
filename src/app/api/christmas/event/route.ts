import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { NO_STORE_HEADERS, createRateLimiter, getClientIp } from "@/lib/security";

export const dynamic = "force-dynamic";

const readLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });
const claimLimiter = createRateLimiter({ windowMs: 60_000, max: 20 });

const MISSION_SLUGS = [
  "advent-first-chapter",
  "advent-three-genres",
  "advent-three-day-streak",
  "advent-ten-chapters",
  "advent-series-complete",
  "easter-egg-bell",
] as const;

export type WinterMissionSlug = (typeof MISSION_SLUGS)[number];

const ClaimSchema = z.object({
  missionSlug: z.enum(MISSION_SLUGS),
});

interface VerifiedWinterProgress {
  winterChapters: number;
  winterDays: number;
  distinctGenres: number;
  completedSeries: number;
  totalVerifiedChapters: number;
}

async function computeVerifiedWinterProgress(
  userId: string,
  startsIso: string | null,
  endsIso: string | null
): Promise<VerifiedWinterProgress> {
  const db = supabaseAdmin as any;
  const startMs = startsIso ? Date.parse(startsIso) : 0;
  const endMs = endsIso ? Date.parse(endsIso) : Number.MAX_SAFE_INTEGER;

  const [prestigeReadsRes, historyRes] = await Promise.all([
    db
      .from("prestige_reads")
      .select("chapter_id, completed_at, chapters:chapter_id(series_id, status)")
      .eq("user_id", userId),
    db
      .from("reading_history")
      .select("chapter_id, series_id, progress, updated_at")
      .eq("user_id", userId)
      .gte("progress", 85),
  ]);

  // Deduplicate completed chapters across prestige_reads & completed reading_history
  const allChapters = new Map<string, { seriesId: string | null; atMs: number }>();

  for (const row of prestigeReadsRes.data ?? []) {
    if (!row?.chapter_id) continue;
    if (row.chapters?.status && row.chapters.status !== "published") continue;
    const atMs = Date.parse(row.completed_at || "") || 0;
    allChapters.set(String(row.chapter_id), {
      seriesId: row.chapters?.series_id ? String(row.chapters.series_id) : null,
      atMs,
    });
  }

  for (const row of historyRes.data ?? []) {
    if (!row?.chapter_id) continue;
    const key = String(row.chapter_id);
    const atMs = Date.parse(row.updated_at || "") || 0;
    const existing = allChapters.get(key);
    if (!existing) {
      allChapters.set(key, {
        seriesId: row.series_id ? String(row.series_id) : null,
        atMs,
      });
    } else if (!existing.seriesId && row.series_id) {
      existing.seriesId = String(row.series_id);
    }
  }

  let winterChapters = 0;
  const winterDaySet = new Set<string>();
  const seriesChapterCounts = new Map<string, number>();

  for (const entry of allChapters.values()) {
    if (entry.seriesId) {
      seriesChapterCounts.set(
        entry.seriesId,
        (seriesChapterCounts.get(entry.seriesId) || 0) + 1
      );
    }
    if (entry.atMs >= startMs && entry.atMs <= endMs) {
      winterChapters += 1;
      const dayKey = new Date(entry.atMs).toISOString().slice(0, 10);
      winterDaySet.add(dayKey);
    }
  }

  const readSeriesIds = Array.from(seriesChapterCounts.keys());
  let distinctGenres = 0;
  let completedSeries = 0;

  if (readSeriesIds.length > 0) {
    const [genresRes, seriesChaptersRes] = await Promise.all([
      db
        .from("series_genres")
        .select("genre_id")
        .in("series_id", readSeriesIds.slice(0, 200)),
      db
        .from("chapters")
        .select("series_id")
        .eq("status", "published")
        .in("series_id", readSeriesIds.slice(0, 200)),
    ]);

    const genreSet = new Set<string>();
    for (const g of genresRes.data ?? []) {
      if (g?.genre_id) genreSet.add(String(g.genre_id));
    }
    distinctGenres = genreSet.size;

    const publishedPerSeries = new Map<string, number>();
    for (const ch of seriesChaptersRes.data ?? []) {
      if (ch?.series_id) {
        const sid = String(ch.series_id);
        publishedPerSeries.set(sid, (publishedPerSeries.get(sid) || 0) + 1);
      }
    }

    for (const [sid, readCount] of seriesChapterCounts.entries()) {
      const totalPub = publishedPerSeries.get(sid) || 0;
      if (totalPub > 0 && readCount >= totalPub) {
        completedSeries += 1;
      }
    }
  }

  return {
    winterChapters,
    winterDays: winterDaySet.size,
    distinctGenres,
    completedSeries,
    totalVerifiedChapters: allChapters.size,
  };
}

function buildMissionsList(
  progress: VerifiedWinterProgress | null,
  claimsMap: Map<string, string>
) {
  const p = progress ?? {
    winterChapters: 0,
    winterDays: 0,
    distinctGenres: 0,
    completedSeries: 0,
    totalVerifiedChapters: 0,
  };

  const seriesOrMilestoneCurrent =
    p.completedSeries >= 1 ? 1 : Math.min(1, Math.floor(p.winterChapters / 25));

  const defs: Array<{
    slug: WinterMissionSlug;
    dayLabel: string;
    title: string;
    description: string;
    ornamentName: string;
    current: number;
    target: number;
    eligible: boolean;
  }> = [
    {
      slug: "advent-first-chapter",
      dayLabel: "Gift I",
      title: "First Candlelit Chapter",
      description: "Complete 1 verified chapter during the Winter Solstice event.",
      ornamentName: "Cranberry Velvet Bauble",
      current: Math.min(1, p.winterChapters),
      target: 1,
      eligible: Boolean(progress && p.winterChapters >= 1),
    },
    {
      slug: "advent-three-genres",
      dayLabel: "Gift II",
      title: "Three-Genre Fireside",
      description: "Read verified chapters across at least 3 distinct catalog genres.",
      ornamentName: "Evergreen Holly Medallion",
      current: Math.min(3, p.distinctGenres),
      target: 3,
      eligible: Boolean(progress && p.distinctGenres >= 3),
    },
    {
      slug: "advent-three-day-streak",
      dayLabel: "Gift III",
      title: "Multi-Day Winter Streak",
      description: "Complete chapters on 3 distinct calendar days during the event window.",
      ornamentName: "Champagne Brass Lantern",
      current: Math.min(3, p.winterDays),
      target: 3,
      eligible: Boolean(progress && p.winterDays >= 3),
    },
    {
      slug: "advent-ten-chapters",
      dayLabel: "Gift IV",
      title: "Solstice Archive Milestone",
      description: "Complete 10 unique published chapters during the winter event.",
      ornamentName: "Silver Frost Snowflake",
      current: Math.min(10, p.winterChapters),
      target: 10,
      eligible: Boolean(progress && p.winterChapters >= 10),
    },
    {
      slug: "advent-series-complete",
      dayLabel: "Gift V",
      title: "Series Finisher",
      description: "Complete every published chapter of 1 series (or 25 winter event chapters).",
      ornamentName: "Sovereign Yule Crown",
      current: seriesOrMilestoneCurrent,
      target: 1,
      eligible: Boolean(progress && (p.completedSeries >= 1 || p.winterChapters >= 25)),
    },
    {
      slug: "easter-egg-bell",
      dayLabel: "Secret",
      title: "The Archive Keeper’s Bell",
      description: "Find and ring the hidden golden bell tucked inside the frosted reading room arch.",
      ornamentName: "North Star Tree Topper",
      current: claimsMap.has("easter-egg-bell") ? 1 : 0,
      target: 1,
      eligible: claimsMap.has("easter-egg-bell"),
    },
  ];

  return defs.map((d) => ({
    ...d,
    claimedAt: claimsMap.get(d.slug) ?? null,
  }));
}

export async function GET(req: NextRequest) {
  if (!readLimiter.check(getClientIp(req)).allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: NO_STORE_HEADERS });
  }

  const db = supabaseAdmin as any;
  const auth = await authenticateBearerUser(req);

  const [eventRes, questsRes, catalogRes] = await Promise.all([
    db.from("prestige_events").select("id, enabled, starts, ends").eq("id", "winter").maybeSingle(),
    db
      .from("achievements")
      .select("id, slug, name, description, is_active, eligibility_rules")
      .in("slug", [
        "quest-winter-wish",
        "quest-holly-gold",
        "quest-midnight-noel",
        "quest-christmas-sovereign",
      ]),
    db
      .from("cosmetic_catalog")
      .select("id, collection, name, slot, is_active, accent_color, secondary_color, unlock_hint, metadata")
      .in("collection", [
        "Winter Wish",
        "Holly & Gold",
        "Midnight Noel",
        "Christmas Sovereign",
      ]),
  ]);

  if (eventRes.error) {
    return NextResponse.json(
      { error: "Seasonal event configuration unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const winterEvent = eventRes.data ?? {
    id: "winter",
    enabled: false,
    starts: null,
    ends: null,
  };

  // Build verified seasonal leaderboard from real public non-banned readers during the event window
  const startIso = winterEvent.starts;
  const endIso = winterEvent.ends;
  let readsQuery = db.from("reading_history").select("user_id, chapter_id, updated_at").gte("progress", 85);
  if (startIso) readsQuery = readsQuery.gte("updated_at", startIso);
  if (endIso) readsQuery = readsQuery.lte("updated_at", endIso);

  let prestigeReadsQuery = db.from("prestige_reads").select("user_id, chapter_id, completed_at");
  if (startIso) prestigeReadsQuery = prestigeReadsQuery.gte("completed_at", startIso);
  if (endIso) prestigeReadsQuery = prestigeReadsQuery.lte("completed_at", endIso);

  const [winHistoryRes, winPrestigeRes, allClaimsRes] = await Promise.all([
    readsQuery.limit(2000),
    prestigeReadsQuery.limit(2000),
    db
      .from("christmas_event_claims")
      .select("user_id, mission_slug")
      .eq("event_id", "winter")
      .limit(2000),
  ]);

  const perUserChapters = new Map<string, Set<string>>();
  for (const r of winPrestigeRes.data ?? []) {
    if (!r?.user_id || !r?.chapter_id) continue;
    const uid = String(r.user_id);
    if (!perUserChapters.has(uid)) perUserChapters.set(uid, new Set());
    perUserChapters.get(uid)!.add(String(r.chapter_id));
  }
  for (const r of winHistoryRes.data ?? []) {
    if (!r?.user_id || !r?.chapter_id) continue;
    const uid = String(r.user_id);
    if (!perUserChapters.has(uid)) perUserChapters.set(uid, new Set());
    perUserChapters.get(uid)!.add(String(r.chapter_id));
  }

  const perUserClaims = new Map<string, number>();
  for (const c of allClaimsRes.data ?? []) {
    if (!c?.user_id) continue;
    const uid = String(c.user_id);
    perUserClaims.set(uid, (perUserClaims.get(uid) || 0) + 1);
  }

  const candidateIds = Array.from(
    new Set([...perUserChapters.keys(), ...perUserClaims.keys()])
  );

  let leaderboard: Array<{
    place: number;
    userId: string;
    username: string | null;
    displayName: string;
    avatarUrl: string | null;
    winterChapters: number;
    ornamentsLit: number;
  }> = [];

  if (candidateIds.length > 0) {
    const { data: publicProfiles } = await db
      .from("profiles")
      .select("user_id, username, display_name, avatar_url, profile_visibility, show_statistics, is_banned")
      .in("user_id", candidateIds.slice(0, 250));

    const scored = (publicProfiles ?? [])
      .filter(
        (p: any) =>
          !p.is_banned &&
          p.profile_visibility === "public" &&
          p.show_statistics !== false
      )
      .map((p: any) => {
        const uid = String(p.user_id);
        return {
          userId: uid,
          username: p.username ?? null,
          displayName: p.display_name || p.username || "Reader",
          avatarUrl: p.avatar_url ?? null,
          winterChapters: perUserChapters.get(uid)?.size ?? 0,
          ornamentsLit: perUserClaims.get(uid) ?? 0,
        };
      })
      .filter((row: any) => row.winterChapters > 0 || row.ornamentsLit > 0)
      .sort((a: any, b: any) => {
        if (b.winterChapters !== a.winterChapters) return b.winterChapters - a.winterChapters;
        return b.ornamentsLit - a.ornamentsLit;
      })
      .slice(0, 20)
      .map((row: any, idx: number) => ({
        place: idx + 1,
        ...row,
      }));

    leaderboard = scored;
  }

  let progress: VerifiedWinterProgress | null = null;
  const userClaims = new Map<string, string>();
  const ownedCosmeticIds = new Set<string>();
  let viewerDisplayName: string | null = null;

  if (auth) {
    const [computedProgress, myClaimsRes, myEntRes, myAchRes, myProfRes] = await Promise.all([
      computeVerifiedWinterProgress(auth.userId, winterEvent.starts, winterEvent.ends),
      db
        .from("christmas_event_claims")
        .select("mission_slug, claimed_at")
        .eq("user_id", auth.userId)
        .eq("event_id", "winter"),
      db
        .from("cosmetic_entitlements")
        .select("cosmetic_id, status")
        .eq("user_id", auth.userId)
        .eq("status", "active"),
      db
        .from("user_achievements")
        .select("achievement_type")
        .eq("user_id", auth.userId),
      db
        .from("profiles")
        .select("display_name, username")
        .eq("user_id", auth.userId)
        .maybeSingle(),
    ]);

    progress = computedProgress;
    viewerDisplayName =
      myProfRes.data?.display_name || myProfRes.data?.username || "Reader";

    for (const row of myClaimsRes.data ?? []) {
      if (row?.mission_slug) userClaims.set(String(row.mission_slug), String(row.claimed_at));
    }

    if (auth.isAdmin) {
      for (const item of catalogRes.data ?? []) {
        if (item?.is_active) ownedCosmeticIds.add(String(item.id));
      }
    } else {
      for (const e of myEntRes.data ?? []) {
        if (e?.cosmetic_id) ownedCosmeticIds.add(String(e.cosmetic_id));
      }
      const earnedSlugs = new Set<string>(
        (myAchRes.data ?? []).map((a: any) => String(a.achievement_type || ""))
      );
      for (const item of catalogRes.data ?? []) {
        const edition = item?.metadata?.edition;
        if (edition && earnedSlugs.has(`quest-${edition}`)) {
          ownedCosmeticIds.add(String(item.id));
        }
      }
    }
  }

  const missions = buildMissionsList(progress, userClaims);

  const questsBySlug = new Map<string, any>();
  for (const q of questsRes.data ?? []) {
    questsBySlug.set(String(q.slug), q);
  }

  const collectionOrder = [
    {
      edition: "winter-wish",
      name: "Winter Wish",
      questSlug: "quest-winter-wish",
      tagline: "Delicate snowflake halo, icy silver accents & frost crystal inlays.",
    },
    {
      edition: "holly-gold",
      name: "Holly & Gold",
      questSlug: "quest-holly-gold",
      tagline: "Sculpted evergreen wreath, antique champagne-gold filigree & cranberry berries.",
    },
    {
      edition: "midnight-noel",
      name: "Midnight Noel",
      questSlug: "quest-midnight-noel",
      tagline: "Deep winter sky enamel, candlelit brass & luminous star crown.",
    },
    {
      edition: "christmas-sovereign",
      name: "Christmas Sovereign",
      questSlug: "quest-christmas-sovereign",
      tagline: "Deep evergreen & 24K champagne-gold royal crest, nameplate & sovereign crown.",
    },
  ];

  const collections = collectionOrder.map((c) => {
    const q = questsBySlug.get(c.questSlug);
    const items = (catalogRes.data ?? []).filter(
      (i: any) => i?.metadata?.edition === c.edition
    );
    const ownedCount = items.filter((i: any) => ownedCosmeticIds.has(String(i.id))).length;
    return {
      edition: c.edition,
      name: c.name,
      tagline: c.tagline,
      questActive: Boolean(q?.is_active),
      rules: q?.eligibility_rules ?? null,
      pieceCount: items.length,
      owned: items.length > 0 && ownedCount === items.length,
      isAdminUnlocked: Boolean(auth?.isAdmin),
    };
  });

  return NextResponse.json(
    {
      serverNow: Date.now(),
      event: winterEvent,
      authenticated: Boolean(auth),
      viewerDisplayName,
      progress,
      missions,
      collections,
      leaderboard,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  if (!claimLimiter.check(getClientIp(req)).allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: NO_STORE_HEADERS });
  }

  const auth = await authenticateBearerUser(req);
  if (!auth) {
    return NextResponse.json({ error: "Sign in required to claim rewards" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const parsed = ClaimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Unknown mission" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const db = supabaseAdmin as any;
  const { data: winterEvent, error: evErr } = await db
    .from("prestige_events")
    .select("id, enabled, starts, ends")
    .eq("id", "winter")
    .maybeSingle();

  if (evErr || !winterEvent) {
    return NextResponse.json({ error: "Event unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const now = Date.now();
  const startsMs = winterEvent.starts ? Date.parse(winterEvent.starts) : 0;
  const endsMs = winterEvent.ends ? Date.parse(winterEvent.ends) : 0;
  const isOpen = Boolean(winterEvent.enabled && now >= startsMs && now < endsMs);

  if (!isOpen) {
    return NextResponse.json(
      { error: "The Winter Solstice event window is not currently open for claims." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const { data: profileRow } = await db
    .from("profiles")
    .select("is_banned")
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (profileRow?.is_banned) {
    return NextResponse.json({ error: "Account ineligible" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const missionSlug = parsed.data.missionSlug;

  // Check if already claimed (idempotent duplicate protection)
  const { data: existingClaim } = await db
    .from("christmas_event_claims")
    .select("claimed_at")
    .eq("user_id", auth.userId)
    .eq("event_id", "winter")
    .eq("mission_slug", missionSlug)
    .maybeSingle();

  if (existingClaim?.claimed_at) {
    return NextResponse.json(
      { ok: true, alreadyClaimed: true, claimedAt: existingClaim.claimed_at },
      { headers: NO_STORE_HEADERS }
    );
  }

  // Server-authoritative eligibility check (never trust client progress)
  if (missionSlug !== "easter-egg-bell") {
    const progress = await computeVerifiedWinterProgress(
      auth.userId,
      winterEvent.starts,
      winterEvent.ends
    );
    const evaluated = buildMissionsList(progress, new Map()).find(
      (m) => m.slug === missionSlug
    );
    if (!evaluated?.eligible) {
      return NextResponse.json(
        { error: "Mission requirements are not yet complete in verified reading records." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
  }

  const { data: inserted, error: insErr } = await db
    .from("christmas_event_claims")
    .upsert(
      {
        user_id: auth.userId,
        event_id: "winter",
        mission_slug: missionSlug,
      },
      { onConflict: "user_id,event_id,mission_slug", ignoreDuplicates: true }
    )
    .select("claimed_at")
    .maybeSingle();

  if (insErr) {
    return NextResponse.json({ error: "Could not record claim" }, { status: 500, headers: NO_STORE_HEADERS });
  }

  // Reconcile any newly qualified active prestige quests (e.g. quest-winter-wish)
  await db.rpc("prestige_award", { uid: auth.userId }).catch(() => {});

  return NextResponse.json(
    {
      ok: true,
      alreadyClaimed: !inserted,
      claimedAt: inserted?.claimed_at ?? new Date().toISOString(),
    },
    { headers: NO_STORE_HEADERS }
  );
}
