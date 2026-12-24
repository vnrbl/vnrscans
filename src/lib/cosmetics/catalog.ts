/**
 * Canonical MommyScans Collectible Cosmetics Catalog
 *
 * Single source of truth for:
 *  - 8 collectible slots: avatar_decoration, profile_frame, nameplate,
 *    name_style, tag, title, achievement_badge, profile_effect
 *  - 6 earnable original fantasy-manhwa collections:
 *      Inkbound, Jade Archive, Crimson Chronicle, Moonlit Librarian,
 *      Astral Codex, Eternal Archive
 *  - 3 exclusive VIP tier collections (mapped strictly to REAL DB tier IDs):
 *      supporter -> Jade Insignia (Supporter VIP)
 *      empress   -> Crimson Regent (Empress Patron)
 *      founder   -> Sovereign of the Archive (Royal Founder)
 *    + 1 shared active VIP insignia (`vip-archive-seal`)
 *  - Deterministic server & client eligibility evaluation
 *  - Reserved staff-label guard so cosmetics can NEVER impersonate staff
 */

import {prestigeItems} from "./prestige";
export type CosmeticSlot =
  | "avatar_decoration"
  | "profile_frame"
  | "comment_decoration"
  | "nameplate"
  | "name_style"
  | "tag"
  | "title"
  | "achievement_badge"
  | "profile_effect";

export type CosmeticRarity =
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary"
  | "mythic" | "divine" | "god_emperor" | "creator" | "limited";

export type CosmeticEligibilityType =
  | "default"
  | "achievement"
  | "vip"
  | "admin_grant" | "creator" | "rank" | "purchase";

export type VipTierId = "supporter" | "empress" | "founder";

export const VIP_TIER_RANK: Record<VipTierId, number> = {
  supporter: 1,
  empress: 2,
  founder: 3,
};

export const VIP_TIER_META: Record<
  VipTierId,
  { id: VipTierId; dbName: string; collectionName: string; accent: string; secondary: string; description: string }
> = {
  supporter: {
    id: "supporter",
    dbName: "Supporter VIP",
    collectionName: "Jade Insignia",
    accent: "#2E8B72",
    secondary: "#D7B27B",
    description: "Brushed bronze and carved jade avatar ring, dark pine nameplate, and Patron Seal.",
  },
  empress: {
    id: "empress",
    dbName: "Empress Patron",
    collectionName: "Crimson Regent",
    accent: "#B91C3C",
    secondary: "#CBD5E1",
    description: "Engraved blackened silver and crimson avatar crest, ornamental profile border, and regent nameplate.",
  },
  founder: {
    id: "founder",
    dbName: "Royal Founder",
    collectionName: "Sovereign of the Archive",
    accent: "#D4A64A",
    secondary: "#1C160C",
    description: "Obsidian and antique-gold winged crest, architectural profile frame, travelling metallic sheen, and sovereign title.",
  },
};

export const RARITY_META: Record<
  CosmeticRarity,
  { label: string; color: string; bgDark: string; bgLight: string; rank: number; badgeSvg: string }
> = {
  divine: { label:"Divine",color:"#6abed7",bgDark:"#131824",bgLight:"#f4eee4",rank:7,badgeSvg:"/cosmetics/svg/badge-rarity-divine.svg"},
  god_emperor: { label:"God Emperor",color:"#d5af62",bgDark:"#131824",bgLight:"#f4eee4",rank:8,badgeSvg:"/cosmetics/svg/badge-rarity-god_emperor.svg"},
  creator: { label:"Creator",color:"#a48ec3",bgDark:"#131824",bgLight:"#f4eee4",rank:9,badgeSvg:"/cosmetics/svg/badge-rarity-creator.svg"},
  limited: { label:"Limited",color:"#46ae89",bgDark:"#131824",bgLight:"#f4eee4",rank:10,badgeSvg:"/cosmetics/svg/badge-rarity-limited.svg"},
  common: {
    label: "Common",
    color: "#8E96A4",
    bgDark: "#1F232A",
    bgLight: "#EEF0F4",
    rank: 1,
    badgeSvg: "/cosmetics/svg/badge-rarity-common.svg",
  },
  uncommon: {
    label: "Uncommon",
    color: "#3F9B82",
    bgDark: "#132520",
    bgLight: "#E8F4F0",
    rank: 2,
    badgeSvg: "/cosmetics/svg/badge-rarity-uncommon.svg",
  },
  rare: {
    label: "Rare",
    color: "#4F8EF7",
    bgDark: "#111C2F",
    bgLight: "#EBF2FE",
    rank: 3,
    badgeSvg: "/cosmetics/svg/badge-rarity-rare.svg",
  },
  epic: {
    label: "Epic",
    color: "#8B5CF6",
    bgDark: "#1A1228",
    bgLight: "#F2EDFD",
    rank: 4,
    badgeSvg: "/cosmetics/svg/badge-rarity-epic.svg",
  },
  legendary: {
    label: "Legendary",
    color: "#C99A3F",
    bgDark: "#17130C",
    bgLight: "#FAF3E1",
    rank: 5,
    badgeSvg: "/cosmetics/svg/badge-rarity-legendary.svg",
  },
  mythic: {
    label: "Mythic",
    color: "#C93A4A",
    bgDark: "#150D10",
    bgLight: "#FBECEF",
    rank: 6,
    badgeSvg: "/cosmetics/svg/badge-rarity-mythic.svg",
  },
};

export interface CosmeticItem {
  edition?: string;
  frameSourceId?: string;
  motion?: string;
  rank?: number;
  id: string;
  slug: string;
  collection: string;
  slot: CosmeticSlot;
  name: string;
  description: string;
  rarity: CosmeticRarity;
  eligibilityType: CosmeticEligibilityType;
  requiredAchievementSlug?: string;
  vipMinTier?: VipTierId;
  permanentOnVipEnd: boolean;
  assetSvg?: string;
  staticFallbackSvg?: string;
  animated?: boolean;
  accentColor: string;
  secondaryColor: string;
  displayLabel?: string; // for tags / titles
  nameStyle?: {
    fontClass: "sans" | "display" | "serif" | "mono";
    colorDark: string;
    colorLight: string;
    subtleGradient?: string;
  };
  nameplateStyle?: {
    bgDark: string;
    bgLight: string;
    border: string;
    motif: "ink" | "jade" | "crimson" | "moon" | "astral" | "gold" | "sovereign" | "none";
  };
  effectKind?: "none" | "regent_unfurl" | "sovereign_sheen" | "archive_ink_fade" | "astral_glint" | "jade_bloom";
  unlockHint: string;
  isActive: boolean;
  version: number;
}

