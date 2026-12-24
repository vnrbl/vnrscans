import type { CosmeticRarity } from "./catalog";

export const qiForLevel = (level: number) => 4 * (level - 1) ** 2;
export const levelForQi = (qi: number) =>
  Math.min(100, Math.floor(Math.sqrt(Math.max(0, qi)) / 2) + 1);
export const qiSources = [
  ["Finish a new verified chapter", 50],
  ["Follow a series", 15],
  ["Rate a series", 50],
  ["Post a qualifying comment", 25],
] as const;

export type PathStep = {
  name: string;
  id: string;
  mark: string;
  dye: string;
  metal: string;
  rarity: CosmeticRarity;
  track: "tier" | "realm" | "ancestor";
  step: number;
  chapters: number;
  days: number;
  level: number;
};
type Die = [string, string, string, string, CosmeticRarity];
const tierDies: [...Die, number, number][] = [
  ["Bronze Sparrow", "Quill", "d2774d", "ffbf8d", "uncommon", 3, 1],
  ["Silver Crane", "Heron", "678eb6", "e6fbff", "rare", 12, 3],
  ["Golden Tiger", "Sabre", "c37d32", "ffe59a", "epic", 30, 6],
  ["Jade Viper", "Serpent", "25ab87", "bafbd9", "legendary", 65, 12],
  ["Star Phoenix", "Phoenix", "a059cf", "f6ccff", "mythic", 140, 21],
  ["Empyrean Dragon", "Dragon", "d65a43", "ffda70", "god_emperor", 300, 35],
];
const realmDies: Die[] = [
  ["Qi Gathering", "Reed", "67bd99", "b1ffe4", "uncommon"],
  ["Foundation", "Cedar", "3387a4", "b5f9ff", "rare"],
  ["Golden Core", "Orrery", "dc8b2b", "ffdf85", "epic"],
  ["Nascent Soul", "Lotus", "ba64ab", "ffdcfb", "legendary"],
  ["Spirit Severing", "Shard", "606def", "c9e4ff", "mythic"],
  ["Void Refinement", "Void", "8750bb", "d4c5ff", "mythic"],
  ["Dao Integration", "Script", "2b9c8a", "f8edb2", "divine"],
  ["Tribulation", "Glacier", "3367bf", "a9eaff", "divine"],
  ["True Immortal", "Aurora", "48aab8", "fffccd", "god_emperor"],
  ["Celestial Sovereign", "Throne", "d65e29", "ffdf74", "god_emperor"],
  ["Primordial Dao Ancestor", "Ancestor", "7e40ca", "ffe28a", "creator"],
];
function step(
  [name, mark, dye, metal, rarity]: Die,
  index: number,
  track: PathStep["track"],
  chapters = 0,
  days = 0,
): PathStep {
  return {
    name,
    id: name.toLowerCase().replaceAll(" ", "-"),
    mark,
    dye,
    metal,
    rarity,
    track,
    step: index + 1,
    chapters,
    days,
    level: track === "realm" ? 1 + index * 10 : 0,
  };
}
export const tiers = tierDies.map(([name, mark, dye, metal, rarity, chapters, days], i) =>
  step([name, mark, dye, metal, rarity], i, "tier", chapters, days),
);
export const realms = realmDies.slice(0, -1).map((die, i) => step(die, i, "realm"));
export const ancestor = step(realmDies[realmDies.length - 1], 10, "ancestor");
export const pathSteps = [...tiers, ...realms, ancestor];
export const realmAt = (level: number) =>
  realms[Math.floor((Math.min(100, Math.max(1, level)) - 1) / 10)];
export const pathHint = (p: PathStep) =>
  p.track === "ancestor"
    ? "Administrator role required"
    : p.track === "tier"
      ? "Read " +
        p.chapters +
        " new verified chapters on " +
        p.days +
        (p.days === 1
          ? " UTC day this season."
          : " different UTC days this season. Claim each earlier rank first.")
      : "Reach level " +
        p.level +
        " (" +
        qiForLevel(p.level).toLocaleString("en-US") +
        " Qi) and claim this realm in Cultivation.";
export type Progress = {
  season: number;
  admin: boolean;
  qi: number;
  level: number;
  chapters: number;
  days: number;
  tier: number;
  claimed: string[];
};
export type RankSummary = Pick<Progress, "season" | "admin" | "level" | "tier">;
