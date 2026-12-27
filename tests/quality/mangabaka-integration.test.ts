import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildMangaBakaAuthHeaders,
  extractTrackerLinksFromMangaBaka,
  pickMangaBakaPrimaryTitle,
  resolveMangaBakaCoverUrl,
} from "../../src/lib/mangabaka";
import {
  decryptMangaBakaSecret,
  encryptMangaBakaSecret,
} from "../../src/lib/mangabaka-vault";
import { resolveSeriesTrackers } from "../../src/components/series/ExternalTrackerLogos";

test("MangaBaka cover template resolver substitutes width and format safely over HTTPS", () => {
  const url = resolveMangaBakaCoverUrl(
    {
      url_template:
        "https://cdn.mangabaka.org/plain/w{width}/aHR0cHM6Ly9pbWFnZXMubWFuZ2FiYWthLmRldi9zYW1wbGU.{format}",
    },
    480,
    "avif"
  );
  assert.equal(
    url,
    "https://cdn.mangabaka.org/plain/w480/aHR0cHM6Ly9pbWFnZXMubWFuZ2FiYWthLmRldi9zYW1wbGU.avif"
  );
  assert.equal(resolveMangaBakaCoverUrl({ url_template: "http://insecure.example/{width}.{format}" }), null);
});

test("extractTrackerLinksFromMangaBaka resolves 8 direct external tracker deep-links in one pass", () => {
  const res = extractTrackerLinksFromMangaBaka({
    id: 3397,
    canonical_url: "https://mangabaka.org/manhwa/3397/Solo-Leveling",
    type: "manhwa",
    titles: [
      { language: "ko", title: "나 혼자만 레벨업" },
      { language: "en", traits: ["official"], title: "Solo Leveling" },
    ],
    source: {
      anilist: { id: 105398 },
      my_anime_list: { id: 121496 },
      manga_updates: { id: "6z1uqw7" },
      anime_planet: { id: "solo-leveling" },
      kitsu: { id: 54114 },
      anime_news_network: { id: 25998 },
    },
  });

  assert.equal(res.mangabakaId, 3397);
  assert.equal(res.anilistId, 105398);
  assert.equal(res.malId, 121496);
  assert.equal(res.trackerLinks.mangabaka, "https://mangabaka.org/manhwa/3397/Solo-Leveling");
  assert.equal(res.trackerLinks.anilist, "https://anilist.co/manga/105398");
  assert.equal(res.trackerLinks.mal, "https://myanimelist.net/manga/121496");
  assert.equal(res.trackerLinks.kuroiru, "https://kuroiru.co/manga/121496");
  assert.equal(res.trackerLinks.mangaupdates, "https://www.mangaupdates.com/series/6z1uqw7");
  assert.equal(res.trackerLinks.animeplanet, "https://www.anime-planet.com/manga/solo-leveling");
  assert.equal(res.trackerLinks.kitsu, "https://kitsu.io/manga/54114");
  assert.equal(
    res.trackerLinks.ann,
    "https://www.animenewsnetwork.com/encyclopedia/manga.php?id=25998"
  );

  assert.equal(
    pickMangaBakaPrimaryTitle({
      id: 3397,
      titles: [
        { language: "ko", title: "나 혼자만 레벨업" },
        { language: "en", traits: ["official"], title: "Solo Leveling" },
      ],
    }),
    "Solo Leveling"
  );
});

test("buildMangaBakaAuthHeaders separates PAT x-api-key from OAuth Bearer per MangaBaka spec", () => {
  assert.deepEqual(
    buildMangaBakaAuthHeaders({ kind: "pat", token: "mb-test123456789" }),
    { "x-api-key": "mb-test123456789" }
  );
  assert.deepEqual(
    buildMangaBakaAuthHeaders({ kind: "oauth", accessToken: "eyJ_oauth_tok" }),
    { Authorization: "Bearer eyJ_oauth_tok" }
  );
});

test("AES-256-GCM MangaBaka credential vault binds ciphertext to user ID via AAD", () => {
  const userA = "11111111-1111-4111-8111-111111111111";
  const userB = "22222222-2222-4222-8222-222222222222";
  const cipher = encryptMangaBakaSecret(userA, {
    kind: "pat",
    token: "mb-secret-pat-token-xyz",
    username: "mommy_reader",
    linkedAt: "2026-12-27T00:00:00.000Z",
  });

  assert.ok(cipher.startsWith("v1."), "Expected versioned AES-256-GCM envelope");
  assert.ok(!cipher.includes("mb-secret-pat-token-xyz"), "Plaintext token must never appear in ciphertext");

  const roundTrip = decryptMangaBakaSecret(userA, cipher);
  assert.equal(roundTrip?.kind, "pat");
  assert.equal(roundTrip?.kind === "pat" ? roundTrip.token : "", "mb-secret-pat-token-xyz");

  // Cross-user AAD check: user B must never be able to decrypt user A's vault token
  assert.equal(decryptMangaBakaSecret(userB, cipher), null);
});

test("ExternalTrackerLogos resolves stored mangabaka_id to direct MangaBaka series URL", () => {
  const trackers = resolveSeriesTrackers({
    title: "Solo Leveling",
    slug: "solo-leveling",
    seriesType: "manhwa",
    seriesRecord: {
      cms_metadata: {
        mangabaka_id: 3397,
      },
    },
  });
  const mb = trackers.find((t) => t.id === "mangabaka");
  assert.equal(mb?.href, "https://mangabaka.org/manga/3397");
});

test("About page includes required MangaBaka catalog attribution", () => {
  const aboutSrc = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "about", "page.tsx"),
    "utf8"
  );
  assert.ok(
    aboutSrc.includes("https://mangabaka.org") && aboutSrc.includes("MangaBaka"),
    "src/app/about/page.tsx must include visible attribution link to MangaBaka"
  );
});
