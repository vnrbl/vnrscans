import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  ATSU_TRACKER_ORDER,
  TRACKER_OFFICIAL_LOGO_PATHS,
  resolveSeriesTrackers,
  type TrackerProviderId,
} from "../../src/components/series/ExternalTrackerLogos";

test("ATSU_TRACKER_ORDER matches the exact 11-tracker sequence displayed on atsu.moe", () => {
  assert.deepEqual(ATSU_TRACKER_ORDER, [
    "anilist",
    "mal",
    "kuroiru",
    "mangaupdates",
    "mangabaka",
    "kenmei",
    "animeplanet",
    "kitsu",
    "ann",
    "comick",
    "toraka",
  ]);
});

test("Manga, Manhwa, and Manhua series resolve all 11 atsu.moe external trackers with safe HTTPS URLs", () => {
  const trackers = resolveSeriesTrackers({
    title: "Pick Me Up",
    slug: "pick-me-up",
    seriesType: "manhwa",
  });

  assert.equal(trackers.length, 11);
  assert.deepEqual(
    trackers.map((t) => t.id),
    [...ATSU_TRACKER_ORDER]
  );
  for (const tr of trackers) {
    assert.ok(tr.href.startsWith("https://"), `Expected https:// href for ${tr.id}, got ${tr.href}`);
  }
  assert.equal(
    trackers.find((t) => t.id === "mangabaka")?.tooltip,
    "MangaBaka - Manga & Light Novel database"
  );
});

test("Novel series follow atsu.moe novel tracker visibility (7 novel trackers + optional external source)", () => {
  const novelTrackers = resolveSeriesTrackers({
    title: "Omniscient Reader's Viewpoint",
    slug: "omniscient-reader-novel",
    seriesType: "novel",
    seriesRecord: {
      cms_metadata: {
        source_name: "ORV-Reader",
        tracker_links: {
          source: "https://orv.pages.dev/stories/",
        },
      },
    },
  });

  assert.deepEqual(
    novelTrackers.map((t) => t.id),
    ["mal", "kuroiru", "mangaupdates", "mangabaka", "animeplanet", "kitsu", "ann", "source"]
  );
  assert.equal(novelTrackers.find((t) => t.id === "source")?.name, "ORV-Reader");
});

test("Stored deep links and external IDs override search fallbacks while rejecting unsafe protocols", () => {
  const trackers = resolveSeriesTrackers({
    title: "Witch Hat Atelier",
    slug: "witch-hat-atelier",
    seriesType: "manga",
    seriesRecord: {
      cms_metadata: {
        anilist_id: 98263,
        mal_id: 100035,
        comick_hid: "0FWeJR2G",
        tracker_links: {
          mangaupdates: "https://www.mangaupdates.com/series/c8mp52y",
          kenmei: "javascript:alert(1)",
        },
      },
    },
  });

  assert.equal(trackers.find((t) => t.id === "anilist")?.href, "https://anilist.co/manga/98263");
  assert.equal(trackers.find((t) => t.id === "mal")?.href, "https://myanimelist.net/manga/100035");
  assert.equal(
    trackers.find((t) => t.id === "kuroiru")?.href,
    "https://kuroiru.co/manga/100035"
  );
  assert.equal(
    trackers.find((t) => t.id === "mangaupdates")?.href,
    "https://www.mangaupdates.com/series/c8mp52y"
  );
  assert.equal(
    trackers.find((t) => t.id === "comick")?.href,
    "https://comick.dev/comic/0FWeJR2G"
  );
  // Unsafe protocol must fall back cleanly to safe HTTPS search URL
  assert.ok(
    trackers.find((t) => t.id === "kenmei")?.href.startsWith("https://www.kenmei.co/"),
    "Expected unsafe javascript: tracker link to be rejected"
  );
});

test("Every external tracker resolves to a self-hosted official logo asset in public/trackers", () => {
  const allProviders: TrackerProviderId[] = [...ATSU_TRACKER_ORDER, "source"];
  for (const id of allProviders) {
    const rel = TRACKER_OFFICIAL_LOGO_PATHS[id];
    assert.ok(
      rel && rel.startsWith("/trackers/"),
      `Expected /trackers/* official asset path for ${id}, got ${rel}`
    );
    const abs = path.join(process.cwd(), "public", rel.replace(/^\//, ""));
    assert.ok(fs.existsSync(abs), `Missing official tracker logo file on disk: ${abs}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 200, `Tracker logo file ${rel} appears empty (${buf.length} bytes)`);
    if (rel.endsWith(".png")) {
      assert.equal(buf[0], 0x89, `${rel} must have valid PNG magic byte 0x89`);
      assert.equal(buf[1], 0x50, `${rel} must have valid PNG magic byte 'P'`);
    } else if (rel.endsWith(".svg")) {
      const txt = buf.toString("utf8");
      assert.ok(txt.includes("<svg"), `${rel} must be a valid SVG document`);
    }
  }
});