const definitions: CosmeticItem[] = [
  // ── DEFAULT (Everyone owns) ─────────────────────────────────────────────────
  {
    id: "deco-none",
    slug: "deco-none",
    collection: "Default",
    slot: "avatar_decoration",
    name: "No Decoration",
    description: "Clean unframed reader portrait.",
    rarity: "common",
    eligibilityType: "default",
    permanentOnVipEnd: true,
    accentColor: "#71717A",
    secondaryColor: "#27272A",
    unlockHint: "Available to all readers",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-none",
    slug: "frame-none",
    collection: "Default",
    slot: "profile_frame",
    name: "Editorial Hairline",
    description: "Restrained default card border matching the active theme.",
    rarity: "common",
    eligibilityType: "default",
    permanentOnVipEnd: true,
    accentColor: "#2A2F3A",
    secondaryColor: "#14161B",
    unlockHint: "Available to all readers",
    isActive: true,
    version: 1,
  },
  {
    id: "comment-none",
    slug: "comment-none",
    collection: "Default",
    slot: "comment_decoration",
    name: "Editorial Comment Card",
    description: "Clean default comment surface matching the active theme.",
    rarity: "common",
    eligibilityType: "default",
    permanentOnVipEnd: true,
    accentColor: "#2A2F3A",
    secondaryColor: "#14161B",
    unlockHint: "Available to all readers",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-none",
    slug: "nameplate-none",
    collection: "Default",
    slot: "nameplate",
    name: "Plain Canvas",
    description: "Minimal transparent background behind your display name.",
    rarity: "common",
    eligibilityType: "default",
    permanentOnVipEnd: true,
    accentColor: "#2A2F3A",
    secondaryColor: "#14161B",
    nameplateStyle: { bgDark: "transparent", bgLight: "transparent", border: "transparent", motif: "none" },
    unlockHint: "Available to all readers",
    isActive: true,
    version: 1,
  },
  {
    id: "namestyle-default",
    slug: "namestyle-default",
    collection: "Default",
    slot: "name_style",
    name: "Reader Sans",
    description: "Crisp Inter typography with full dark/light contrast.",
    rarity: "common",
    eligibilityType: "default",
    permanentOnVipEnd: true,
    accentColor: "#F2F3F5",
    secondaryColor: "#18191D",
    nameStyle: { fontClass: "sans", colorDark: "#F2F3F5", colorLight: "#18191D" },
    unlockHint: "Available to all readers",
    isActive: true,
    version: 1,
  },
  {
    id: "effect-none",
    slug: "effect-none",
    collection: "Default",
    slot: "profile_effect",
    name: "No Entrance Effect",
    description: "Static profile card with zero animation.",
    rarity: "common",
    eligibilityType: "default",
    permanentOnVipEnd: true,
    accentColor: "#71717A",
    secondaryColor: "#27272A",
    effectKind: "none",
    unlockHint: "Available to all readers",
    isActive: true,
    version: 1,
  },

  // ── SET 1: INKBOUND (Common / Uncommon — First Chapter / Archive Initiate) ──
  {
    id: "deco-inkbound",
    slug: "deco-inkbound",
    collection: "Inkbound",
    slot: "avatar_decoration",
    name: "Inkbound Brushstroke",
    description: "Monochrome sumi-e sweep with paper-cut diamond notches.",
    rarity: "common",
    eligibilityType: "achievement",
    requiredAchievementSlug: "first-chapter",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/deco-inkbound.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-inkbound.svg",
    accentColor: "#A1A1AA",
    secondaryColor: "#27272A",
    unlockHint: "Earn First Chapter (1 completed chapter)",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-inkbound",
    slug: "frame-inkbound",
    collection: "Inkbound",
    slot: "profile_frame",
    name: "Inkbound Margin",
    description: "Paper-cut corner brackets framing the profile card.",
    rarity: "common",
    eligibilityType: "achievement",
    requiredAchievementSlug: "archive-initiate",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/frame-inkbound.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-inkbound.svg",
    accentColor: "#A1A1AA",
    secondaryColor: "#27272A",
    unlockHint: "Earn Archive Initiate (15 chapters across 2+ series)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-inkbound",
    slug: "nameplate-inkbound",
    collection: "Inkbound",
    slot: "nameplate",
    name: "Inkbound Vellum",
    description: "Layered monochrome manuscript wash behind your name.",
    rarity: "common",
    eligibilityType: "achievement",
    requiredAchievementSlug: "first-chapter",
    permanentOnVipEnd: true,
    accentColor: "#71717A",
    secondaryColor: "#E4E4E7",
    nameplateStyle: { bgDark: "#1B1C20", bgLight: "#EFECE6", border: "#52525B", motif: "ink" },
    unlockHint: "Earn First Chapter (1 completed chapter)",
    isActive: true,
    version: 1,
  },
  {
    id: "tag-inkbound",
    slug: "tag-inkbound",
    collection: "Inkbound",
    slot: "tag",
    name: "Inkbound Tag",
    description: "Compact Reader label in monochrome ink.",
    rarity: "common",
    eligibilityType: "achievement",
    requiredAchievementSlug: "first-chapter",
    permanentOnVipEnd: true,
    accentColor: "#A1A1AA",
    secondaryColor: "#27272A",
    displayLabel: "INKBOUND",
    unlockHint: "Earn First Chapter (1 completed chapter)",
    isActive: true,
    version: 1,
  },
  {
    id: "title-inkbound",
    slug: "title-inkbound",
    collection: "Inkbound",
    slot: "title",
    name: "Page Turner",
    description: "Awarded to readers who take their first steps into the archive.",
    rarity: "common",
    eligibilityType: "achievement",
    requiredAchievementSlug: "archive-initiate",
    permanentOnVipEnd: true,
    accentColor: "#A1A1AA",
    secondaryColor: "#27272A",
    displayLabel: "Page Turner",
    unlockHint: "Earn Archive Initiate (15 chapters across 2+ series)",
    isActive: true,
    version: 1,
  },

  // ── SET 2: JADE ARCHIVE (Uncommon / Rare — Bibliophile / Genre Wanderer) ───
  {
    id: "deco-jade-archive",
    slug: "deco-jade-archive",
    collection: "Jade Archive",
    slot: "avatar_decoration",
    name: "Jade Manuscript Ring",
    description: "Carved jade rim inlaid with scroll-clasp bronze notches.",
    rarity: "uncommon",
    eligibilityType: "achievement",
    requiredAchievementSlug: "bibliophile",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/deco-jade-archive.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-jade-archive.svg",
    accentColor: "#2D7D69",
    secondaryColor: "#D7B27B",
    unlockHint: "Earn Bibliophile (100 chapters across 5+ series)",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-jade-archive",
    slug: "frame-jade-archive",
    collection: "Jade Archive",
    slot: "profile_frame",
    name: "Jade Ledger Frame",
    description: "Carved bronze corners with double jade border.",
    rarity: "uncommon",
    eligibilityType: "achievement",
    requiredAchievementSlug: "genre-wanderer",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/frame-jade-archive.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-jade-archive.svg",
    accentColor: "#2D7D69",
    secondaryColor: "#D7B27B",
    unlockHint: "Earn Genre Wanderer (5 distinct genres)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-jade-archive",
    slug: "nameplate-jade-archive",
    collection: "Jade Archive",
    slot: "nameplate",
    name: "Jade Slip Nameplate",
    description: "Deep jade silk plate trimmed in antique bronze.",
    rarity: "uncommon",
    eligibilityType: "achievement",
    requiredAchievementSlug: "bibliophile",
    permanentOnVipEnd: true,
    accentColor: "#2D7D69",
    secondaryColor: "#D7B27B",
    nameplateStyle: { bgDark: "#122620", bgLight: "#E6F3EE", border: "#3B8F78", motif: "jade" },
    unlockHint: "Earn Bibliophile (100 chapters across 5+ series)",
    isActive: true,
    version: 1,
  },
  {
    id: "namestyle-jade-serif",
    slug: "namestyle-jade-serif",
    collection: "Jade Archive",
    slot: "name_style",
    name: "Archival Serif",
    description: "Refined Lora serif typography in muted celadon ink.",
    rarity: "uncommon",
    eligibilityType: "achievement",
    requiredAchievementSlug: "bibliophile",
    permanentOnVipEnd: true,
    accentColor: "#76C7AF",
    secondaryColor: "#17453A",
    nameStyle: { fontClass: "serif", colorDark: "#9AD9C5", colorLight: "#164A3D" },
    unlockHint: "Earn Bibliophile (100 chapters across 5+ series)",
    isActive: true,
    version: 1,
  },
  {
    id: "title-jade-archive",
    slug: "title-jade-archive",
    collection: "Jade Archive",
    slot: "title",
    name: "Bibliophile",
    description: "Earned by dedicated readers exploring multiple series.",
    rarity: "uncommon",
    eligibilityType: "achievement",
    requiredAchievementSlug: "bibliophile",
    permanentOnVipEnd: true,
    accentColor: "#2D7D69",
    secondaryColor: "#D7B27B",
    displayLabel: "Bibliophile",
    unlockHint: "Earn Bibliophile (100 chapters across 5+ series)",
    isActive: true,
    version: 1,
  },

  // ── SET 3: CRIMSON CHRONICLE (Rare — Chronicle Keeper / First Finale) ──────
  {
    id: "deco-crimson-chronicle",
    slug: "deco-crimson-chronicle",
    collection: "Crimson Chronicle",
    slot: "avatar_decoration",
    name: "Wax Seal & Steel",
    description: "Blackened steel ring crowned with a stamped crimson wax seal.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "chronicle-keeper",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/deco-crimson-chronicle.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-crimson-chronicle.svg",
    accentColor: "#9F1D24",
    secondaryColor: "#9CA3AF",
    unlockHint: "Earn Chronicle Keeper (300 chapters across 10+ series)",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-crimson-chronicle",
    slug: "frame-crimson-chronicle",
    collection: "Crimson Chronicle",
    slot: "profile_frame",
    name: "Chronicle Clasp Frame",
    description: "Engraved steel border with red ribbon keystone.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "folio-finisher",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/frame-crimson-chronicle.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-crimson-chronicle.svg",
    accentColor: "#9F1D24",
    secondaryColor: "#9CA3AF",
    unlockHint: "Earn Folio Finisher (3 completed series)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-crimson-chronicle",
    slug: "nameplate-crimson-chronicle",
    collection: "Crimson Chronicle",
    slot: "nameplate",
    name: "Crimson Dossier",
    description: "Dark iron and burgundy ledger plate.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "chronicle-keeper",
    permanentOnVipEnd: true,
    accentColor: "#9F1D24",
    secondaryColor: "#9CA3AF",
    nameplateStyle: { bgDark: "#241216", bgLight: "#F7EAEB", border: "#991B1B", motif: "crimson" },
    unlockHint: "Earn Chronicle Keeper (300 chapters across 10+ series)",
    isActive: true,
    version: 1,
  },
  {
    id: "tag-crimson-chronicle",
    slug: "tag-crimson-chronicle",
    collection: "Crimson Chronicle",
    slot: "tag",
    name: "Chronicler Tag",
    description: "Deep crimson wax-stamped reader tag.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "chronicle-keeper",
    permanentOnVipEnd: true,
    accentColor: "#B91C1C",
    secondaryColor: "#E5E7EB",
    displayLabel: "CHRONICLER",
    unlockHint: "Earn Chronicle Keeper (300 chapters across 10+ series)",
    isActive: true,
    version: 1,
  },

  // ── SET 4: MOONLIT LIBRARIAN (Rare/Epic — Steadfast / Seasoned Patron) ─────
  {
    id: "deco-moonlit-librarian",
    slug: "deco-moonlit-librarian",
    collection: "Moonlit Librarian",
    slot: "avatar_decoration",
    name: "Lunar Phase Ring",
    description: "Silver crescent moon crest with midnight-blue side medallions.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "seasoned-patron",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/deco-moonlit-librarian.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-moonlit-librarian.svg",
    accentColor: "#64748B",
    secondaryColor: "#CBD5E1",
    unlockHint: "Earn Seasoned Patron (45 active days & 60d account age)",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-moonlit-librarian",
    slug: "frame-moonlit-librarian",
    collection: "Moonlit Librarian",
    slot: "profile_frame",
    name: "Moonlit Folio Frame",
    description: "Fine brushed silver frame with crescent top medallion.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "genre-scholar",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/frame-moonlit-librarian.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-moonlit-librarian.svg",
    accentColor: "#64748B",
    secondaryColor: "#93C5FD",
    unlockHint: "Earn Genre Scholar (12 distinct genres)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-moonlit-librarian",
    slug: "nameplate-moonlit-librarian",
    collection: "Moonlit Librarian",
    slot: "nameplate",
    name: "Midnight Folio Plate",
    description: "Quiet midnight slate wash with silver hairline.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "seasoned-patron",
    permanentOnVipEnd: true,
    accentColor: "#334155",
    secondaryColor: "#CBD5E1",
    nameplateStyle: { bgDark: "#111A2C", bgLight: "#EBF0F7", border: "#475569", motif: "moon" },
    unlockHint: "Earn Seasoned Patron (45 active days & 60d account age)",
    isActive: true,
    version: 1,
  },
  {
    id: "title-moonlit-librarian",
    slug: "title-moonlit-librarian",
    collection: "Moonlit Librarian",
    slot: "title",
    name: "Moonlit Librarian",
    description: "Bestowed on consistent late-night readers.",
    rarity: "rare",
    eligibilityType: "achievement",
    requiredAchievementSlug: "steadfast-reader",
    permanentOnVipEnd: true,
    accentColor: "#60A5FA",
    secondaryColor: "#1E293B",
    displayLabel: "Moonlit Librarian",
    unlockHint: "Earn Steadfast Reader (14 distinct active days)",
    isActive: true,
    version: 1,
  },

  // ── SET 5: ASTRAL CODEX (Epic — Veteran Archivist / Myriad Curator) ────────
  {
    id: "deco-astral-codex",
    slug: "deco-astral-codex",
    collection: "Astral Codex",
    slot: "avatar_decoration",
    name: "Astrolabe Meridian",
    description: "Engraved deep indigo astrolabe ring with celestial star apex.",
    rarity: "epic",
    eligibilityType: "achievement",
    requiredAchievementSlug: "veteran-archivist",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/deco-astral-codex.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-astral-codex.svg",
    accentColor: "#6366F1",
    secondaryColor: "#E2D2A2",
    unlockHint: "Earn Veteran Archivist (120 distinct days & 180d account age)",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-astral-codex",
    slug: "frame-astral-codex",
    collection: "Astral Codex",
    slot: "profile_frame",
    name: "Astral Codex Border",
    description: "Deep indigo border inlaid with brass star markers.",
    rarity: "epic",
    eligibilityType: "achievement",
    requiredAchievementSlug: "myriad-curator",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/frame-astral-codex.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-astral-codex.svg",
    accentColor: "#6366F1",
    secondaryColor: "#E2D2A2",
    unlockHint: "Earn Myriad Curator (20 distinct genres)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-astral-codex",
    slug: "nameplate-astral-codex",
    collection: "Astral Codex",
    slot: "nameplate",
    name: "Celestial Chart Plate",
    description: "Deep indigo manuscript chart with brass rule lines.",
    rarity: "epic",
    eligibilityType: "achievement",
    requiredAchievementSlug: "veteran-archivist",
    permanentOnVipEnd: true,
    accentColor: "#4338CA",
    secondaryColor: "#E2D2A2",
    nameplateStyle: { bgDark: "#151430", bgLight: "#ECECFB", border: "#4F46E5", motif: "astral" },
    unlockHint: "Earn Veteran Archivist (120 distinct days & 180d account age)",
    isActive: true,
    version: 1,
  },
  {
    id: "effect-astral-glint",
    slug: "effect-astral-glint",
    collection: "Astral Codex",
    slot: "profile_effect",
    name: "Starlight Meridian",
    description: "Subtle single entrance glint across the profile banner.",
    rarity: "epic",
    eligibilityType: "achievement",
    requiredAchievementSlug: "veteran-archivist",
    permanentOnVipEnd: true,
    animated: true,
    accentColor: "#818CF8",
    secondaryColor: "#FDE68A",
    effectKind: "astral_glint",
    unlockHint: "Earn Veteran Archivist (120 distinct days & 180d account age)",
    isActive: true,
    version: 1,
  },

  // ── SET 6: ETERNAL ARCHIVE (Legendary / Mythic — Ancient Keeper / Living Archive)
  {
    id: "deco-eternal-archive",
    slug: "deco-eternal-archive",
    collection: "Eternal Archive",
    slot: "avatar_decoration",
    name: "Obsidian Filigree Halo",
    description: "Sculpted obsidian and antique-gold artifact ring with bottom keystone.",
    rarity: "legendary",
    eligibilityType: "achievement",
    requiredAchievementSlug: "ancient-keeper",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/deco-eternal-archive.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-eternal-archive.svg",
    accentColor: "#C69A42",
    secondaryColor: "#18181B",
    unlockHint: "Earn Ancient Keeper (270 distinct days & 365d account age)",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-eternal-archive",
    slug: "frame-eternal-archive",
    collection: "Eternal Archive",
    slot: "profile_frame",
    name: "Eternal Archive Reliquary",
    description: "Obsidian casing inlaid with antique-gold bevelled corners.",
    rarity: "legendary",
    eligibilityType: "achievement",
    requiredAchievementSlug: "ancient-keeper",
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/frame-eternal-archive.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-eternal-archive.svg",
    accentColor: "#C69A42",
    secondaryColor: "#18181B",
    unlockHint: "Earn Ancient Keeper (270 distinct days & 365d account age)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-eternal-archive",
    slug: "nameplate-eternal-archive",
    collection: "Eternal Archive",
    slot: "nameplate",
    name: "Gilded Ledger Plate",
    description: "Matte obsidian ledger plate edged in antique gold.",
    rarity: "mythic",
    eligibilityType: "achievement",
    requiredAchievementSlug: "living-archive",
    permanentOnVipEnd: true,
    accentColor: "#C69A42",
    secondaryColor: "#F6DF9C",
    nameplateStyle: { bgDark: "#16130D", bgLight: "#F7F1E2", border: "#B78B38", motif: "gold" },
    unlockHint: "Earn Living Archive (10,000 chs — future catalog milestone)",
    isActive: true,
    version: 1,
  },
  {
    id: "title-eternal-archive",
    slug: "title-eternal-archive",
    collection: "Eternal Archive",
    slot: "title",
    name: "Keeper of the Eternal Archive",
    description: "Prestigious title awarded to year-long archive veterans.",
    rarity: "legendary",
    eligibilityType: "achievement",
    requiredAchievementSlug: "ancient-keeper",
    permanentOnVipEnd: true,
    accentColor: "#D4A64A",
    secondaryColor: "#18181B",
    displayLabel: "Keeper of the Eternal Archive",
    unlockHint: "Earn Ancient Keeper (270 distinct days & 365d account age)",
    isActive: true,
    version: 1,
  },

  // ── SHARED ACTIVE VIP INSIGNIA (All 3 active tiers) ────────────────────────
  {
    id: "badge-vip-patron-seal",
    slug: "badge-vip-patron-seal",
    collection: "VIP Supporter",
    slot: "achievement_badge",
    name: "Archive Patron Seal",
    description: "Shared insignia available to every active Supporter VIP, Empress Patron, or Royal Founder.",
    rarity: "uncommon",
    eligibilityType: "vip",
    vipMinTier: "supporter",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/badge-vip-patron-seal.svg",
    staticFallbackSvg: "/cosmetics/svg/badge-vip-patron-seal.svg",
    accentColor: "#B78B38",
    secondaryColor: "#14161B",
    displayLabel: "PATRON",
    unlockHint: "Active Supporter VIP, Empress Patron, or Royal Founder membership",
    isActive: true,
    version: 1,
  },

  // ── VIP TIER 1: SUPPORTER VIP — JADE INSIGNIA ───────────────────────────────
  {
    id: "deco-vip-jade-insignia",
    slug: "deco-vip-jade-insignia",
    collection: "Supporter VIP — Jade Insignia",
    slot: "avatar_decoration",
    name: "Jade Insignia Ring",
    description: "Brushed bronze and carved jade avatar decoration exclusive to Supporter VIP and above.",
    rarity: "rare",
    eligibilityType: "vip",
    vipMinTier: "supporter",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/deco-vip-jade-insignia.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-vip-jade-insignia.svg",
    accentColor: "#2E8B72",
    secondaryColor: "#D7B27B",
    unlockHint: "Active Supporter VIP membership ($1/mo promo tier)",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-vip-jade",
    slug: "nameplate-vip-jade",
    collection: "Supporter VIP — Jade Insignia",
    slot: "nameplate",
    name: "Jade Insignia Nameplate",
    description: "Restrained dark pine silk nameplate with brushed bronze trim.",
    rarity: "rare",
    eligibilityType: "vip",
    vipMinTier: "supporter",
    permanentOnVipEnd: false,
    accentColor: "#2E8B72",
    secondaryColor: "#D7B27B",
    nameplateStyle: { bgDark: "#0F241D", bgLight: "#E5F2EC", border: "#A87A4A", motif: "jade" },
    unlockHint: "Active Supporter VIP membership",
    isActive: true,
    version: 1,
  },
  {
    id: "tag-vip-supporter",
    slug: "tag-vip-supporter",
    collection: "Supporter VIP — Jade Insignia",
    slot: "tag",
    name: "Supporter Tag",
    description: "Jade & bronze supporter label matching Supporter VIP.",
    rarity: "rare",
    eligibilityType: "vip",
    vipMinTier: "supporter",
    permanentOnVipEnd: false,
    accentColor: "#2E8B72",
    secondaryColor: "#E5C89B",
    displayLabel: "SUPPORTER",
    unlockHint: "Active Supporter VIP membership",
    isActive: true,
    version: 1,
  },
  {
    id: "title-vip-supporter",
    slug: "title-vip-supporter",
    collection: "Supporter VIP — Jade Insignia",
    slot: "title",
    name: "Archive Supporter",
    description: "Display title honoring active Supporter VIP members.",
    rarity: "rare",
    eligibilityType: "vip",
    vipMinTier: "supporter",
    permanentOnVipEnd: false,
    accentColor: "#2E8B72",
    secondaryColor: "#D7B27B",
    displayLabel: "Archive Supporter",
    unlockHint: "Active Supporter VIP membership",
    isActive: true,
    version: 1,
  },
  {
    id: "badge-vip-jade",
    slug: "badge-vip-jade",
    collection: "Supporter VIP — Jade Insignia",
    slot: "achievement_badge",
    name: "Jade Insignia Crest",
    description: "Tier 1 carved jade medallion for active Supporter VIP members.",
    rarity: "rare",
    eligibilityType: "vip",
    vipMinTier: "supporter",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/badge-vip-jade.svg",
    staticFallbackSvg: "/cosmetics/svg/badge-vip-jade.svg",
    accentColor: "#2E8B72",
    secondaryColor: "#D7B27B",
    unlockHint: "Active Supporter VIP membership",
    isActive: true,
    version: 1,
  },

  // ── VIP TIER 2: EMPRESS PATRON — CRIMSON REGENT ─────────────────────────────
  {
    id: "deco-vip-crimson-regent",
    slug: "deco-vip-crimson-regent",
    collection: "Empress Patron — Crimson Regent",
    slot: "avatar_decoration",
    name: "Crimson Regent Diadem",
    description: "Engraved blackened silver and regent crimson avatar crest for Empress Patron and above.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/deco-vip-crimson-regent.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-vip-crimson-regent.svg",
    accentColor: "#B91C3C",
    secondaryColor: "#CBD5E1",
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-vip-crimson-regent",
    slug: "frame-vip-crimson-regent",
    collection: "Empress Patron — Crimson Regent",
    slot: "profile_frame",
    name: "Crimson Regent Border",
    description: "Gothic silver ornamental corners with deep crimson inlay.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/frame-vip-crimson-regent.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-vip-crimson-regent.svg",
    accentColor: "#B91C3C",
    secondaryColor: "#CBD5E1",
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-vip-crimson",
    slug: "nameplate-vip-crimson",
    collection: "Empress Patron — Crimson Regent",
    slot: "nameplate",
    name: "Crimson Regent Nameplate",
    description: "Structured dark crimson plate with silver engraved border.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    accentColor: "#9F1239",
    secondaryColor: "#DCE1E8",
    nameplateStyle: { bgDark: "#2A0B14", bgLight: "#FBEBEF", border: "#94A3B8", motif: "crimson" },
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },
  {
    id: "tag-vip-empress",
    slug: "tag-vip-empress",
    collection: "Empress Patron — Crimson Regent",
    slot: "tag",
    name: "Empress Tag",
    description: "Engraved crimson & silver supporter label for Empress Patron.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    accentColor: "#E11D48",
    secondaryColor: "#CBD5E1",
    displayLabel: "EMPRESS",
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },
  {
    id: "title-vip-empress",
    slug: "title-vip-empress",
    collection: "Empress Patron — Crimson Regent",
    slot: "title",
    name: "Crimson Regent",
    description: "Display title honoring active Empress Patron supporters.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    accentColor: "#E11D48",
    secondaryColor: "#CBD5E1",
    displayLabel: "Crimson Regent",
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },
  {
    id: "badge-vip-crimson",
    slug: "badge-vip-crimson",
    collection: "Empress Patron — Crimson Regent",
    slot: "achievement_badge",
    name: "Crimson Regent Seal",
    description: "Tier 2 faceted crimson & blackened silver medallion.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/badge-vip-crimson.svg",
    staticFallbackSvg: "/cosmetics/svg/badge-vip-crimson.svg",
    accentColor: "#B91C3C",
    secondaryColor: "#CBD5E1",
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },
  {
    id: "effect-vip-regent-unfurl",
    slug: "effect-vip-regent-unfurl",
    collection: "Empress Patron — Crimson Regent",
    slot: "profile_effect",
    name: "Regent Unfurl",
    description: "Brief, calm crimson ribbon entrance on profile load.",
    rarity: "epic",
    eligibilityType: "vip",
    vipMinTier: "empress",
    permanentOnVipEnd: false,
    animated: true,
    accentColor: "#B91C3C",
    secondaryColor: "#DCE1E8",
    effectKind: "regent_unfurl",
    unlockHint: "Active Empress Patron membership",
    isActive: true,
    version: 1,
  },

  // ── VIP TIER 3: ROYAL FOUNDER — SOVEREIGN OF THE ARCHIVE ───────────────────
  {
    id: "deco-vip-sovereign-archive",
    slug: "deco-vip-sovereign-archive",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "avatar_decoration",
    name: "Sovereign Crest & Wings",
    description: "Flagship obsidian and antique-gold winged crest decoration exclusive to Royal Founder.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/deco-vip-sovereign-archive.svg",
    staticFallbackSvg: "/cosmetics/svg/deco-vip-sovereign-archive.svg",
    animated: true,
    accentColor: "#D4A64A",
    secondaryColor: "#1C160C",
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "frame-vip-sovereign-archive",
    slug: "frame-vip-sovereign-archive",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "profile_frame",
    name: "Sovereign Archive Frame",
    description: "Architectural obsidian frame with sculpted antique-gold inlays and sovereign crest.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/frame-vip-sovereign-archive.svg",
    staticFallbackSvg: "/cosmetics/svg/frame-vip-sovereign-archive.svg",
    animated: true,
    accentColor: "#D4A64A",
    secondaryColor: "#1C160C",
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "nameplate-vip-sovereign",
    slug: "nameplate-vip-sovereign",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "nameplate",
    name: "Sovereign Gold Nameplate",
    description: "Obsidian lacquer nameplate with refined antique-gold filigree.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    accentColor: "#D4A64A",
    secondaryColor: "#FCEAB3",
    nameplateStyle: { bgDark: "#19130A", bgLight: "#FBF4E2", border: "#C99A3F", motif: "sovereign" },
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "namestyle-vip-sovereign",
    slug: "namestyle-vip-sovereign",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "name_style",
    name: "Sovereign Antique Gold",
    description: "Crisp condensed display style in high-contrast antique gold.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    accentColor: "#D4A64A",
    secondaryColor: "#6B4D18",
    nameStyle: {
      fontClass: "display",
      colorDark: "#F0CE7A",
      colorLight: "#785111",
      subtleGradient: "linear-gradient(90deg, #F6DF9C 0%, #C99A3F 50%, #F6DF9C 100%)",
    },
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "tag-vip-founder",
    slug: "tag-vip-founder",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "tag",
    name: "Founder Tag",
    description: "Obsidian & antique-gold tag exclusively for Royal Founder.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    accentColor: "#D4A64A",
    secondaryColor: "#1C160C",
    displayLabel: "ROYAL FOUNDER",
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "title-vip-founder",
    slug: "title-vip-founder",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "title",
    name: "Sovereign of the Archive",
    description: "Signature top-tier display title for active Royal Founders.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    accentColor: "#D4A64A",
    secondaryColor: "#1C160C",
    displayLabel: "Sovereign of the Archive",
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "badge-vip-sovereign",
    slug: "badge-vip-sovereign",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "achievement_badge",
    name: "Sovereign Archive Crest",
    description: "Tier 3 antique-gold crest medallion exclusive to Royal Founders.",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    assetSvg: "/cosmetics/svg/badge-vip-sovereign.svg",
    staticFallbackSvg: "/cosmetics/svg/badge-vip-sovereign.svg",
    accentColor: "#D4A64A",
    secondaryColor: "#1C160C",
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  {
    id: "effect-vip-sovereign-sheen",
    slug: "effect-vip-sovereign-sheen",
    collection: "Royal Founder — Sovereign of the Archive",
    slot: "profile_effect",
    name: "Travelling Metallic Sheen",
    description: "Slow, restrained metallic highlight sweep across the frame (pauses offscreen and under reduced motion).",
    rarity: "legendary",
    eligibilityType: "vip",
    vipMinTier: "founder",
    permanentOnVipEnd: false,
    animated: true,
    accentColor: "#FCEAB3",
    secondaryColor: "#6B4D18",
    effectKind: "sovereign_sheen",
    unlockHint: "Active Royal Founder membership",
    isActive: true,
    version: 1,
  },
  ...([
    ["supporter", "frame-vip-jade", "profile_frame", "Lotus Reliquary", "Bronze lotus corners and hanging jade drops."],
    ["supporter", "namestyle-vip-jade", "name_style", "Celadon Script", "A clear serif with celadon leaf terminals."],
    ["supporter", "effect-vip-jade", "profile_effect", "Lotus Bloom", "A carved lotus opens once at the foot of the frame."],
    ["empress", "namestyle-vip-crimson", "name_style", "Regent Inscription", "A garnet inscription with a silver lancet."],
  ] as const).map(([vipMinTier, id, slot, name, description]): CosmeticItem => {
    const tier = VIP_TIER_META[vipMinTier]
    return { id, slug:id, slot, name, description, collection: tier.dbName +  " — " + tier.collectionName,
      vipMinTier, rarity: vipMinTier === "supporter" ? "rare" : "epic", eligibilityType:"vip",
      permanentOnVipEnd:false, accentColor:tier.accent, secondaryColor:tier.secondary,
      unlockHint:"Active " + tier.dbName + " membership", isActive:true, version:1,
      ...(slot === "profile_effect" ? {animated:true,effectKind:"jade_bloom" as const}:{}),
      ...(slot === "name_style" ? {nameStyle: vipMinTier === "supporter"
        ? {fontClass:"serif" as const,colorDark:"#99ebc9",colorLight:"#125647"}
        : {fontClass:"display" as const,colorDark:"#ffbbc6",colorLight:"#871a34"}}:{}) }
  }),
];

export function frameToCommentDecorationId(frameId?: string | null): string {
  if (!frameId || frameId === "frame-none") return "comment-none";
  if (frameId.startsWith("p-") && frameId.endsWith("-profile_frame")) {
    return frameId.replace(/-profile_frame$/, "-comment_decoration");
  }
  if (frameId.startsWith("frame-")) {
    return frameId.replace(/^frame-/, "comment-");
  }
  return `comment-${frameId}`;
}

const baseCatalogItems = [...definitions, ...prestigeItems].map((item): CosmeticItem => {
  if (!item.edition && item.collection === "Astral Codex") {
    item = { ...item, collection: "Astral Codex · Archive" };
  }
  if (item.eligibilityType === "default") return item;
  const assetSvg = "/cosmetics/svg/" + item.id + ".svg?v=baroque2";
  return { ...item, assetSvg, staticFallbackSvg: assetSvg };
});

const derivedCommentDecorations: CosmeticItem[] = baseCatalogItems
  .filter((item) => item.slot === "profile_frame" && item.eligibilityType !== "default")
  .map((frameItem): CosmeticItem => {
    const commentId = frameToCommentDecorationId(frameItem.id);
    return {
      ...frameItem,
      id: commentId,
      slug: commentId,
      slot: "comment_decoration",
      frameSourceId: frameItem.id,
      name: `${frameItem.collection} Comment Frame`,
      description: `Matching sculpted comment border & ${frameItem.collection} frame tint.`,
      assetSvg: frameItem.assetSvg,
      staticFallbackSvg: frameItem.staticFallbackSvg,
    };
  });

export const COSMETIC_CATALOG: CosmeticItem[] = [
  ...baseCatalogItems,
  ...derivedCommentDecorations,
];

export const COSMETIC_MAP = new Map<string, CosmeticItem>(
  COSMETIC_CATALOG.map((item) => [item.id, item])
);

const RESERVED_STAFF_TERMS = [
  "admin",
  "administrator",
  "moderator",
  "staff",
  "owner",
  "group lead",
  "official",
  "verified",
  "system",
  "security",
  "developer",
];

/**
 * Prevents decorative cosmetic labels from impersonating real server-verified
 * staff, moderation, or verification roles.
 */
export function isReservedStaffLabel(label: string | null | undefined): boolean {
  if (!label) return false;
  const normalized = label.trim().toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ");
  return RESERVED_STAFF_TERMS.some(
    (term) => normalized === term || normalized.startsWith(`${term} `) || normalized.endsWith(` ${term}`)
  );
}

export interface EligibilityContext {
  unlockedAchievementSlugs: Set<string>;
  explicitEntitlementIds: Set<string>;
  revokedEntitlementIds?: Set<string>;
  activeVipTier: VipTierId | null;
  isAdmin?: boolean;
  prestigeIds?: Set<string>;
  rankLabels?: Record<string,string>;
  unavailable?: Set<string>;
}

export interface EligibilityResult {
  eligible: boolean;
  reason: "default" | "owned_achievement" | "owned_grant" | "active_vip" | "expired_vip" | "retired" | "locked";
  source: "default" | "achievement" | "vip" | "admin_grant" | null;
}

export function normalizeVipTier(raw: string | null | undefined): VipTierId | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "supporter" || v === "empress" || v === "founder") return v;
  return null;
}

