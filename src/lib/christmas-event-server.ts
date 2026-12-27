import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runWithServerCache } from "@/lib/catalog-cache";
import type { WinterMissionSlug } from "@/app/api/christmas/event/route";

const MISSION_SLUGS: readonly WinterMissionSlug[] = [
  "advent-first-chapter",
  "advent-three-genres",
  "advent-three-day-streak",
  "advent-ten-chapters",
  "advent-series-complete",
  "easter-egg-bell",
];

function buildAnonMissions(config: { targets: number[]; crownDays: number }) {
  const [first, genres, ritual, archive, crown, bell] = config.targets;
  const defs = [
    [
      "Gift I",
      "Candlelit Reading",
      `Complete ${first} new verified chapters.`,
      "Cranberry Velvet Bauble",
      first,
    ],
    [
      "Gift II",
      "Five-Genre Fireside",
      `Explore ${genres} genres in verified winter chapters.`,
      "Evergreen Holly Medallion",
      genres,
    ],
    [
      "Gift III",
      "Winter Ritual",
      `Read on ${ritual} different UTC days.`,
      "Champagne Brass Lantern",
      ritual,
    ],
    [
      "Gift IV",
      "Solstice Archive",
      `Complete ${archive} new verified chapters.`,
      "Silver Frost Snowflake",
      archive,
    ],
    [
      "Gift V",
      "Yule Crown",
      `Read ${crown} new verified chapters over at least ${config.crownDays} UTC days. You have 0 active days.`,
      "Sovereign Yule Crown",
      crown,
    ],
    [
      "Secret",
      "The Archive Keeper’s Bell",
      "Unwrap all five gifts, then ring the golden bell.",
      "North Star Tree Topper",
      bell,
    ],
  ] as const;

  return defs.map(([dayLabel, title, description, ornamentName, target], i) => ({
    slug: MISSION_SLUGS[i],
    dayLabel,
    title,
    description,
    ornamentName,
    target,
    current: 0,
    eligible: false,
    claimedAt: null,
  }));
}

export async function loadPublicWinterEventInitialData() {
  return runWithServerCache(
    async () => {
      try {
        const db = supabaseAdmin as any;
        const [contract, eventsRes, questsRes, catalogRes, boardRes] = await Promise.all([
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
              "id, collection, name, slot, is_active, accent_color, secondary_color, unlock_hint, metadata"
            )
            .in("collection", [
              "Winter Wish",
              "Holly & Gold",
              "Midnight Noel",
              "Christmas Sovereign",
              "First Dawn 2027",
            ]),
          db.rpc("winter_leaders"),
        ]);

        if (!contract.data || eventsRes.error || questsRes.error || catalogRes.error) {
          return null;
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
            tagline:
              "Sculpted evergreen wreath, antique champagne-gold filigree & cranberry berries.",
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
            tagline:
              "Deep evergreen & 24K champagne-gold royal crest, nameplate & sovereign crown.",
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
          const items = (catalogRes.data ?? []).filter(
            (i: any) => i?.metadata?.edition === c.edition
          );
          return {
            edition: c.edition,
            name: c.name,
            season: c.season,
            tagline: c.tagline,
            questActive: Boolean(q?.is_active),
            rules: q?.eligibility_rules ?? null,
            pieceCount: items.length ? items.length + 1 : 9,
            owned: false,
          };
        });

        return {
          serverNow: Date.now(),
          event: winterEvent,
          newYearEvent,
          authenticated: false,
          isAdmin: false,
          viewerDisplayName: null,
          progress: null,
          missions: buildAnonMissions(contract.data),
          collections,
          leaderboard: Array.isArray(boardRes.data) ? boardRes.data : [],
        };
      } catch {
        return null;
      }
    },
    ["public-winter-event-initial-v1"],
    { revalidate: 60, tags: ["winter-event"] }
  );
}
