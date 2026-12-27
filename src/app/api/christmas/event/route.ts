import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import {
  NO_STORE_HEADERS,
  createRateLimiter,
  getClientIp,
  readBoundedJson,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const readLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });
const claimLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });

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

async function computeVerifiedWinterProgress(userId: string): Promise<VerifiedWinterProgress> {
  const { data, error } = await (supabaseAdmin.rpc as any)("winter_progress", { uid: userId });
  if (error || !data) throw Error("Verified winter progress unavailable");
  return data;
}

function buildMissionsList(
  progress: VerifiedWinterProgress | null,
  claims: Map<string, string>,
  config: { targets: number[]; crownDays: number },
  isAdmin = false,
) {
  const [first, genres, ritual, archive, crown, bell] = config.targets;
  const chapters = progress?.winterChapters ?? 0;
  const days = progress?.winterDays ?? 0;
  const gifts = MISSION_SLUGS.slice(0, 5).filter((slug) => claims.has(slug)).length;
  const missions = [
    [
      "Gift I",
      "Candlelit Reading",
      `Complete ${first} new verified chapters.`,
      "Cranberry Velvet Bauble",
      chapters,
      first,
    ],
    [
      "Gift II",
      "Five-Genre Fireside",
      `Explore ${genres} genres in verified winter chapters.`,
      "Evergreen Holly Medallion",
      progress?.distinctGenres ?? 0,
      genres,
    ],
    [
      "Gift III",
      "Winter Ritual",
      `Read on ${ritual} different UTC days.`,
      "Champagne Brass Lantern",
      days,
      ritual,
    ],
    [
      "Gift IV",
      "Solstice Archive",
      `Complete ${archive} new verified chapters.`,
      "Silver Frost Snowflake",
      chapters,
      archive,
    ],
    [
      "Gift V",
      "Yule Crown",
      `Read ${crown} new verified chapters over at least ${config.crownDays} UTC days. You have ` +
        days +
        " active days.",
      "Sovereign Yule Crown",
      chapters,
      crown,
    ],
    [
      "Secret",
      "The Archive Keeper’s Bell",
      "Unwrap all five gifts, then ring the golden bell.",
      "North Star Tree Topper",
      gifts,
      bell,
    ],
  ] as const;
  return missions.map(([dayLabel, title, description, ornamentName, value, target], index) => {
    const slug = MISSION_SLUGS[index];
    return {
      slug,
      dayLabel,
      title,
      description,
      ornamentName,
      target,
      current: isAdmin ? target : Math.min(value, target),
      eligible: Boolean(
        isAdmin ||
          (progress &&
            value >= target &&
            (slug !== "advent-series-complete" || days >= config.crownDays)),
      ),
      claimedAt: claims.get(slug) ?? null,
    };
  });
}