export function evaluateCosmeticEligibility(
  item: CosmeticItem,
  ctx: EligibilityContext
): EligibilityResult {
  const sourceId = item.frameSourceId;
  if (
    !item.isActive ||
    ctx.unavailable?.has(item.id) ||
    (sourceId ? ctx.unavailable?.has(sourceId) : false)
  ) {
    return { eligible: false, reason: "retired", source: null };
  }
  if (item.eligibilityType === "default") {
    return { eligible: true, reason: "default", source: "default" };
  }
  if (ctx.isAdmin) {
    return { eligible: true, reason: "owned_grant", source: "admin_grant" };
  }
  if (
    ctx.revokedEntitlementIds?.has(item.id) ||
    (sourceId ? ctx.revokedEntitlementIds?.has(sourceId) : false)
  ) {
    return { eligible: false, reason: "locked", source: null };
  }
  const hasExplicitGrant =
    ctx.explicitEntitlementIds.has(item.id) ||
    (sourceId ? ctx.explicitEntitlementIds.has(sourceId) : false);
  if (item.edition) {
    if (hasExplicitGrant) {
      return { eligible: true, reason: "owned_grant", source: "admin_grant" };
    }
    const allowed =
      !!ctx.prestigeIds?.has(item.id) ||
      (sourceId ? !!ctx.prestigeIds?.has(sourceId) : false);
    return allowed
      ? {
          eligible: true,
          reason: item.vipMinTier
            ? "active_vip"
            : item.requiredAchievementSlug
              ? "owned_achievement"
              : "owned_grant",
          source:
            item.eligibilityType === "achievement"
              ? "achievement"
              : item.vipMinTier
                ? "vip"
                : null,
        }
      : {
          eligible: false,
          reason: item.vipMinTier && !ctx.activeVipTier ? "expired_vip" : "locked",
          source: null,
        };
  }
  if (hasExplicitGrant) {
    return { eligible: true, reason: "owned_grant", source: "admin_grant" };
  }
  if (item.eligibilityType === "achievement" && item.requiredAchievementSlug) {
    if (ctx.unlockedAchievementSlugs.has(item.requiredAchievementSlug)) {
      return { eligible: true, reason: "owned_achievement", source: "achievement" };
    }
    return { eligible: false, reason: "locked", source: null };
  }
  if (item.eligibilityType === "vip" && item.vipMinTier) {
    if (ctx.activeVipTier && VIP_TIER_RANK[ctx.activeVipTier] >= VIP_TIER_RANK[item.vipMinTier]) {
      return { eligible: true, reason: "active_vip", source: "vip" };
    }
    return {
      eligible: false,
      reason: ctx.activeVipTier ? "locked" : "expired_vip",
      source: null,
    };
  }
  return { eligible: false, reason: "locked", source: null };
}

