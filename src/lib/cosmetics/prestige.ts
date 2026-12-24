import { pathSteps, pathHint } from "./path";
import type { CosmeticItem, CosmeticRarity, CosmeticSlot, VipTierId } from "./catalog";

export const metrics = {
  uniqueChapters: "unique chapters",
  completedSeries: "completed series",
  distinctGenres: "genres",
  accountAgeDays: "days of membership",
  distinctActiveDays: "active days",
  contributions: "reviewed contributions",
  eventChapters: "new event chapters",
  eventDays: "event days",
};
export type Conditions = Partial<Record<keyof typeof metrics, number>>;
type Policy = Conditions | VipTierId | "creator" | "purchase" | 1 | 2 | 3;
type Design = [string, string, string, string, string, Policy];
const chapters = (n: number) => ({ uniqueChapters: n });
const designs: Partial<Record<CosmeticRarity, Design[]>> = {
  uncommon: [
    ["Reed Courier", "Reed", "82c3ac", "e2be87", "sway", chapters(500)],
    ["Ember Post", "Flint", "ed8663", "f2c891", "spark", chapters(750)],
    ["Kite Keeper", "Kite", "78bada", "eedbbb", "rise", chapters(1000)],
    [
      "Cedar Gate",
      "Cedar",
      "6ea878",
      "ddae70",
      "unfold",
      { accountAgeDays: 90, distinctActiveDays: 20 },
    ],
  ],
  rare: [
    ["Heron Crossing", "Heron", "94c4d9", "ece1c2", "glide", chapters(1500)],
    ["Bluebell Court", "Bell", "879ded", "e3d1ac", "sway", chapters(2000)],
    ["Copper Compass", "Compass", "cc795c", "efc694", "orbit", chapters(2500)],
    [
      "Pearl Diver",
      "Shell",
      "52c8bc",
      "efd7d3",
      "bloom",
      { completedSeries: 3, distinctGenres: 8 },
    ],
  ],
  epic: [
    ["Sunken Key", "Key", "47ada7", "e4b878", "turn", chapters(3000)],
    ["Violet Moth", "Moth", "bb89df", "edcaa5", "unfold", chapters(4000)],
    ["Lantern Fleet", "Lantern", "ef8561", "eec078", "rise", chapters(5000)],
    [
      "Owl Watch",
      "Owl",
      "9aa4d6",
      "f8cca0",
      "settle",
      { distinctActiveDays: 140, accountAgeDays: 240 },
    ],
    [
      "Briar Atlas",
      "Briar",
      "ca8398",
      "bfc888",
      "sway",
      { distinctGenres: 18, completedSeries: 8 },
    ],
    ["Ivory Stag", "Stag", "9abb98", "efdec5", "lift", { completedSeries: 15 }],
  ],
  legendary: [
    ["Storm Harp", "Harp", "68aed0", "e4ba71", "glide", chapters(6000)],
    ["Ruby Vessel", "Chalice", "df456b", "e7c392", "spark", chapters(7500)],
    ["Sable Wings", "Raven", "9098c6", "bdcfe1", "unfold", chapters(9500)],
    [
      "Timekeeper",
      "Hourglass",
      "ab90d6",
      "e6bd84",
      "turn",
      { accountAgeDays: 540, distinctActiveDays: 240 },
    ],
    [
      "Saffron Court",
      "Iris",
      "ee9654",
      "ffe3ad",
      "bloom",
      { completedSeries: 25, distinctGenres: 20 },
    ],
    ["Silver Quill", "Quill", "86acc3", "dadfee", "trace", { contributions: 10 }],
  ],
  mythic: [
    ["Inkbound Eclipse", "Eclipse", "8495a8", "e4dccd", "trace", chapters(10000)],
    ["Crimson Sovereign", "Sabre", "e74451", "e9b67b", "strike", chapters(25000)],
    ["Astral Codex", "Orrery", "83a4f3", "efcf89", "orbit", chapters(50000)],
    ["Abyssal Monarch", "Kraken", "4189c8", "a6dade", "tide", chapters(100000)],
    [
      "Moonlit Lotus",
      "Lotus",
      "e3a2c0",
      "dce9f3",
      "bloom",
      { accountAgeDays: 730, distinctActiveDays: 365 },
    ],
    [
      "Jade Serpent",
      "Serpent",
      "41ba93",
      "daaa71",
      "coil",
      { completedSeries: 50, distinctGenres: 24 },
    ],
    ["Frostbound Relic", "Glacier", "89dfff", "d9e9fa", "split", { contributions: 30 }],
    [
      "Gilded Chronicle",
      "Script",
      "d3a058",
      "f4d793",
      "unfold",
      { completedSeries: 75, distinctGenres: 25, distinctActiveDays: 400 },
    ],
    ["Eternal Phoenix", "Phoenix", "ec6134", "ffbd79", "rise", "supporter"],
    ["Obsidian Revenant", "Shard", "8b78a2", "b2bfd1", "fracture", "empress"],
  ],
  divine: [
    [
      "Divine Aurora",
      "Aurora",
      "71ddbe",
      "c7d9ff",
      "tide",
      { accountAgeDays: 1460, distinctActiveDays: 800 },
    ],
    [
      "Heavenly Dragon",
      "Dragon",
      "48b7a9",
      "f1c584",
      "coil",
      { completedSeries: 150, distinctGenres: 28 },
    ],
    [
      "Eternal Dominion",
      "Citadel",
      "a793d4",
      "e9bd67",
      "lift",
      { uniqueChapters: 100000, completedSeries: 100 },
    ],
    ["Celestial Throne", "Throne", "9cacf9", "ffdc90", "settle", "empress"],
    ["Primordial Void", "Void", "7864c7", "c6c4e7", "implosion", "founder"],
  ],
  god_emperor: [
    ["Supreme God Emperor", "Imperial", "9d4618", "ffda73", "ascend", 1],
    ["Eternal God Emperor", "Regalia", "963558", "d6edff", "cross", 2],
    ["Ascendant God Emperor", "Tablet", "207b68", "dc9868", "turn", 3],
  ],
  creator: [["MommyScans Creator", "Monogram", "bd9c5e", "e6e9f5", "engrave", "creator"]],
  limited: [
    ["Dr. Doomsday", "Doomsday", "108548", "b8c4d0", "strike", { eventChapters: 75, eventDays: 10 }],
    ["Doomsday Mantle", "Mantle", "0d753e", "e5bc72", "drape", "purchase"],
    ["Throne of Doomsday", "Bastion", "18a85c", "cfd9e2", "summon", "purchase"],
    ["Winter Wish", "Snow", "95dbff", "dfebff", "split", { eventChapters: 50, eventDays: 7 }],
    ["Holly & Gold", "Holly", "a52639", "d9b674", "sway", { eventChapters: 40, eventDays: 8 }],
    ["Midnight Noel", "Candle", "6689c4", "ffe0a6", "kindle", { eventChapters: 65, eventDays: 12 }],
    [
      "Christmas Sovereign",
      "YuleCrown",
      "103c2f",
      "d9b674",
      "ascend",
      { eventChapters: 90, eventDays: 14 },
    ],
    [
      "First Dawn 2027",
      "SolsticeClock",
      "1b3556",
      "f3cf7a",
      "orbit",
      { eventChapters: 50, eventDays: 7 },
    ],
  ],
};
const slots: Record<CosmeticSlot, string> = {
  avatar_decoration: "Halo",
  profile_frame: "Surround",
  nameplate: "Plaque",
  name_style: "Lettering",
  tag: "Mark",
  title: "Title",
  achievement_badge: "Seal",
  profile_effect: "Reveal",
};
const PERSISTED_EDITION_IDS: Record<string, string> = {
  "Dr. Doomsday": "iron-oath",
  "Doomsday Mantle": "emerald-dominion",
  "Throne of Doomsday": "throne-of-doom",
};
const originals = Object.entries(designs).flatMap(([tier, rows]) =>
  rows.map(([name, mark, dye, metal, motion, policy], index) => {
    // Persisted IDs must continue to match existing equipment and grants.
    const id =
      policy === "creator"
        ? "vnrscans-creator"
        : (PERSISTED_EDITION_IDS[name] ?? name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
    const rule = typeof policy === "object" ? policy : null;
    const rank = typeof policy === "number" ? policy : null;
    const event =
      tier === "limited"
        ? index < 3
          ? "sovereign"
          : index < 7
            ? "winter"
            : "new_year"
        : null;
    const vip =
      policy === "supporter" || policy === "empress" || policy === "founder" ? policy : null;
    const hint = rule
      ? Object.entries(rule)
          .map(([k, n]) => n.toLocaleString("en-US") + " " + metrics[k as keyof Conditions])
          .join(" + ")
      : rank
        ? "While ranked #" + rank + " on a current season leaderboard or a qualifying live board"
        : vip
          ? "Active paid " +
            { supporter: "Supporter VIP", empress: "Empress Patron", founder: "Royal Founder" }[
              vip
            ] +
            " or higher"
          : policy === "creator"
            ? "Administrator role required"
            : "Proposed USD $10 per complete set";
    return {
      id,
      name,
      mark,
      dye: "#" + dye,
      metal: "#" + metal,
      motion,
      policy,
      rule,
      rank,
      event,
      vip,
      hint,
      index,
      rarity: tier as CosmeticRarity,
    };
  }),
);
export const editions = [...originals, ...pathSteps.map(p => ({
  id:p.id, name:p.name, mark:p.mark, dye:"#"+p.dye, metal:"#"+p.metal, index:p.step-1,
  motion:["rise","unfold","orbit","bloom","ascend"][(p.step-1)%5], policy:p.track==="ancestor"?"creator" as const:"path" as const,
  rule:null, rank:null, event:null, vip:null, rarity:p.rarity, hint:pathHint(p),
}))];
export const prestigeItems: CosmeticItem[] = editions.flatMap((e) =>
  (Object.keys(slots) as CosmeticSlot[]).map((slot): CosmeticItem => {
    const id = "p-" + e.id + "-" + slot;
    return {
      id,
      slug: id,
      edition: e.id,
      collection: e.name,
      name: e.name + " " + slots[slot],
      slot,
      rarity: e.rarity,
      description: e.mark + " inlay · " + e.name + " collection",
      unlockHint: e.hint,
      eligibilityType: e.policy === "path" ? "achievement" : e.rule
        ? "achievement"
        : e.vip
          ? "vip"
          : e.rank
            ? "rank"
            : e.policy === "creator"
              ? "creator"
              : "purchase",
      requiredAchievementSlug: e.rule ? "quest-" + e.id : undefined,
      vipMinTier: e.vip ?? undefined,
      animated: true,
      accentColor: e.dye,
      secondaryColor: e.metal,
      permanentOnVipEnd: !e.vip && !e.rank && e.policy !== "creator",
      displayLabel: slot === "tag" ? (e.id === "vnrscans-creator" ? "MommyScans" : e.mark) : slot === "title" ? e.name : undefined,
      nameStyle:
        slot === "name_style"
          ? {
              fontClass: e.index % 3 === 1 ? "display" : "serif",
              colorDark: e.metal,
              colorLight: "#283541",
            }
          : undefined,
      isActive: true,
      version: 3,
      motion: e.motion,
      rank: e.rank ?? undefined,
    };
  }),
);
