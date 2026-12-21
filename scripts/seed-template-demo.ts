/**
 * One-command Demo Catalog Seeder for Template Buyers
 *
 * Usage:
 *   npm run seed:demo          # Seeds the 5 demo manhwas + 25 chapters into your Supabase DB
 *   npm run seed:demo:clear    # Removes only the 5 demo manhwas (leaves your own series untouched)
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  DEMO_GENRES,
  DEMO_SERIES,
  DEMO_SERIES_SLUGS,
  DEMO_TAGS,
} from "../src/data/demo-catalog";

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

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.\n" +
      "Add them to .env.local before running `npm run seed:demo`."
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const isClearMode = process.argv.includes("--clear");
const shouldSeedAdmin =
  process.argv.includes("--with-admin") ||
  Boolean(process.env.SEED_ADMIN_EMAIL && process.env.SEED_ADMIN_PASSWORD);

async function seedAdminUser() {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@demo.local").trim();
  const password = process.env.SEED_ADMIN_PASSWORD || "AdminDemo123!";
  const username = (process.env.SEED_ADMIN_USERNAME || "admin").trim();

  console.log(`Ensuring admin account exists: ${email}`);
  const { data: listData } = await supabase.auth.admin.listUsers();
  let user = listData?.users?.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );

  if (!user) {
    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username },
      });
    if (createErr) throw createErr;
    user = created.user;
    console.log(`Created admin user (${user.id}).`);
  } else {
    console.log(`Admin user already exists (${user.id}).`);
  }

  const { error: roleErr } = await supabase
    .from("user_roles")
    .upsert({ user_id: user.id, role: "admin" }, { onConflict: "user_id,role" });
  if (roleErr) {
    console.warn("Could not upsert user_roles automatically:", roleErr.message);
  } else {
    console.log(`Assigned 'admin' role to ${email}.`);
  }
}

async function clearDemoCatalog() {
  console.log("Removing bundled demo series by slug...");
  const { data: existing, error: fetchErr } = await supabase
    .from("series")
    .select("id, slug")
    .in("slug", DEMO_SERIES_SLUGS);

  if (fetchErr) throw fetchErr;
  if (!existing || existing.length === 0) {
    console.log("No demo series found in database. Nothing to remove.");
    return;
  }

  const ids = existing.map((s) => s.id);
  await supabase.from("carousel_items").delete().in("series_id", ids);
  await supabase.from("series_genres").delete().in("series_id", ids);
  await supabase.from("series_tags").delete().in("series_id", ids);

  const { data: chapters } = await supabase
    .from("chapters")
    .select("id")
    .in("series_id", ids);
  if (chapters && chapters.length > 0) {
    const chIds = chapters.map((c) => c.id);
    await supabase.from("chapter_pages").delete().in("chapter_id", chIds);
    await supabase.from("chapters").delete().in("id", chIds);
  }

  const { error: delErr } = await supabase.from("series").delete().in("id", ids);
  if (delErr) throw delErr;
  console.log(`Removed ${existing.length} demo series cleanly.`);
}

async function seedDemoCatalog() {
  console.log("Seeding genres & tags...");
  const genreIdBySlug = new Map<string, string>();
  for (const g of DEMO_GENRES) {
    const { data, error } = await supabase
      .from("genres")
      .upsert({ name: g.name, slug: g.slug }, { onConflict: "slug" })
      .select("id, slug")
      .single();
    if (error) throw error;
    genreIdBySlug.set(data.slug, data.id);
  }

  const tagIdBySlug = new Map<string, string>();
  for (const t of DEMO_TAGS) {
    const { data, error } = await supabase
      .from("tags")
      .upsert({ name: t.name, slug: t.slug, color: t.color }, { onConflict: "slug" })
      .select("id, slug")
      .single();
    if (error) throw error;
    tagIdBySlug.set(data.slug, data.id);
  }

  for (let i = 0; i < DEMO_SERIES.length; i++) {
    const s = DEMO_SERIES[i];
    console.log(`Seeding series (${i + 1}/${DEMO_SERIES.length}): ${s.title}`);

    const { data: seriesRow, error: seriesErr } = await supabase
      .from("series")
      .upsert(
        {
          slug: s.slug,
          title: s.title,
          alternative_titles: s.alternative_titles,
          description: s.description,
          cover_url: s.cover_url,
          type: s.type,
          status: s.status,
          rating_average: s.rating_average,
          view_count: s.view_count,
          author: s.author,
          artist: s.artist,
          release_year: s.release_year,
          content_rating: s.content_rating,
          chapter_count: s.chapters.length,
          is_hidden: false,
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();
    if (seriesErr) throw seriesErr;

    const seriesId = seriesRow.id;

    // Link genres & tags
    await supabase.from("series_genres").delete().eq("series_id", seriesId);
    const genreRows = s.genreSlugs
      .map((slug) => genreIdBySlug.get(slug))
      .filter(Boolean)
      .map((genre_id) => ({ series_id: seriesId, genre_id }));
    if (genreRows.length > 0) {
      await supabase.from("series_genres").insert(genreRows);
    }

    await supabase.from("series_tags").delete().eq("series_id", seriesId);
    const tagRows = s.tagSlugs
      .map((slug) => tagIdBySlug.get(slug))
      .filter(Boolean)
      .map((tag_id) => ({ series_id: seriesId, tag_id }));
    if (tagRows.length > 0) {
      await supabase.from("series_tags").insert(tagRows);
    }

    // Ensure carousel entry
    const { data: existingCarousel } = await supabase
      .from("carousel_items")
      .select("id")
      .eq("series_id", seriesId)
      .limit(1);
    if (!existingCarousel || existingCarousel.length === 0) {
      await supabase.from("carousel_items").insert({
        series_id: seriesId,
        position: i + 1,
        is_active: true,
      });
    }

    // Seed chapters & pages
    for (const ch of s.chapters) {
      const { data: existingCh } = await supabase
        .from("chapters")
        .select("id")
        .eq("series_id", seriesId)
        .eq("slug", ch.slug)
        .limit(1);

      let chapterId: string;
      if (existingCh && existingCh.length > 0) {
        chapterId = existingCh[0].id;
      } else {
        const { data: insertedCh, error: chErr } = await supabase
          .from("chapters")
          .insert({
            series_id: seriesId,
            slug: ch.slug,
            chapter_number: ch.chapter_number,
            title: ch.title,
            chapter_type: ch.chapter_type === "novel" ? "novel" : "image",
            status: ch.status,
            scanlation_group: ch.scanlation_group,
            created_at: ch.created_at,
          })
          .select("id")
          .single();
        if (chErr) throw chErr;
        chapterId = insertedCh.id;
      }

      await supabase.from("chapter_pages").delete().eq("chapter_id", chapterId);
      const pageRows = ch.pages.map((p) => ({
        chapter_id: chapterId,
        page_number: p.page_number,
        image_url: p.image_url,
      }));
      const { error: pagesErr } = await supabase.from("chapter_pages").insert(pageRows);
      if (pagesErr) throw pagesErr;
    }
  }

  if (shouldSeedAdmin) {
    await seedAdminUser();
  }

  console.log("Done! Seeded 5 demo manhwas and 25 chapters (100 pages).");
}

(isClearMode ? clearDemoCatalog() : seedDemoCatalog()).catch((err) => {
  console.error("Demo seed error:", err);
  process.exit(1);
});