export interface EquippedCosmeticsState {
  rankLabels?:Record<string,string>;
  avatarDecorationId: string | null;
  profileFrameId: string | null;
  commentDecorationId?: string | null;
  nameplateId: string | null;
  nameStyleId: string | null;
  tagId: string | null;
  titleId: string | null;
  profileEffectId: string | null;
  featuredBadgeIds: string[];
  hideOptionalBadges: boolean;
}

export const DEFAULT_EQUIPPED_COSMETICS: EquippedCosmeticsState = {
  avatarDecorationId: "deco-none",
  profileFrameId: "frame-none",
  commentDecorationId: "comment-none",
  nameplateId: "nameplate-none",
  nameStyleId: "namestyle-default",
  tagId: null,
  titleId: null,
  profileEffectId: "effect-none",
  featuredBadgeIds: [],
  hideOptionalBadges: false,
};

/**
 * Gracefully strips any subscription-only or ineligible equipped cosmetics
 * back to permitted defaults without breaking profile rendering.
 */
export function sanitizeEquippedForEligibility(
  equipped: EquippedCosmeticsState,
  ctx: EligibilityContext
): { sanitized: EquippedCosmeticsState; strippedIds: string[] } {
  const strippedIds: string[] = [];
  const check = (id: string | null, fallback: string | null, slot: CosmeticSlot): string | null => {
    if (!id) return fallback;
    const item = COSMETIC_MAP.get(id);
    if (!item || item.slot !== slot) {
      strippedIds.push(id);
      return fallback;
    }
    const res = evaluateCosmeticEligibility(item, ctx);
    if (!res.eligible) {
      strippedIds.push(id);
      return fallback;
    }
    return id;
  };

  const featuredBadgeIds = (Array.isArray(equipped.featuredBadgeIds)?equipped.featuredBadgeIds:[]).slice(0, 6).filter((id) => {
    const item = COSMETIC_MAP.get(id);
    if (!item) return Boolean(ctx.isAdmin) || ctx.unlockedAchievementSlugs.has(id);
    if (item.slot !== "achievement_badge") return false;
    const ok = evaluateCosmeticEligibility(item, ctx).eligible;
    if (!ok) strippedIds.push(id);
    return ok;
  });

  const resolvedFrameId = check(equipped.profileFrameId, "frame-none", "profile_frame");
  const rawCommentId =
    equipped.commentDecorationId !== undefined
      ? equipped.commentDecorationId
      : frameToCommentDecorationId(resolvedFrameId);

  return {
    sanitized: {
      rankLabels: ctx.rankLabels,
      avatarDecorationId: check(equipped.avatarDecorationId, "deco-none", "avatar_decoration"),
      profileFrameId: resolvedFrameId,
      commentDecorationId: check(rawCommentId ?? "comment-none", "comment-none", "comment_decoration"),
      nameplateId: check(equipped.nameplateId, "nameplate-none", "nameplate"),
      nameStyleId: check(equipped.nameStyleId, "namestyle-default", "name_style"),
      tagId: check(equipped.tagId, null, "tag"),
      titleId: check(equipped.titleId, null, "title"),
      profileEffectId: check(equipped.profileEffectId, "effect-none", "profile_effect"),
      featuredBadgeIds,
      hideOptionalBadges: Boolean(equipped.hideOptionalBadges),
    },
    strippedIds,
  };
}

export const SLOT_FIELD = {
 avatar_decoration:"avatarDecorationId",profile_frame:"profileFrameId",comment_decoration:"commentDecorationId",nameplate:"nameplateId",
 name_style:"nameStyleId",tag:"tagId",title:"titleId",profile_effect:"profileEffectId"
} as const

/** Restrict provenance sent to other readers to pieces the wearer displays. */
export function displayedLabels(outfit:EquippedCosmeticsState){
 const ids=[outfit.avatarDecorationId,outfit.profileFrameId,outfit.commentDecorationId,outfit.nameplateId,outfit.nameStyleId,outfit.tagId,outfit.titleId,outfit.profileEffectId,...outfit.featuredBadgeIds];
 const keys=new Set(ids.map(id=>id?COSMETIC_MAP.get(id):undefined).map(i=>String(i?.rank||i?.edition||"")));
 return Object.fromEntries(Object.entries(outfit.rankLabels??{}).filter(([k])=>keys.has(k)));
}
