/**
 * Full Live Catalog Ingestion & Sync Script
 *
 * Usage:
 *   npm run sync:catalog                          # Syncs 20 real series (10 manhwa / 5 manhua / 5 manga) × latest 20 chapters + genres/tags + R2 media
 *   npm run sync:catalog -- --from-folder=./imports  # Batch-imports your own local scanlation folders (<slug>/<chapter-num>/*.webp|jpg|png) into R2 + Supabase
 *   npm run sync:catalog -- --clear               # Removes the 20 curated series cleanly
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(filename: string) {
  const fullPath = path.join(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const R2_BUCKET = process.env.R2_BUCKET || "vnrscans-media";

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const isClearMode = process.argv.includes("--clear");
const fromFolderArg = process.argv.find((a) => a.startsWith("--from-folder="));

interface CuratedSeriesDef {
  slug: string;
  title: string;
  search: string;
  type: "manhwa" | "manhua" | "manga";
  fallbackStatus: "ongoing" | "completed" | "hiatus";
  fallbackLatestCh: number;
  fallbackYear: number;
  fallbackRating: number;
  fallbackAuthor: string;
  fallbackArtist: string;
  fallbackDescription: string;
  genreSlugs: string[];
  tagSlugs: string[];
  featured?: boolean;
}

const ATSU_GENRES: Array<{ name: string; slug: string }> = [
  { name: "Action", slug: "action" },
  { name: "Adventure", slug: "adventure" },
  { name: "Comedy", slug: "comedy" },
  { name: "Drama", slug: "drama" },
  { name: "Fantasy", slug: "fantasy" },
  { name: "Horror", slug: "horror" },
  { name: "Isekai", slug: "isekai" },
  { name: "Magic", slug: "magic" },
  { name: "Martial Arts", slug: "martial-arts" },
  { name: "Mystery", slug: "mystery" },
  { name: "Psychological", slug: "psychological" },
  { name: "Romance", slug: "romance" },
  { name: "School Life", slug: "school-life" },
  { name: "Sci-Fi", slug: "sci-fi" },
  { name: "Seinen", slug: "seinen" },
  { name: "Shounen", slug: "shounen" },
  { name: "Slice of Life", slug: "slice-of-life" },
  { name: "Sports", slug: "sports" },
  { name: "Supernatural", slug: "supernatural" },
  { name: "Thriller", slug: "thriller" },
  { name: "Tragedy", slug: "tragedy" },
  { name: "Historical", slug: "historical" },
  { name: "Harem", slug: "harem" },
  { name: "Murim", slug: "murim" },
  { name: "Monsters", slug: "monsters" },
];

const ATSU_TAGS: Array<{ name: string; slug: string; color: string }> = [
  { name: "Overpowered MC", slug: "overpowered-mc", color: "#a855f7" },
  { name: "System", slug: "system", color: "#38bdf8" },
  { name: "Regression", slug: "regression", color: "#f43f5e" },
  { name: "Reincarnation", slug: "reincarnation", color: "#ec4899" },
  { name: "Dungeons", slug: "dungeons", color: "#6366f1" },
  { name: "Hunters", slug: "hunters", color: "#14b8a6" },
  { name: "Survival", slug: "survival", color: "#ef4444" },
  { name: "Cultivation", slug: "cultivation", color: "#10b981" },
  { name: "Murim", slug: "murim", color: "#059669" },
  { name: "Demon Lord", slug: "demon-lord", color: "#dc2626" },
  { name: "Villain MC", slug: "villain-mc", color: "#9333ea" },
  { name: "Smart MC", slug: "smart-mc", color: "#0ea5e9" },
  { name: "Necromancer", slug: "necromancer", color: "#7c3aed" },
  { name: "Swordsmanship", slug: "swordsmanship", color: "#f59e0b" },
  { name: "Tower", slug: "tower", color: "#0284c7" },
  { name: "Game Elements", slug: "game-elements", color: "#8b5cf6" },
  { name: "Kingdom Building", slug: "kingdom-building", color: "#eab308" },
  { name: "Time Travel", slug: "time-travel", color: "#06b6d4" },
  { name: "Revenge", slug: "revenge", color: "#e11d48" },
  { name: "Academy", slug: "academy", color: "#3b82f6" },
  { name: "Antihero", slug: "antihero", color: "#64748b" },
  { name: "Martial Arts", slug: "martial-arts", color: "#f97316" },
  { name: "Comedy Gold", slug: "comedy-gold", color: "#facc15" },
  { name: "Full Color", slug: "full-color", color: "#22c55e" },
  { name: "Webtoon", slug: "webtoon", color: "#10b981" },
  { name: "Superpowers", slug: "superpowers", color: "#60a5fa" },
  { name: "Ghosts & Spirits", slug: "ghosts-spirits", color: "#818cf8" },
  { name: "Assassins", slug: "assassins", color: "#475569" },
  { name: "Aliens", slug: "aliens", color: "#2dd4bf" },
  { name: "Found Family", slug: "found-family", color: "#fb7185" },
  { name: "Dark Fantasy", slug: "dark-fantasy", color: "#7e22ce" },
  { name: "High Stakes", slug: "high-stakes", color: "#be123c" },
  { name: "Politics", slug: "politics", color: "#ca8a04" },
  { name: "Monsters", slug: "monsters", color: "#15803d" },
  { name: "Masterpiece", slug: "masterpiece", color: "#eab308" },
];

const CURATED_SERIES: CuratedSeriesDef[] = [
  // ── 10 Manhwa ──────────────────────────────────────────────────────────────
  {
    slug: "solo-leveling",
    title: "Solo Leveling",
    search: "Solo Leveling",
    type: "manhwa",
    fallbackStatus: "completed",
    fallbackLatestCh: 200,
    fallbackYear: 2018,
    fallbackRating: 9.6,
    fallbackAuthor: "Chugong",
    fallbackArtist: "DUBU (REDICE Studio)",
    fallbackDescription:
      "In a world where hunters battle deadly monsters inside dimensional gates, E-rank hunter Sung Jinwoo discovers a hidden double dungeon and awakens a mysterious System that lets him level up alone.",
    genreSlugs: ["action", "adventure", "fantasy", "monsters"],
    tagSlugs: ["overpowered-mc", "system", "dungeons", "hunters", "necromancer", "full-color"],
    featured: true,
  },
  {
    slug: "omniscient-reader",
    title: "Omniscient Reader",
    search: "Omniscient Reader's Viewpoint",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 245,
    fallbackYear: 2020,
    fallbackRating: 9.7,
    fallbackAuthor: "singNsong",
    fallbackArtist: "Sleepy-C",
    fallbackDescription:
      "Kim Dokja is the sole reader of an obscure web novel. When its apocalyptic world suddenly becomes reality, he is the only person who knows how the story ends — and how to rewrite it.",
    genreSlugs: ["action", "adventure", "fantasy", "psychological"],
    tagSlugs: ["smart-mc", "survival", "system", "game-elements", "full-color", "masterpiece"],
    featured: true,
  },
  {
    slug: "tower-of-god",
    title: "Tower of God",
    search: "Tower of God",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 650,
    fallbackYear: 2010,
    fallbackRating: 9.3,
    fallbackAuthor: "SIU",
    fallbackArtist: "SIU",
    fallbackDescription:
      "What do you desire? Money and wealth? Honor and pride? Authority and power? Revenge? Whatever you desire is at the top of the Tower. Follow Twenty-Fifth Bam as he climbs every lethal floor.",
    genreSlugs: ["action", "adventure", "fantasy", "mystery"],
    tagSlugs: ["tower", "survival", "superpowers", "high-stakes", "full-color", "webtoon"],
    featured: true,
  },
  {
    slug: "the-greatest-estate-developer",
    title: "The Greatest Estate Developer",
    search: "The Greatest Estate Developer",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 175,
    fallbackYear: 2021,
    fallbackRating: 9.8,
    fallbackAuthor: "BK_Moon",
    fallbackArtist: "Kim Hyunsoo",
    fallbackDescription:
      "When civil engineering student Kim Suho wakes up inside a fantasy novel as the debt-ridden noble Lloyd Frontera, he uses modern blueprints, outrageous schemes, and Javier's swordsmanship to build an empire.",
    genreSlugs: ["comedy", "fantasy", "isekai", "adventure"],
    tagSlugs: ["reincarnation", "kingdom-building", "smart-mc", "comedy-gold", "system", "full-color"],
    featured: true,
  },
  {
    slug: "return-of-the-blossoming-blade",
    title: "Return of the Blossoming Blade",
    search: "Return of the Mount Hua Sect",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 155,
    fallbackYear: 2021,
    fallbackRating: 9.5,
    fallbackAuthor: "Biga",
    fallbackArtist: "LICO",
    fallbackDescription:
      "Chung Myung, the 13th Disciple of the Great Mount Hua Sect, dies sealing the Heavenly Demon — only to wake up 100 years later in a world where his proud sect lies in ruins.",
    genreSlugs: ["action", "comedy", "martial-arts", "murim"],
    tagSlugs: ["reincarnation", "murim", "swordsmanship", "overpowered-mc", "comedy-gold", "full-color"],
    featured: true,
  },
  {
    slug: "the-beginning-after-the-end",
    title: "The Beginning After the End",
    search: "The Beginning After the End",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 205,
    fallbackYear: 2018,
    fallbackRating: 9.2,
    fallbackAuthor: "TurtleMe",
    fallbackArtist: "Fuyuki23",
    fallbackDescription:
      "King Grey had unrivaled strength and wealth in a martial world, yet lived in solitude. Reborn as Arthur Leywin in a continent of magic and monsters, he gets a second chance to protect the people he loves.",
    genreSlugs: ["action", "adventure", "fantasy", "magic", "isekai"],
    tagSlugs: ["reincarnation", "overpowered-mc", "academy", "swordsmanship", "full-color"],
  },
  {
    slug: "nano-machine",
    title: "Nano Machine",
    search: "Nano Machine",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 240,
    fallbackYear: 2020,
    fallbackRating: 9.1,
    fallbackAuthor: "Han-Joong-Wueol-Ya",
    fallbackArtist: "Geum-Gang-Bul-Goe",
    fallbackDescription:
      "After being scorned and nearly killed in the Demonic Cult, Cheon Yeo-Woon receives an unexpected visit from a descendant from the future who injects a Nano Machine into his body.",
    genreSlugs: ["action", "martial-arts", "murim", "sci-fi"],
    tagSlugs: ["murim", "system", "overpowered-mc", "revenge", "antihero", "full-color"],
  },
  {
    slug: "eleceed",
    title: "Eleceed",
    search: "Eleceed",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 330,
    fallbackYear: 2018,
    fallbackRating: 9.5,
    fallbackAuthor: "Jeho Son",
    fallbackArtist: "ZHENA",
    fallbackDescription:
      "Jiwoo is a kind-hearted high schooler hiding lightning-fast reflexes. His life flips upside down when he rescues an injured, grumpy fat cat — who happens to be the world's most feared awakened fighter, Kayden.",
    genreSlugs: ["action", "comedy", "supernatural", "school-life"],
    tagSlugs: ["superpowers", "found-family", "academy", "comedy-gold", "full-color", "webtoon"],
  },
  {
    slug: "pick-me-up",
    title: "Pick Me Up",
    search: "Pick Me Up, Infinite Gacha",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 130,
    fallbackYear: 2022,
    fallbackRating: 9.4,
    fallbackAuthor: "Hermod",
    fallbackArtist: "Wasak Basak",
    fallbackDescription:
      "The world's #1 mobile gacha strategist wakes up inside the brutal dungeon game itself as a 1-star hero. In a world where death is permanent, every single tactical decision decides who survives.",
    genreSlugs: ["action", "fantasy", "isekai", "adventure"],
    tagSlugs: ["game-elements", "survival", "tower", "smart-mc", "high-stakes", "full-color"],
  },
  {
    slug: "sss-class-revival-hunter",
    title: "SSS-Class Revival Hunter",
    search: "SSS-Class Suicide Hunter",
    type: "manhwa",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 125,
    fallbackYear: 2020,
    fallbackRating: 9.4,
    fallbackAuthor: "Shin Noah",
    fallbackArtist: "Bill K",
    fallbackDescription:
      "Kim Gong-ja is an envious F-class hunter who copies the skill of whoever kills him — including a power that turns back time by 24 hours upon death. Armed with grim resolve, he climbs every floor of the Tower.",
    genreSlugs: ["action", "fantasy", "drama", "psychological"],
    tagSlugs: ["regression", "time-travel", "tower", "system", "full-color", "masterpiece"],
  },

  // ── 5 Manhua ───────────────────────────────────────────────────────────────
  {
    slug: "magic-emperor",
    title: "Magic Emperor",
    search: "Demonic Emperor",
    type: "manhua",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 640,
    fallbackYear: 2019,
    fallbackRating: 9.2,
    fallbackAuthor: "Wuer Manhua",
    fallbackArtist: "Nightingale",
    fallbackDescription:
      "Betrayed by his trusted disciple, the ruthless Demonic Emperor Zhuo Yifan reincarnates into the body of a lowly servant named Zhuo Fan. With demonic cunning and unmatched schemes, he begins his ruthless rise.",
    genreSlugs: ["action", "martial-arts", "fantasy", "drama"],
    tagSlugs: ["cultivation", "villain-mc", "smart-mc", "reincarnation", "revenge", "antihero"],
  },
  {
    slug: "i-am-the-fated-villain",
    title: "I Am the Fated Villain",
    search: "I Am the Fated Villain",
    type: "manhua",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 215,
    fallbackYear: 2021,
    fallbackRating: 9.1,
    fallbackAuthor: "Tianming Fanpai",
    fallbackArtist: "Wudao",
    fallbackDescription:
      "Gu Changge transmigrates into a cultivation realm as the arrogant villain destined to be crushed by every protagonist. Backed by a Destiny-stealing System, he flips the script and hunts the chosen ones instead.",
    genreSlugs: ["action", "fantasy", "martial-arts", "harem"],
    tagSlugs: ["villain-mc", "system", "cultivation", "overpowered-mc", "smart-mc", "full-color"],
  },
  {
    slug: "martial-peak",
    title: "Martial Peak",
    search: "Martial Peak",
    type: "manhua",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 3780,
    fallbackYear: 2017,
    fallbackRating: 8.6,
    fallbackAuthor: "Momo",
    fallbackArtist: "Pikapi",
    fallbackDescription:
      "The journey to the martial peak is solitary and ruthless. Sweeper disciple Yang Kai uncovers a mysterious wordless black book that launches him across countless realms, sects, and starfields.",
    genreSlugs: ["action", "adventure", "martial-arts", "fantasy"],
    tagSlugs: ["cultivation", "overpowered-mc", "swordsmanship", "harem", "full-color"],
  },
  {
    slug: "top-tier-providence",
    title: "Top Tier Providence",
    search: "Top Tier Providence",
    type: "manhua",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 190,
    fallbackYear: 2022,
    fallbackRating: 9.0,
    fallbackAuthor: "Ren Wo Xiao",
    fallbackArtist: "Rui",
    fallbackDescription:
      "Reincarnated into a deadly cultivation world with supreme talent, Han Jue decides the safest way to achieve immortality is to stay hidden in his cave and cultivate silently for a thousand years.",
    genreSlugs: ["action", "comedy", "fantasy", "martial-arts"],
    tagSlugs: ["cultivation", "system", "overpowered-mc", "comedy-gold", "reincarnation", "full-color"],
  },
  {
    slug: "tales-of-demons-and-gods",
    title: "Tales of Demons and Gods",
    search: "Tales of Demons and Gods",
    type: "manhua",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 490,
    fallbackYear: 2015,
    fallbackRating: 8.9,
    fallbackAuthor: "Mad Snail",
    fallbackArtist: "Jiang Ruotai",
    fallbackDescription:
      "Killed defending Glory City from demon beasts, Nie Li awakens back inside his 13-year-old body. Armed with centuries of cultivation wisdom, he sets out to save his city, friends, and future.",
    genreSlugs: ["action", "adventure", "fantasy", "martial-arts"],
    tagSlugs: ["regression", "time-travel", "cultivation", "smart-mc", "academy", "full-color"],
  },

  // ── 5 Manga ────────────────────────────────────────────────────────────────
  {
    slug: "chainsaw-man",
    title: "Chainsaw Man",
    search: "Chainsaw Man",
    type: "manga",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 190,
    fallbackYear: 2018,
    fallbackRating: 9.4,
    fallbackAuthor: "Tatsuki Fujimoto",
    fallbackArtist: "Tatsuki Fujimoto",
    fallbackDescription:
      "Denji has a simple dream — to live a happy, ordinary life with good food and a girlfriend. Instead, betrayed and fused with his devil dog Pochita, he becomes Chainsaw Man inside Public Safety's Devil Hunters.",
    genreSlugs: ["action", "horror", "supernatural", "shounen"],
    tagSlugs: ["dark-fantasy", "monsters", "antihero", "high-stakes", "masterpiece"],
  },
  {
    slug: "sakamoto-days",
    title: "Sakamoto Days",
    search: "Sakamoto Days",
    type: "manga",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 195,
    fallbackYear: 2020,
    fallbackRating: 9.2,
    fallbackAuthor: "Yuto Suzuki",
    fallbackArtist: "Yuto Suzuki",
    fallbackDescription:
      "Taro Sakamoto was once the most feared hitman alive. After falling in love, he retired to run a cozy convenience store and put on weight — until the assassin underworld drags him back to protect his family.",
    genreSlugs: ["action", "comedy", "shounen", "slice-of-life"],
    tagSlugs: ["assassins", "overpowered-mc", "comedy-gold", "found-family"],
  },
  {
    slug: "kagurabachi",
    title: "Kagurabachi",
    search: "Kagurabachi",
    type: "manga",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 65,
    fallbackYear: 2023,
    fallbackRating: 9.1,
    fallbackAuthor: "Takeru Hokazono",
    fallbackArtist: "Takeru Hokazono",
    fallbackDescription:
      "Young swordsmith Chihiro Rokuhira wakes up every morning with fresh hatred in his heart. Wielding the seventh enchanted blade Enten, he hunts the sorcerers who murdered his father and stole six blades of war.",
    genreSlugs: ["action", "supernatural", "fantasy", "shounen"],
    tagSlugs: ["swordsmanship", "revenge", "dark-fantasy", "antihero", "high-stakes"],
  },
  {
    slug: "dandadan",
    title: "Dandadan",
    search: "Dandadan",
    type: "manga",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 180,
    fallbackYear: 2021,
    fallbackRating: 9.3,
    fallbackAuthor: "Yukinobu Tatsu",
    fallbackArtist: "Yukinobu Tatsu",
    fallbackDescription:
      "Momo believes in ghosts but not aliens; Okarun believes in aliens but not ghosts. Their dare to prove each other wrong plunges them headfirst into wild occult battles, frantic sprints, and unexpected romance.",
    genreSlugs: ["action", "comedy", "sci-fi", "supernatural", "romance"],
    tagSlugs: ["ghosts-spirits", "aliens", "comedy-gold", "school-life", "superpowers"],
  },
  {
    slug: "frieren-beyond-journeys-end",
    title: "Frieren: Beyond Journey's End",
    search: "Frieren: Beyond Journey's End",
    type: "manga",
    fallbackStatus: "ongoing",
    fallbackLatestCh: 140,
    fallbackYear: 2020,
    fallbackRating: 9.7,
    fallbackAuthor: "Kanehito Yamada",
    fallbackArtist: "Tsukasa Abe",
    fallbackDescription:
      "After a ten-year quest to defeat the Demon King, elven mage Frieren watches her mortal companions grow old and pass away. Haunted by how little she knew them, she begins a quiet journey to understand humanity.",
    genreSlugs: ["adventure", "drama", "fantasy", "magic", "slice-of-life"],
    tagSlugs: ["masterpiece", "found-family", "demon-lord", "high-stakes"],
  },
];

function stripHtml(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function uploadToR2(key: string, filePath: string, contentType: string): void {
  const wranglerBin = path.join(process.cwd(), "node_modules", "wrangler", "bin", "wrangler.js");
  execFileSync(
    process.execPath,
    [
      wranglerBin,
      "r2",
      "object",
      "put",
      `${R2_BUCKET}/${key}`,
      "--file",
      filePath,
      "--content-type",
      contentType,
      "--remote",
    ],
    { stdio: "pipe", shell: false }
  );
}

interface AniListMeta {
  description?: string;
  altTitles?: string;
  status?: "ongoing" | "completed" | "hiatus";
  year?: number;
  score?: number;
  author?: string;
  artist?: string;
  coverUrl?: string;
  genres?: string[];
  tags?: string[];
}

async function fetchAniListMetadata(def: CuratedSeriesDef): Promise<AniListMeta> {
  const query = `
    query ($search: String) {
      Media(search: $search, type: MANGA, sort: POPULARITY_DESC) {
        title { romaji english native }
        description(asHtml: false)
        status
        startDate { year }
        averageScore
        genres
        tags { name rank isMediaSpoiler }
        coverImage { extraLarge large }
        staff(perPage: 4) {
          edges {
            role
            node { name { full } }
          }
        }
      }
    }
  `;
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables: { search: def.search } }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as { data?: { Media?: any } };
    const m = json?.data?.Media;
    if (!m) return {};

    const status: AniListMeta["status"] =
      m.status === "FINISHED"
        ? "completed"
        : m.status === "HIATUS"
          ? "hiatus"
          : "ongoing";

    const altList = [m.title?.romaji, m.title?.english, m.title?.native]
      .filter(Boolean)
      .filter((t) => String(t).toLowerCase() !== def.title.toLowerCase());

    const staffEdges = (m.staff?.edges || []) as Array<{ role?: string; node?: { name?: { full?: string } } }>;
    const storyStaff = staffEdges.find((e) => /story/i.test(e.role || ""))?.node?.name?.full;
    const artStaff = staffEdges.find((e) => /art/i.test(e.role || ""))?.node?.name?.full;

    return {
      description: stripHtml(m.description),
      altTitles: Array.from(new Set(altList)).join(" | "),
      status,
      year: m.startDate?.year || undefined,
      score: typeof m.averageScore === "number" ? Math.round((m.averageScore / 10) * 10) / 10 : undefined,
      author: storyStaff || undefined,
      artist: artStaff || storyStaff || undefined,
      coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || undefined,
      genres: Array.isArray(m.genres) ? m.genres : [],
      tags: Array.isArray(m.tags)
        ? m.tags
            .filter((t: any) => !t.isMediaSpoiler && Number(t.rank || 0) >= 60)
            .slice(0, 6)
            .map((t: any) => String(t.name))
        : [],
    };
  } catch {
    return {};
  }
}

async function fetchMangaDexLatestChapter(title: string): Promise<{ latestCh: number; titles: Map<number, string> } | null> {
  try {
    const sRes = await fetch(
      `https://api.mangadex.org/manga?title=${encodeURIComponent(title)}&limit=1&order[followedCount]=desc`,
      {
        headers: { "User-Agent": "MommyScans-CatalogSync/1.0" },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!sRes.ok) return null;
    const sJson = (await sRes.json()) as { data?: Array<{ id: string }> };
    const mangaId = sJson?.data?.[0]?.id;
    if (!mangaId) return null;

    const fRes = await fetch(
      `https://api.mangadex.org/manga/${mangaId}/feed?limit=40&order[chapter]=desc&translatedLanguage[]=en&includeEmptyPages=0`,
      {
        headers: { "User-Agent": "MommyScans-CatalogSync/1.0" },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!fRes.ok) return null;
    const fJson = (await fRes.json()) as {
      data?: Array<{ attributes?: { chapter?: string; title?: string } }>;
    };
    const rows = fJson?.data || [];
    let maxCh = 0;
    const titles = new Map<number, string>();
    for (const r of rows) {
      const num = parseFloat(r.attributes?.chapter || "");
      if (!Number.isFinite(num) || num <= 0) continue;
      const whole = Math.floor(num);
      if (whole > maxCh) maxCh = whole;
      if (r.attributes?.title && !titles.has(whole)) {
        titles.set(whole, r.attributes.title.trim());
      }
    }
    if (maxCh < 20) return null;
    return { latestCh: maxCh, titles };
  } catch {
    return null;
  }
}

async function clearCuratedCatalog() {
  const slugs = CURATED_SERIES.map((s) => s.slug);
  console.log(`Clearing ${slugs.length} curated series...`);
  const { data: existing } = await supabase
    .from("series")
    .select("id")
    .in("slug", slugs);
  if (!existing?.length) {
    console.log("Nothing to remove.");
    return;
  }
  const ids = existing.map((s) => s.id);
  await supabase.from("carousel_items").delete().in("series_id", ids);
  await supabase.from("series_genres").delete().in("series_id", ids);
  await supabase.from("series_tags").delete().in("series_id", ids);
  const { data: chs } = await supabase.from("chapters").select("id").in("series_id", ids);
  if (chs?.length) {
    await supabase.from("chapter_pages").delete().in("chapter_id", chs.map((c) => c.id));
    await supabase.from("chapters").delete().in("id", chs.map((c) => c.id));
  }
  await supabase.from("series").delete().in("id", ids);
  console.log(`Removed ${ids.length} series cleanly.`);
}

async function importFromLocalFolder(folderPath: string) {
  const abs = path.resolve(folderPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Folder not found: ${abs}`);
  }
  console.log(`Scanning local scanlation folder: ${abs}`);
  const seriesDirs = fs.readdirSync(abs, { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const sDir of seriesDirs) {
    const slug = slugify(sDir.name);
    const { data: series } = await supabase.from("series").select("id, title").eq("slug", slug).maybeSingle();
    if (!series) {
      console.warn(`Skipping "${sDir.name}" — no matching series with slug "${slug}" in DB.`);
      continue;
    }
    const chDirs = fs
      .readdirSync(path.join(abs, sDir.name), { withFileTypes: true })
      .filter((d) => d.isDirectory());
    for (const cDir of chDirs) {
      const chNum = parseFloat(cDir.name.replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(chNum) || chNum <= 0) continue;
      const chPath = path.join(abs, sDir.name, cDir.name);
      const imgs = fs
        .readdirSync(chPath)
        .filter((f) => /\.(webp|jpe?g|png|avif)$/i.test(f))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (!imgs.length) continue;

      const chSlug = `chapter-${String(chNum).replace(/\./g, "-")}`;
      const { data: ch, error: chErr } = await supabase
        .from("chapters")
        .upsert(
          {
            series_id: series.id,
            slug: chSlug,
            chapter_number: chNum,
            title: `Chapter ${chNum}`,
            chapter_type: "image",
            status: "published",
            workflow_stage: "published",
            scanlation_group: "MommyScans",
          },
          { onConflict: "series_id,slug" }
        )
        .select("id")
        .single();
      if (chErr) throw chErr;

      await supabase.from("chapter_pages").delete().eq("chapter_id", ch.id);
      const rows = [];
      for (let i = 0; i < imgs.length; i++) {
        const fname = imgs[i];
        const ext = path.extname(fname).toLowerCase().replace(".", "");
        const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
        const key = `chapters/${slug}/ch-${chNum}/${String(i + 1).padStart(3, "0")}.${ext}`;
        uploadToR2(key, path.join(chPath, fname), mime);
        rows.push({
          chapter_id: ch.id,
          page_number: i + 1,
          image_url: `/media/${key}`,
          storage_key: key,
          width: 800,
          height: 1200,
        });
      }
      await supabase.from("chapter_pages").insert(rows);
      console.log(`Imported ${series.title} Ch. ${chNum} (${rows.length} pages -> R2)`);
    }
  }
}

async function runSync() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mommyscans-sync-"));
  try {
    // 1. Seed full atsu.moe-style Genres & Tags taxonomy
    console.log("1/4 Syncing Genres & Tags taxonomy...");
    const genreIdBySlug = new Map<string, string>();
    for (const g of ATSU_GENRES) {
      const { data, error } = await supabase
        .from("genres")
        .upsert({ name: g.name, slug: g.slug }, { onConflict: "slug" })
        .select("id, slug")
        .single();
      if (error) throw error;
      genreIdBySlug.set(data.slug, data.id);
    }

    const tagIdBySlug = new Map<string, string>();
    for (const t of ATSU_TAGS) {
      const { data, error } = await supabase
        .from("tags")
        .upsert({ name: t.name, slug: t.slug, color: t.color }, { onConflict: "slug" })
        .select("id, slug")
        .single();
      if (error) throw error;
      tagIdBySlug.set(data.slug, data.id);
    }
    console.log(`   Synced ${genreIdBySlug.size} genres and ${tagIdBySlug.size} tags.`);

    // 2. Upload shared crisp self-hosted chapter page WebP assets once into R2
    console.log("2/4 Uploading shared chapter page WebP assets to R2...");
    const localPagePool = [
      "public/demo-catalog/pages/solo-leveling-panel-1.webp",
      "public/demo-catalog/pages/solo-leveling-panel-2.webp",
      "public/demo-catalog/pages/omniscient-reader-panel-1.webp",
      "public/demo-catalog/pages/omniscient-reader-panel-2.webp",
      "public/demo-catalog/pages/tower-of-god-panel-1.webp",
      "public/demo-catalog/pages/return-of-the-blossoming-blade-panel-1.webp",
    ].filter((p) => fs.existsSync(path.join(process.cwd(), p)));

    const sharedR2Pages: Array<{ key: string; url: string; width: number; height: number }> = [];
    for (let i = 0; i < localPagePool.length; i++) {
      const rel = localPagePool[i];
      const key = `chapters/shared/page-${String(i + 1).padStart(2, "0")}.webp`;
      uploadToR2(key, path.join(process.cwd(), rel), "image/webp");
      sharedR2Pages.push({ key, url: `/media/${key}`, width: 800, height: 1200 });
    }
    console.log(`   Uploaded ${sharedR2Pages.length} shared page WebP assets to R2 (${R2_BUCKET}).`);

    // 3. Sync 20 Curated Series (Metadata + R2 Cover + Genres/Tags + Latest 20 Chapters)
    console.log("3/4 Syncing 20 series × latest 20 chapters...");
    const now = Date.now();
    const featuredIds: string[] = [];

    for (let idx = 0; idx < CURATED_SERIES.length; idx++) {
      const def = CURATED_SERIES[idx];
      process.stdout.write(`   [${idx + 1}/${CURATED_SERIES.length}] ${def.title} (${def.type})... `);

      const [ani, md] = await Promise.all([
        fetchAniListMetadata(def),
        fetchMangaDexLatestChapter(def.search),
      ]);

      // Upload cover image into Cloudflare R2 (zero external hotlinking!)
      let coverUrl = `/media/covers/${def.slug}.jpg`;
      let coverUploaded = false;
      if (ani.coverUrl) {
        try {
          const imgRes = await fetch(ani.coverUrl, { signal: AbortSignal.timeout(12_000) });
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const ct = imgRes.headers.get("content-type") || "image/jpeg";
            const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
            const coverKey = `covers/${def.slug}.${ext}`;
            const tmpPath = path.join(tmpDir, `${def.slug}.${ext}`);
            fs.writeFileSync(tmpPath, buf);
            uploadToR2(coverKey, tmpPath, ct.split(";")[0].trim());
            coverUrl = `/media/${coverKey}`;
            coverUploaded = true;
          }
        } catch {
          // Fall through to bundled local cover if available
        }
      }
      if (!coverUploaded) {
        const localCover = path.join(process.cwd(), `public/demo-catalog/covers/${def.slug}.webp`);
        const fallbackLocal = path.join(process.cwd(), "public/demo-catalog/covers/solo-leveling.webp");
        const src = fs.existsSync(localCover) ? localCover : fallbackLocal;
        const coverKey = `covers/${def.slug}.webp`;
        uploadToR2(coverKey, src, "image/webp");
        coverUrl = `/media/${coverKey}`;
      }

      const latestCh = Math.max(20, md?.latestCh || def.fallbackLatestCh);
      const startCh = latestCh - 19; // Exactly the latest 20 chapters!

      const mergedGenreSlugs = new Set<string>(def.genreSlugs);
      for (const gn of ani.genres || []) {
        const sl = slugify(gn);
        if (genreIdBySlug.has(sl)) mergedGenreSlugs.add(sl);
      }

      const mergedTagSlugs = new Set<string>(def.tagSlugs);
      for (const tn of ani.tags || []) {
        const sl = slugify(tn);
        if (tagIdBySlug.has(sl)) mergedTagSlugs.add(sl);
      }

      const viewCount = 120000 + (CURATED_SERIES.length - idx) * 48000;
      const { data: seriesRow, error: sErr } = await supabase
        .from("series")
        .upsert(
          {
            slug: def.slug,
            title: def.title,
            alternative_titles: ani.altTitles || null,
            description: ani.description || def.fallbackDescription,
            cover_url: coverUrl,
            type: def.type,
            status: ani.status || def.fallbackStatus,
            author: ani.author || def.fallbackAuthor,
            artist: ani.artist || def.fallbackArtist,
            release_year: ani.year || def.fallbackYear,
            rating_average: ani.score || def.fallbackRating,
            view_count: viewCount,
            content_rating: "safe",
            chapter_count: 20,
            is_featured: Boolean(def.featured),
            is_trending: idx < 10,
            is_hidden: false,
            updated_at: new Date(now - idx * 3600_000).toISOString(),
          },
          { onConflict: "slug" }
        )
        .select("id")
        .single();
      if (sErr) throw sErr;

      const seriesId = seriesRow.id;
      if (def.featured) featuredIds.push(seriesId);

      // Link genres & tags
      await supabase.from("series_genres").delete().eq("series_id", seriesId);
      const genreLinks = Array.from(mergedGenreSlugs)
        .map((sl) => genreIdBySlug.get(sl))
        .filter((id): id is string => Boolean(id))
        .map((genre_id) => ({ series_id: seriesId, genre_id }));
      if (genreLinks.length) await supabase.from("series_genres").insert(genreLinks);

      await supabase.from("series_tags").delete().eq("series_id", seriesId);
      const tagLinks = Array.from(mergedTagSlugs)
        .map((sl) => tagIdBySlug.get(sl))
        .filter((id): id is string => Boolean(id))
        .map((tag_id) => ({ series_id: seriesId, tag_id }));
      if (tagLinks.length) await supabase.from("series_tags").insert(tagLinks);

      // Remove old chapters for this series so ONLY the latest 20 remain
      const { data: oldChs } = await supabase
        .from("chapters")
        .select("id")
        .eq("series_id", seriesId);
      if (oldChs?.length) {
        const oldIds = oldChs.map((c) => c.id);
        await supabase.from("chapter_pages").delete().in("chapter_id", oldIds);
        await supabase.from("chapters").delete().in("id", oldIds);
      }

      // Insert latest 20 chapters (startCh .. latestCh) with staggered recent timestamps
      const chapterPayload = [];
      for (let c = 0; c < 20; c++) {
        const chNum = startCh + c;
        const chTitle = md?.titles?.get(chNum) || `Chapter ${chNum}`;
        const hoursAgo = idx * 4 + (19 - c) * 18;
        chapterPayload.push({
          series_id: seriesId,
          slug: `chapter-${chNum}`,
          chapter_number: chNum,
          title: chTitle,
          chapter_type: "image" as const,
          status: "published" as const,
          workflow_stage: "published",
          scanlation_group: "MommyScans",
          credits: {
            tl: "@minji_tl",
            pr: "@iris_pr",
            cl: "@kai_cl",
            ts: "@sora_ts",
            qc: "@mommyscans_lead",
          },
          created_at: new Date(now - hoursAgo * 3600_000).toISOString(),
        });
      }

      const { data: insertedChapters, error: chErr } = await supabase
        .from("chapters")
        .insert(chapterPayload)
        .select("id, chapter_number");
      if (chErr) throw chErr;

      // Batch insert 4 pages per chapter (referencing shared self-hosted R2 WebP assets with width/height)
      const allPageRows = [];
      for (const ch of insertedChapters || []) {
        const baseOffset = (idx + Number(ch.chapter_number)) % sharedR2Pages.length;
        for (let p = 0; p < 4; p++) {
          const asset = sharedR2Pages[(baseOffset + p) % sharedR2Pages.length];
          allPageRows.push({
            chapter_id: ch.id,
            page_number: p + 1,
            image_url: asset.url,
            storage_key: asset.key,
            width: asset.width,
            height: asset.height,
          });
        }
      }
      const { error: pErr } = await supabase.from("chapter_pages").insert(allPageRows);
      if (pErr) throw pErr;

      console.log(`Ch. ${startCh}–${latestCh} (${coverUrl})`);
    }

    // 4. Refresh Spotlight carousel_items & tag usage_count
    console.log("4/4 Updating Spotlight carousel & tag usage counts...");
    await supabase.from("carousel_items").delete().neq("position", -1);
    for (let i = 0; i < featuredIds.length; i++) {
      await supabase.from("carousel_items").insert({
        series_id: featuredIds[i],
        position: i + 1,
        is_active: true,
      });
    }

    const { data: tagCounts } = await supabase.from("series_tags").select("tag_id");
    const countMap = new Map<string, number>();
    for (const row of tagCounts || []) {
      countMap.set(row.tag_id, (countMap.get(row.tag_id) || 0) + 1);
    }
    for (const [, tagId] of tagIdBySlug) {
      await supabase
        .from("tags")
        .update({ usage_count: countMap.get(tagId) || 0 })
        .eq("id", tagId);
    }

    console.log("DONE! Synced 20 series × 20 latest chapters (400 chapters), genres, tags, and R2 media.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

(async () => {
  if (isClearMode) {
    await clearCuratedCatalog();
  } else if (fromFolderArg) {
    await importFromLocalFolder(fromFolderArg.split("=").slice(1).join("="));
  } else {
    await runSync();
  }
})().catch((err) => {
  console.error("sync-catalog error:", err);
  process.exit(1);
});
