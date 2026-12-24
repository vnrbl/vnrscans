import type { CosmeticRarity } from "./catalog";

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
  series?: number;
  chapters: number;
  days: number;
  level: number;
};
type Die = [string, string, string, string, CosmeticRarity];
const tierDies: Die[] = [
  ["Bronze Sparrow", "Quill", "d2774d", "ffbf8d", "uncommon"],
  ["Silver Crane", "Heron", "678eb6", "e6fbff", "rare"],
  ["Golden Tiger", "Sabre", "c37d32", "ffe59a", "epic"],
  ["Jade Viper", "Serpent", "25ab87", "bafbd9", "legendary"],
  ["Star Phoenix", "Phoenix", "a059cf", "f6ccff", "mythic"],
  ["Empyrean Dragon", "Dragon", "d65a43", "ffda70", "god_emperor"],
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
export const tiers = tierDies.map((die, i) => step(die, i, "tier"));
export const realms = realmDies.slice(0, -1).map((die, i) => step(die, i, "realm"));
export const ancestor = step(realmDies[realmDies.length - 1], 10, "ancestor");
export const pathSteps = [...tiers, ...realms, ancestor];
export const realmAt = (level: number) =>
  realms[Math.floor((Math.min(100, Math.max(1, level)) - 1) / 10)];
export type Gate = {
  level: number;
  qi: number;
  chapters: number;
  series: number;
  awards: number;
  tenure: number;
  finales: number;
};
export type Rules = {
  season: number;
  starterSet: number;
  levels: Gate[];
  tiers: Record<string, { chapters: number; days: number; series: number }>;
  socialDaily: number;
  socialMax: number;
};
export const pathHint = (p: PathStep, rules?: Rules) => {
  if (p.track === "ancestor") return "Administrator role required";
  if (!rules) return "Open Cultivation for the verified requirements and claim this set there.";
  if (p.track === "tier") {
    const t = rules.tiers[p.id];
    return (
      "Read " +
      t.chapters +
      " unique new chapters on " +
      t.days +
      (t.days === 1 ? " UTC day" : " UTC days") +
      (t.series ? " across " + t.series + " series" : "") +
      (p.step > 1 ? ". Claim earlier ranks first." : ".")
    );
  }
  const g = rules.levels[p.level - 1];
  return p.level === 1
    ? "Start free. Earn this set after " + rules.starterSet + " verified chapters."
    : "Level " +
        g.level +
        " · " +
        g.chapters.toLocaleString() +
        " chapters · " +
        g.qi.toLocaleString() +
        " Qi · " +
        g.series +
        " series · " +
        g.finales +
        " long series finished · " +
        g.awards +
        " achievements · account age " +
        g.tenure +
        " days.";
};
export type Progress = {
  rules: Rules;
  total: { chapters: number; diversity: number; awards: number; tenure: number; finales: number };
  series: number;
  available: number;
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
