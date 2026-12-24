/**
 * Syncs all 21 canonical atsu.moe Genres and all 6,249 categorized Tags (across 20 Categories)
 * into Supabase `public.genres` and `public.tags`, and enriches existing series with accurate
 * categorized tags so tri-state filtering works across every category out of the box.
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const TAXONOMY_PATH = path.join(ROOT, "public", "data", "atsu-explore-taxonomy.json");

const envText = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8");
const env = {};
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}

const supa = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CATEGORY_COLORS = {
  "Activities": "#38bdf8",
  "Audience Demographics": "#a78bfa",
  "Audiobook": "#2dd4bf",
  "Character Archetype": "#f59e0b",
  "Character Traits": "#f472b6",
  "Character Types": "#60a5fa",
  "Derivative Work": "#94a3b8",
  "Locations": "#34d399",
  "Narrative Tropes": "#c084fc",
  "Objects": "#fbbf24",
  "Occupations": "#22d3ee",
  "Relationship": "#fb7185",
  "Settings": "#4ade80",
  "Sexual Content": "#f43f5e",
  "Species & Creatures": "#10b981",
  "Themes": "#8b5cf6",
  "Time Period": "#d97706",
  "Tone": "#64748b",
  "Work Info": "#0ea5e9",
  "World Building": "#14b8a6",
};

const taxonomy = JSON.parse(fs.readFileSync(TAXONOMY_PATH, "utf8"));

// 1. Upsert all 21 canonical atsu.moe genres into public.genres
const genreRows = taxonomy.genres.map((g) => ({
  name: g.name,
  slug: g.slug,
}));

const { error: genreErr } = await supa
  .from("genres")
  .upsert(genreRows, { onConflict: "slug" });
if (genreErr) {
  throw new Error(`Failed upserting genres: ${genreErr.message}`);
}

// 2. Prepare all 6,249 categorized tags and upsert in 500-row batches
const tagRows = [];
for (const cat of taxonomy.categories) {
  const color = CATEGORY_COLORS[cat.group] || "#8b5cf6";
  for (const [atsuId, slug, name, adultFlag, safeCount, adultCount] of cat.tags) {
    const isAdultOnlyOrFlagged = Boolean(adultFlag) || safeCount === 0;
    const desc = isAdultOnlyOrFlagged
      ? `Category: ${cat.group} · Adult · atsu:${atsuId}`
      : `Category: ${cat.group} · atsu:${atsuId}`;
    tagRows.push({
      name,
      slug,
      description: desc,
      color,
    });
  }
}

const BATCH_SIZE = 500;
let upsertedTags = 0;
for (let i = 0; i < tagRows.length; i += BATCH_SIZE) {
  const slice = tagRows.slice(i, i + BATCH_SIZE);
  const { error: tagErr } = await supa
    .from("tags")
    .upsert(slice, { onConflict: "slug" });
  if (tagErr) {
    throw new Error(`Failed upserting tag batch at ${i}: ${tagErr.message}`);
  }
  upsertedTags += slice.length;
}

// 3. Also categorize any pre-existing custom MommyScans tags that didn't already have a Category description
const LEGACY_TAG_CATEGORY_MAP = {
  "overpowered-mc": "Character Archetype",
  "smart-mc": "Character Traits",
  "villain-mc": "Character Archetype",
  "antihero": "Character Archetype",
  "male-protagonist": "Character Types",
  "assassins": "Occupations",
  "hunters": "Occupations",
  "necromancer": "Occupations",
  "demon-lord": "Character Types",
  "demons": "Species & Creatures",
  "monsters": "Species & Creatures",
  "aliens": "Species & Creatures",
  "ghosts-spirits": "Species & Creatures",
  "creature-taming": "Activities",
  "swordsmanship": "Activities",
  "dungeons": "Locations",
  "dungeon": "Locations",
  "tower": "Locations",
  "academy": "Locations",
  "urban-fantasy": "Settings",
  "post-apocalyptic": "Settings",
  "dark-fantasy": "Themes",
  "murim": "Settings",
  "cultivation": "Themes",
  "martial-arts": "Activities",
  "system": "Narrative Tropes",
  "game-elements": "Narrative Tropes",
  "regression": "Narrative Tropes",
  "reincarnation": "Narrative Tropes",
  "isekai": "Narrative Tropes",
  "time-travel": "Narrative Tropes",
  "revenge": "Themes",
  "survival": "Themes",
  "politics": "Themes",
  "kingdom-building": "Themes",
  "high-stakes": "Tone",
  "comedy-gold": "Tone",
  "gore": "Themes",
  "found-family": "Relationship",
  "heterosexual": "Relationship",
  "adult-cast": "Character Types",
  "primarily-adult-cast": "Character Types",
  "superpowers": "World Building",
  "full-color": "Work Info",
  "webtoon": "Work Info",
  "masterpiece": "Work Info",
  "foreign": "Settings",
};

for (const [slug, group] of Object.entries(LEGACY_TAG_CATEGORY_MAP)) {
  await supa
    .from("tags")
    .update({
      description: `Category: ${group}`,
      color: CATEGORY_COLORS[group] || "#8b5cf6",
    })
    .eq("slug", slug)
    .is("description", null);
}

// 4. Enrich our 20 catalog series with canonical atsu.moe categorized tags so every major category is populated
const SERIES_EXTRA_ATSU_TAGS = {
  "solo-leveling": ["shounen", "dungeon-exploring", "hunting", "necromancy", "magic", "monsters", "long-strip", "full-color", "adapted-to-anime", "level-system"],
  "omniscient-reader": ["shounen", "apocalypse", "survival", "strategic-minds", "swordplay", "monsters", "gods", "long-strip", "full-color", "based-on-a-web-novel"],
  "pick-me-up": ["shounen", "tower-climbing", "tournaments", "battles", "swordplay", "game", "magic", "long-strip", "full-color", "based-on-a-web-novel"],
  "eleceed": ["shounen", "cats", "training", "martial-arts", "hand-to-hand-combat", "friendship", "school", "long-strip", "full-color"],
  "sakamoto-days": ["shounen", "assassins", "organized-crime", "fights", "married-couple", "family", "convenience-store", "adapted-to-anime"],
  "chainsaw-man": ["shounen", "demons", "hunters", "gore", "tragedy", "anti-hero", "dark-comedy", "urban", "adapted-to-anime"],
  "kagurabachi": ["shounen", "swordplay", "revenge", "sorcery", "magic", "organized-crime", "katana"],
  "dandadan": ["shounen", "aliens", "ghosts", "exorcism", "high-school", "romantic-subplot", "adapted-to-anime"],
  "frieren-beyond-journeys-end": ["shounen", "elves", "mages", "magic", "travel", "time-skip", "melancholic", "medieval", "adapted-to-anime"],
  "the-greatest-estate-developer": ["shounen", "isekaid-into-a-novel", "engineering", "construction", "farming", "medieval", "nobility", "long-strip", "full-color"],
  "tower-of-god": ["shounen", "tower-climbing", "betrayal", "competitions", "magic", "tests", "long-strip", "full-color", "adapted-to-anime"],
  "return-of-the-blossoming-blade": ["shounen", "reincarnation", "swordplay", "martial-arts", "sects", "ancient-china", "training", "long-strip", "full-color"],
  "the-beginning-after-the-end": ["shounen", "reincarnation", "magic", "elemental-magic", "dragons", "academy", "royalty", "long-strip", "full-color"],
  "nano-machine": ["seinen", "time-travel", "artificial-intelligence", "swordplay", "ancient-china", "revenge", "sects", "long-strip", "full-color"],
  "sss-class-revival-hunter": ["shounen", "time-loop", "tower-climbing", "swordplay", "ghosts", "psychological", "long-strip", "full-color"],
  "magic-emperor": ["shounen", "betrayal", "anti-hero", "pill-concocting", "ancient-china", "scheming", "long-strip", "full-color"],
  "i-am-the-fated-villain": ["seinen", "villain", "scheming", "ancient-china", "sects", "system", "long-strip", "full-color"],
  "martial-peak": ["shounen", "ancient-china", "sects", "alchemy", "training", "long-strip", "full-color"],
  "top-tier-providence": ["shounen", "immortals", "ancient-china", "sects", "parody", "long-strip", "full-color"],
  "tales-of-demons-and-gods": ["shounen", "time-travel", "alchemy", "demons", "academy", "ancient-china", "full-color"],
};

const neededSlugs = Array.from(
  new Set(Object.values(SERIES_EXTRA_ATSU_TAGS).flat())
);
const { data: resolvedTags } = await supa
  .from("tags")
  .select("id, slug")
  .in("slug", neededSlugs);
const tagIdBySlug = new Map((resolvedTags || []).map((t) => [t.slug, t.id]));

const { data: liveSeries } = await supa
  .from("series")
  .select("id, slug")
  .in("slug", Object.keys(SERIES_EXTRA_ATSU_TAGS));

const seriesTagLinks = [];
for (const s of liveSeries || []) {
  const slugs = SERIES_EXTRA_ATSU_TAGS[s.slug] || [];
  for (const sl of slugs) {
    const tid = tagIdBySlug.get(sl);
    if (tid) {
      seriesTagLinks.push({ series_id: s.id, tag_id: tid });
    }
  }
}

if (seriesTagLinks.length > 0) {
  const { error: linkErr } = await supa
    .from("series_tags")
    .upsert(seriesTagLinks, { onConflict: "series_id,tag_id", ignoreDuplicates: true });
  if (linkErr) {
    throw new Error(`Failed linking enriched series tags: ${linkErr.message}`);
  }
}

const [{ count: finalGenreCount }, { count: finalTagCount }, { count: finalLinksCount }] =
  await Promise.all([
    supa.from("genres").select("id", { count: "exact", head: true }),
    supa.from("tags").select("id", { count: "exact", head: true }),
    supa.from("series_tags").select("tag_id", { count: "exact", head: true }),
  ]);

console.log(
  JSON.stringify(
    {
      ok: true,
      upsertedCanonicalGenres: genreRows.length,
      upsertedCategorizedTags: upsertedTags,
      enrichedSeriesTagLinks: seriesTagLinks.length,
      dbTotalGenres: finalGenreCount,
      dbTotalTags: finalTagCount,
      dbTotalSeriesTagLinks: finalLinksCount,
    },
    null,
    2
  )
);