export async function GET(req: NextRequest) {
  if (!readLimiter.check(getClientIp(req)).allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const db = supabaseAdmin as any;
    const auth = await authenticateBearerUser(req);

    const [contract, eventsRes, questsRes, catalogRes] = await Promise.all([
      db.rpc("winter_contract"),
      db
        .from("prestige_events")
        .select("id, enabled, starts, ends")
        .in("id", ["winter", "new_year"]),
      db
        .from("achievements")
        .select("id, slug, name, description, is_active, eligibility_rules")
        .in("slug", [
          "quest-winter-wish",
          "quest-holly-gold",
          "quest-midnight-noel",
          "quest-christmas-sovereign",
          "quest-first-dawn-2027",
        ]),
      db
        .from("cosmetic_catalog")
        .select(
          "id, collection, name, slot, is_active, accent_color, secondary_color, unlock_hint, metadata",
        )
        .in("collection", [
          "Winter Wish",
          "Holly & Gold",
          "Midnight Noel",
          "Christmas Sovereign",
          "First Dawn 2027",
        ]),
    ]);

    if (!contract.data || eventsRes.error || questsRes.error || catalogRes.error) {
      return NextResponse.json(
        { error: "Seasonal event configuration unavailable" },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    const eventsList: any[] = eventsRes.data ?? [];
    const winterEvent = eventsList.find((e) => e.id === "winter") ?? {
      id: "winter",
      enabled: false,
      starts: null,
      ends: null,
    };
    const newYearEvent = eventsList.find((e) => e.id === "new_year") ?? {
      id: "new_year",
      enabled: false,
      starts: null,
      ends: null,
    };

    const { data: leaderboard, error: boardError } = await db.rpc("winter_leaders");
    if (boardError) throw Error("Winter standings unavailable");

    let progress: VerifiedWinterProgress | null = null;
    const userClaims = new Map<string, string>();
    const ownedCosmeticIds = new Set<string>();
    let viewerDisplayName: string | null = null;

    if (auth) {
      const [computedProgress, myClaimsRes, rights, myProfRes] = await Promise.all([
        computeVerifiedWinterProgress(auth.userId),
        db
          .from("christmas_event_claims")
          .select("mission_slug, claimed_at")
          .eq("user_id", auth.userId)
          .eq("event_id", "winter"),
        db.rpc("prestige_access", { ids: [auth.userId] }),
        db
          .from("profiles")
          .select("display_name, username")
          .eq("user_id", auth.userId)
          .maybeSingle(),
      ]);

      progress = computedProgress;
      viewerDisplayName = myProfRes.data?.display_name || myProfRes.data?.username || "Reader";

      for (const row of myClaimsRes.data ?? []) {
        if (row?.mission_slug) userClaims.set(String(row.mission_slug), String(row.claimed_at));
      }

      if (rights.error || myClaimsRes.error) throw Error("Cannot verify winter inventory");
      for (const id of rights.data?.[auth.userId]?.ids ?? []) ownedCosmeticIds.add(id);
    }

    const missions = buildMissionsList(progress, userClaims, contract.data, Boolean(auth?.isAdmin));

    const questsBySlug = new Map<string, any>();
    for (const q of questsRes.data ?? []) {
      questsBySlug.set(String(q.slug), q);
    }

    const collectionOrder = [
      {
        edition: "winter-wish",
        name: "Winter Wish",
        season: "winter",
        questSlug: "quest-winter-wish",
        tagline: "Delicate snowflake halo, icy silver accents & frost crystal inlays.",
      },
      {
        edition: "holly-gold",
        name: "Holly & Gold",
        season: "winter",
        questSlug: "quest-holly-gold",
        tagline: "Sculpted evergreen wreath, antique champagne-gold filigree & cranberry berries.",
      },
      {
        edition: "midnight-noel",
        name: "Midnight Noel",
        season: "winter",
        questSlug: "quest-midnight-noel",
        tagline: "Deep winter sky enamel, candlelit brass & luminous star crown.",
      },
      {
        edition: "christmas-sovereign",
        name: "Christmas Sovereign",
        season: "winter",
        questSlug: "quest-christmas-sovereign",
        tagline: "Deep evergreen & 24K champagne-gold royal crest, nameplate & sovereign crown.",
      },
      {
        edition: "first-dawn-2027",
        name: "First Dawn 2027",
        season: "new_year",
        questSlug: "quest-first-dawn-2027",
        tagline:
          "New Year 2027 midnight astral clockwork crest, champagne fireworks & golden dawn filigree.",
      },
    ];

    const collections = collectionOrder.map((c) => {
      const q = questsBySlug.get(c.questSlug);
      const items = (catalogRes.data ?? []).filter((i: any) => i?.metadata?.edition === c.edition);
      const ownedCount = items.filter((i: any) => ownedCosmeticIds.has(String(i.id))).length;
      return {
        edition: c.edition,
        name: c.name,
        season: c.season,
        tagline: c.tagline,
        questActive: Boolean(q?.is_active),
        rules: q?.eligibility_rules ?? null,
        pieceCount: items.length ? items.length + 1 : 9,
        owned: items.length >= 8 && ownedCount === items.length,
      };
    });

    return NextResponse.json(
      {
        serverNow: Date.now(),
        event: winterEvent,
        newYearEvent,
        authenticated: Boolean(auth),
        isAdmin: Boolean(auth?.isAdmin),
        viewerDisplayName,
        progress,
        missions,
        collections,
        leaderboard,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("[GET /api/christmas/event] unexpected error:", err);
    return NextResponse.json(
      { error: "Temporary error loading seasonal event" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(req: NextRequest) {
  if (!claimLimiter.check(getClientIp(req)).allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const auth = await authenticateBearerUser(req);
    if (!auth) {
      return NextResponse.json(
        { error: "Please sign in to claim seasonal rewards." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const bodyRes = await readBoundedJson(req, 8 * 1024);
    if (!bodyRes.ok) {
      return NextResponse.json(
        { error: bodyRes.error },
        { status: bodyRes.status, headers: NO_STORE_HEADERS },
      );
    }

    const parsed = ClaimSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Unknown mission" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const db = supabaseAdmin as any;
    if (!auth.verified)
      return NextResponse.json(
        { error: "Verify your account first." },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    const { data, error } = await db.rpc("claim_ornament", {
      uid: auth.userId,
      mission: parsed.data.missionSlug,
    });
    if (error) throw Error("Claim unavailable");
    return NextResponse.json(
      data ?? { error: "Check the event window and mission requirements." },
      { status: data ? 200 : 403, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("[POST /api/christmas/event] unexpected error:", err);
    return NextResponse.json(
      { error: "Unexpected error while claiming reward." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
