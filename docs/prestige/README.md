# VNRScans · Cabinet of Seals

Collectible cosmetics, prestige quests, rank sets, leaderboards, Dark Sovereign and Christmas collections, and the Christmas theme refresh.

Status: committed on `feat/prestige-collections`, merged to `main`, pushed to GitHub, and deployed to the Cloudflare Worker `vnrscans` (version `33d0a722-a9ab-4536-ab6a-998d0ce11e85`). On 2026-12-24 the hosted Supabase project `rswxfmcpvvllnbzfmmdt` received `supabase/migrations/20261224100003_prestige.sql` and `supabase/prestige-seed.sql` (the earlier atelier migrations and seeds were already present). Live API and signed-in browser checks on vnrscans.com passed. The fallback remains for environments without this schema.

## Deliverables

| Deliverable | Where |
| --- | --- |
| Architecture and data survey | This file, [Survey of `6974bd8`](#survey-of-6974bd8) |
| Editable artwork source and production exports | [`design/prestige.ts`](../../../design/prestige.ts), [`design/garland.mjs`](../../../design/garland.mjs), [`design/landscapes.mjs`](../../../design/landscapes.mjs), [`design/proofs.ts`](../../../design/proofs.ts), [`public/cosmetics/svg/`](../../../public/cosmetics/svg/) |
| Full cosmetic inventory (416 rows) | [`inventory.csv`](inventory.csv) (ID, slot, collection, rarity, SVG, motion, eligibility, rule) |
| Art contact sheets | [`sheets/inventory-*.webp`](sheets/), [`sheets/sizes-*.webp`](sheets/) |
| Set previews, 45 sets | [`after/profiles/`](after/profiles/) |
| Animated previews, 45 sets | [`after/motion/`](after/motion/) |
| Quest engine, versioned rules, legacy handling | [`supabase/migrations/20261224100003_prestige.sql`](../../../supabase/migrations/20261224100003_prestige.sql), [`supabase/prestige-seed.sql`](../../../supabase/prestige-seed.sql) |
| Leaderboards page | [`src/app/leaderboard/`](../../../src/app/leaderboard/) |
| Seasonal gallery (Dark Sovereign, Christmas, paid VIP) | [`src/app/collections/`](../../../src/app/collections/) |
| Sandbox checkout and webhook | [`src/lib/cosmetics/store.ts`](../../../src/lib/cosmetics/store.ts), [`scripts/prestige-checkout.ts`](../../../scripts/prestige-checkout.ts) |
| Admin panel | [`src/components/cosmetics/PrestigeAdmin.tsx`](../../../src/components/cosmetics/PrestigeAdmin.tsx) on `/admin/cosmetics` |
| Before/after screenshots and measurements | [`before/`](before/), [`after/`](after/), [Validation](#validation), [Performance](#performance) |
| Migration, rollback and owner approvals | [Migration plan](#migration-plan), [Rollback](#rollback), [Approvals needed before production](#approvals-needed-before-production) |

Figma editing access was not available. The drawings are editable vector source (generator modules plus exported SVGs), not a claimed Figma file. Import the SVGs into Figma as vectors and keep display names as separate text layers.

## Completed work checklist

- [x] Surveyed the existing 56-item catalog, three VIP tiers, 22 achievements, Profile Studio, identity batching, reader, themes and admin gifting.
- [x] Created 45 complete eight-piece sets (360 new items): 20 lower-rarity, 10 Mythic, 5 Divine, 3 God Emperor, 1 Creator and 6 limited editions. Each set has its own motif, palette and eligible unlock rule.
- [x] Drew original editable SVG artwork for all slots and sizes, regenerated the 288 older SVGs, and exported 900 new prestige SVG files (full, compact, frame corner/crest/side parts).
- [x] Added the animation engine: 23 motion signatures drive a one-shot reveal for frame corners, crest, side fittings, bottom ornament, avatar decoration, nameplate plate, display name lettering, tag, title and pins. Frame crown and bottom ornament (also used for the profile effect art) keep a slow ambient float. Compact rows use static art; reduced motion, hidden tabs and `saveData` stop motion.
- [x] Built the profile preview, category gallery, locked preview and full-set preview with Replay and Effects controls in Profile Studio and the collections gallery.
- [x] Added server-only prestige tables, views, triggers and RPCs with RLS and service-role-only grants; reading checkpoints verify real interaction and time; awards are idempotent; legacy rows and unlock dates are kept.
- [x] Built the leaderboard page and API: Top Readers, Top Completionists, Achievement Leaders; conditional Top Supporters and Top Popular boards; paginated rows; user rank; cached ranks; God Emperor rank labels and eligibility.
- [x] Built the Dark Sovereign gallery (Iron Oath mission, Emerald Dominion and Throne of Doom at proposed USD $10), the Christmas gallery (Winter Wish quest, Holly & Gold and Midnight Noel pending approval), availability countdowns and ownership states.
- [x] Added the refreshed Christmas theme (`christmas-noir` and light `christmas-ivory`), garland overlay, string-light twinkle and snow drift with reduced-motion and hidden-tab pauses.
- [x] Added sandbox-only Stripe checkout, signed webhook verification, price checks, idempotency, refund and dispute handling.
- [x] Added admin management on `/admin/cosmetics` with audited operations, quest progress counts, board status and asset checks.
- [x] Added local Postgres proofs, sandbox checkout test, unit tests, production build check, Chromium QA, accessibility scan, theme checks, screenshots, motion previews, measurements and this documentation.
- [x] Added a safe fallback for a database that does not yet have the prestige migration, so older cosmetics and profile pages continue to work while new prestige features report unavailable.
- [x] Applied `supabase/migrations/20261224100003_prestige.sql` and `supabase/prestige-seed.sql` to hosted Supabase on 2026-12-24 with single-file CLI execution, after a local pre-apply snapshot.
- [x] Fixed a hosted-only safe-update failure: `prestige_manage` refresh now has a `WHERE` clause on its `prestige_boards` update, because Supabase's safe-update guard rejects updates without one.
- [x] Verified the hosted deployment on vnrscans.com with a temporary signed-in account (deleted after): `/api/cosmetics/me` returns 416 catalog items (360 edition items), 35 quests and live stats; events and leaderboard APIs return 200; locked prestige equip returns 403; default equip returns 200; checkpoint returns `open`; sync-progress returns ok; a non-admin gets 403 from `/api/admin/prestige`; a temporary admin role loads the admin API and UI and refresh saves to the audit log. Leaderboard and collections pages load signed-in without unavailable errors. The existing production profile and equipped row were not changed.

## Survey of 6974bd8

The public address returned MommyScans branding. This branch targets the checkout. No hosted database was accessed. The disposable PostgreSQL 17 clone contains two synthetic users. Public roles are user, moderator, uploader and admin. Royal Founder is a VIP plan, never an admin role. The three IDs from `vip_plans` are `supporter`, `empress` and `founder`, in increasing order. The existing Stripe, PayPal, Lemon Squeezy, Khalti and eSewa code is for VIP. Membership can be gifted and stacked. A profile VIP flag alone does not prove settlement.

There were 56 catalog rows including five defaults, six incomplete archive groups, three eight-piece VIP groups and one shared badge. Existing IDs, presets and historical equipment stay in place. The database contained 22 v1/v2 achievement definitions. Raw `reading_history` allows self writes and duplicate editions. Old progression caps query results, accepts null progress and counts unreviewed likes. No reliable import of those rows into prestige was made. Existing unlock dates are preserved. The original leaderboard route displayed a coming-soon timer. Profile Studio already had filters, a dialog, a live preview and draft saves. Compact names and portraits fetch batched identities. The server checks bearer tokens, public visibility and grants. Admin gifting uses a role-checked RPC. Assets are same-origin static SVG in Next.js on OpenNext, separate from R2 chapter images. Reader and media controls are retained.

## Art studies and components

Discord's [decorations](https://support.discord.com/hc/en-us/articles/13410113109911), [effects](https://support.discord.com/hc/en-us/articles/17828465914263), [plaques](https://discord.com/blog/nameplates-land-in-the-shop), [name styles](https://support.discord.com/hc/en-us/articles/33833879643927), [frames](https://discord.com/blog/introducing-profile-frames-decorative-borders-to-make-your-discord-profile-museum-worthy) and [badges](https://support.discord.com/hc/en-us/articles/44393096706583) separate the text, portrait aperture, profile perimeter and optional display slots. A broad outer silhouette survives scaling better than fine internal detail. Fantasy Flight's Arkham Horror card game inspired keeping ornamental margins independent of the reading field. No reference art is distributed.

Use an illuminated manuscript composition. Ink `#111821`, vellum `#fff7e5`, pine `#103931`, cranberry `#a32040`, silver `#c3d9e1` and brass `#d5af72`. Georgia for collection titles, inherited UI face for criteria and control labels. Align body text left. Reserve a clear central disc of radius 33 in a 100-unit portrait. Mirror independent frame fittings and scale only the middle of plaques between two 68-unit caps. Keep repeated rows static. Use a distinctive cut paper or enamel stamp as the identifying mark of each edition. Replace a uniform wall of badges with a large wearable selection, then quieter choices alongside.

    [portrait and full set]  [collection name / availability]
    [compact proof        ]  [verified criteria / action   ]
                             [edition selector             ]

On phones stack the preview above the inspector. Use the same assets for the two.

### Asset production

- 45 sets × 8 slots = **360 new prestige catalog items**: avatar decoration, profile frame, nameplate, display name style, tag, title, achievement badge and profile effect.
- 900 new SVG files (full art, compact variants, and separate frame corner/crest/side parts), 3,181,062 bytes on disk before HTTP compression.
- 23 distinct motion signatures drive the ambient state and the reveal state. Each set has its own motif, material palette and composition; the three God Emperor sets and the six seasonal sets are separate drawings, not recolors.
- All 288 existing studio and achievement SVGs in `public/cosmetics/svg/` were regenerated by the updated generator. Stable IDs and the older database snapshot are kept.
- Compact contexts (comments, ranking rows, badges at small sizes) use the compact static drawing and suppress motion. Full effects use one short reveal, then a resting frame. Reduced motion leaves no running reveal. Offscreen and hidden tabs pause the seasonal overlay.

## Catalog and rarity structure

| Rarity | Sets | Items | Unlock source |
| --- | ---: | ---: | --- |
| Uncommon | 4 | 32 | Reading 500 / 750 / 1,000 chapters; 90 membership days + 20 active days |
| Rare | 4 | 32 | Reading 1,500 / 2,000 / 2,500 chapters; 3 completed series + 8 genres |
| Epic | 6 | 48 | Reading 3,000 / 4,000 / 5,000 chapters; tenure + active days; genre/series breadth; 15 completed series |
| Legendary | 6 | 48 | Reading 6,000 / 7,500 / 9,500 chapters; tenure + active days; series/genre breadth; 10 reviewed contributions |
| Mythic | 10 | 80 | 4 reading milestones (10,000 / 25,000 / 50,000 / 100,000); tenure; series + genres; contributions; multi-condition; Supporter VIP; Empress VIP |
| Divine | 5 | 40 | Multi-year tenure (1,460 days + 800 active days); 150 series + 28 genres; 100,000 chapters + 100 series; Empress VIP; Royal Founder VIP |
| God Emperor | 3 | 24 | Rank #1 / #2 / #3 in Top Supporter or Top Popular |
| Creator | 1 | 8 | `admin` role only |
| Limited | 6 | 48 | 3 Dark Sovereign (mission or purchase) and 3 Christmas (missions; 2 inactive pending approval) |

Total catalog after seed: 416 active rows (56 existing + 360 new). The full ID list with rules is in [`inventory.csv`](inventory.csv).

Named sets:

- Lower: Reed Courier, Ember Post, Kite Keeper, Cedar Gate, Heron Crossing, Bluebell Court, Copper Compass, Pearl Diver, Sunken Key, Violet Moth, Lantern Fleet, Owl Watch, Briar Atlas, Ivory Stag, Storm Harp, Ruby Vessel, Sable Wings, Timekeeper, Saffron Court, Silver Quill.
- Mythic: Inkbound Eclipse, Crimson Sovereign, Astral Codex, Abyssal Monarch, Moonlit Lotus, Jade Serpent, Frostbound Relic, Gilded Chronicle, Eternal Phoenix (paid VIP), Obsidian Revenant (paid VIP).
- Divine: Divine Aurora, Heavenly Dragon, Eternal Dominion, Celestial Throne (paid VIP), Primordial Void (paid VIP).
- God Emperor: Supreme God Emperor (#1), Eternal God Emperor (#2), Ascendant God Emperor (#3).
- Creator: VNRScans Creator.
- Limited: Iron Oath, Emerald Dominion, Throne of Doom, Winter Wish, Holly & Gold, Midnight Noel.

VIP sets follow the existing `supporter` < `empress` < `founder` hierarchy and are active-membership only (`permanent_on_vip_end = false`). Earned and purchased sets stay owned. Rank sets are usable only while ranked.

## Prestige quest engine

`supabase/migrations/20261224100003_prestige.sql` adds server-only tables, views and RPCs. Browser roles have no table access and no execute grant on any `prestige_*` function; only `service_role` can call them. RLS is enabled on every new table.

**Verified metrics** (`prestige_stats(uid)`), all computed from trusted rows:

- `uniqueChapters`: distinct published chapters with a verified read record.
- `completedSeries`: series with status `completed` where every published chapter is read.
- `distinctGenres`: genres across series the user has read.
- `accountAgeDays`: from the recorded account join date.
- `distinctActiveDays`: distinct UTC days with verified reads.
- `contributions`: approved series requests, reviewed by another user, de-duplicated by title.
- Event counters: verified reads inside an enabled event window (`eventChapters`, `eventDays`).

**Reading proof** (`prestige_checkpoint`): called from the reader on real user interaction (`wheel`, `touchmove`, `pointerup`, `keydown`), with no heartbeat. It needs three stages (`open` → `middle` → `finish`), validates the page key against published chapter pages (≥40% and ≥90% positions), enforces time between stages (6 s, total at least 15 s or 1.5 s per page capped at 120 s), caps recorded reads at 100 per hour, requires the chapter to be published, and counts each user/chapter once. Duplicate or retried calls return the current state, not a new read. No client counter is accepted.

**Awards** (`prestige_award`): idempotent under an advisory lock per user; inserts achievement rows with `on conflict do nothing` and grants only the reward IDs listed in `reward_cosmetic_ids` for active quests. Legacy achievements, inactive quests and unverified accounts cannot earn.

**Existing achievements**: all 22 v1/v2 rows are kept with their unlock dates. `legacy-bookworm`, `legacy-marathon-reader` and `legacy-week-warrior` stay marked Legacy v1. The migration marks the v2 community counters (`moment-archivist`, `thoughtful-critic`) Legacy when present. Unresolved legacy progress is not imported into prestige (displayed legacy counters stay at 0). Old rows remain valid for old equipment.

**Rule changes** (`prestige_manage` op `rules`): writes the previous rule set to `prestige_versions`, increments `rule_version`, and only allows increases (non-mythic/divine reading thresholds stay below 10,000; maximum 100,000; event binding is immutable). Existing awards are never revoked when rules change.

**35 quest definitions** are seeded in `supabase/prestige-seed.sql`. `quest-holly-gold` and `quest-midnight-noel` are seeded inactive (`is_active = false`) until their unlock method is approved. Remaining non-quest sets use VIP (4), rank (3), creator (1) or purchase (2).

## Leaderboards

Route `/leaderboard`, API `GET /api/cosmetics/leaderboard` (rate-limited, 25 rows per page, paginated, `no-store`).

| Board | Enabled by default | Score | Source |
| --- | --- | --- | --- |
| Top Readers (`readers`) | Yes | Unique verified chapters | `prestige_reads` joined to published chapters |
| Top Completionists (`completionists`) | Yes | Fully read published series | Same, checked against chapter totals and status |
| Achievement Leaders (`achievements`) | Yes | Distinct earned achievements | `user_achievements` |
| Top Supporters (`supporter`) | **No — needs approval** | Settled active paid membership days | `prestige_settlements` + active `vip_subscriptions` + matching profile VIP flag |
| Top Popular (`popular`) | **No — needs approval** | Distinct approved qualified engagements | Moderated `moment_likes`, one per account |

- Privacy: public, unbanned, confirmed, non-excluded profiles only. `show_statistics` hides Readers/Completionists/Supporters/Popular; `show_achievements` hides Achievement Leaders. Payment amounts are never returned.
- Caching: `readers`, `completionists` and `achievements` use a 5-minute snapshot in `prestige_scores` with an advisory lock. `supporter` and `popular` use `prestige_scores` with `valid_until`, invalidated by triggers on subscriptions, receipts, moderation, likes, moment visibility, profile flags and account flags, plus a timed boundary for expiry and membership-day changes. Ranks are computed deterministically: score desc, join date asc, user ID asc.
- Top 3 in each enabled conditional board produce distinct labels (for example `Top Popular #1 · Top Supporter #2`) through `prestige_access`. Each label is rendered with the actual category and rank.
- God Emperor eligibility is checked on each access request (`prestige_access`) and on equipment save; it drops immediately when rank, membership, settlement or moderation changes. Equipment falls back cleanly through `save_atelier_equipment` / the existing eligibility sanitizer. Rank items are active-only, not permanent.
- The leaderboard page shows the podium, paginated rows, equipped identities, score, the signed-in user's own rank (`mine`), last-updated timestamp and honest empty/loading states. The local podium fixture is test data and is not shipped as a migration.
- No monthly, seasonal or event ranking filter is shown because no trustworthy timestamped popularity history exists yet.

**Proposed Top Supporter policy (needs owner approval):** score is qualifying paid settled membership days. Counted records need an active subscription row, a settlement receipt written by a verified payment path, positive amount, matching active VIP tier on the profile, and not reversed. Refunds, chargebacks, failed or pending payments, and unsettled gift rows (no receipt) do not count. One membership row counts at most once per day; the score is `1 + full days since the earliest counted settlement`. Ties: earlier account join date, then user ID. No "top spender" totals or payment amounts are shown. Enable the board only after this policy (and any desired monthly/seasonal window with real timestamps) is approved.

**Proposed Top Popular policy (needs owner approval):** score is the number of distinct approved public moment likes from qualified accounts. A qualifying liker must be confirmed, not banned or excluded, at least 90 days old at review, with at least 15 distinct active reading days before review. Self-likes are excluded. The moderator reviewing the engagement must not be the moment author or the liker. Likes are one per account per moment, require explicit moderator approval through `prestige_review`, and are removed when the like, moment visibility or account eligibility changes. Ties: join date, then user ID. Raw comment counts and page views are not used. Enable the board only after approval.

## Seasonal collections and Christmas theme

**Dark Sovereign (Doomsday-inspired, original artwork):** three complete eight-piece editions, no Marvel or Doctor Doom branding, logos, character likeness or claimed affiliation.

| Edition | Unlock | State in seed |
| --- | --- | --- |
| Iron Oath | Mission `sovereign`: 75 new event chapters + 10 event days during an enabled event window | Mission rule active; event disabled (`enabled = false`, no dates) |
| Emerald Dominion | Proposed USD $10.00 complete set | Product disabled, price fixed at 1000 USD cents, no test price |
| Throne of Doom | Proposed USD $10.00 complete set | Product disabled, price fixed at 1000 USD cents, no test price |

The `/collections` gallery shows featured artwork, full-set preview using the canonical renderer, Replay and Effects controls, exact unlock or price text, countdown only from configured `starts`/`ends` timestamps, and owned/locked/purchased/equipped/expired states. Availability comes from `prestige_events`, `prestige_products` and catalog `is_active`.

**Christmas collection:**

| Edition | Unlock | State in seed |
| --- | --- | --- |
| Winter Wish | Seasonal quest `winter`: 25 new event chapters + 5 event days | Quest active; event disabled, no dates |
| Holly & Gold | Proposed festive quest: 40 event chapters + 8 event days | Quest seeded inactive pending approval |
| Midnight Noel | No price invented; proposed premium holiday unlock | Quest seeded inactive pending approval |

Mission rewards are permanent once earned (even after the event ends). Purchased rewards are permanent unless refunded or disputed. The two inactive sets remain previewable and are shown as preview-only/unavailable.

**Christmas theme refresh:** `src/config/themes.ts` keeps `christmas-noir` (deep evergreen/noir, cranberry, ivory, antique brass) and adds a warm light variant `christmas-ivory`. The overlay (`ChristmasThemeOverlay` + `holiday.css` + `garland.svg`) is a noninteractive garland along the top with small warm string-light twinkles and occasional snow drift behind content. It is hidden on reader routes, pauses on hidden tabs and `saveData`, respects `prefers-reduced-motion` and the reader's reduced-motion setting, and keeps manga images unchanged. All components inherit the theme through existing CSS variables. All 19 site themes were verified on the collections page.

## Payments and entitlements (sandbox only)

- The only store checkout is Stripe **test** mode behind `sandboxEnabled()`: requires `PRESTIGE_SANDBOX=1`, a `sk_test_` Stripe key, a `whsec_` test webhook secret, and a loopback `NEXT_PUBLIC_SITE_URL`. Otherwise `/api/cosmetics/checkout` and `/api/cosmetics/webhook` return 404.
- The browser sends only the edition ID. `prestige_reserve` reads the server-side product row, checks the enabled event window and a complete 8-piece package, and allows one pending/paid order per user and edition. `checkout()` creates the session with that server price, rejects live sessions, and marks the order failed if session creation fails.
- `processStoreEvent()` verifies the Stripe signature, requires `livemode: false`, re-fetches the session with line items and charge, then checks session ID, order metadata, buyer, mode, paid status, captured charge, single quantity, unit price (1000), currency (`usd`), and amounts. Only then does it call `prestige_settle`.
- `prestige_settle` is transactional and idempotent by webhook event ID and payment reference. It grants all eight entitlements only on a valid paid settlement; a refund or dispute revokes them; a delayed success after a refund stays reversed; failed/expired events release the order. Admin gifting (`admin_manage_cosmetic_entitlement`) now rejects prestige editions with "Prestige requires source verification".
- Existing VIP membership entitlement is untouched. The VIP Stripe webhook records settled subscription receipts through the service-only `prestige_receipt` RPC, and also forwards sandbox refunds. The existing profile VIP flag alone is not proof of settlement.
- Production payment activation needs an owner-approved provider account and a review of Nepal merchant/payout eligibility. No real charge, live key, business contact or paid service was used.

## Admin management

`/admin/cosmetics` renders `PrestigeAdmin` above the existing gifting studio. Admin gifting lists only non-prestige archive items. `GET/POST /api/admin/prestige` requires a verified bearer token with the `admin` role and calls `prestige_manage` as `service_role`.

Supported operations, each with a reason of at least 6 characters and a row in `cosmetic_audit_log` (`prestige.<op>`, actor, target, before snapshot, input):

- `event`: set start/end timestamps (ISO with timezone) and enabled flag for `sovereign` or `winter`.
- `product`: enable/disable a store product and set its Stripe test price ID.
- `edition`: activate/deactivate all eight pieces of an edition.
- `review`: approve or remove an engagement like or contribution review (reviewer cannot be the author or liker).
- `rules`: version a quest threshold (increase only, bounds enforced).
- `refresh`: rebuild board snapshots and rank sets.
- `reconcile`: re-run awards and rank checks for one eligible account.

The panel also shows quest progress counts, top-3 board rows, asset path diagnostics, event/product states and recent prestige audit rows. Creator cosmetics follow the `admin` role and never change or imply staff privileges. The `founder` VIP plan is not an admin role.

## Validation

All checks below ran on 24 December 2026 on a disposable local stack: Postgres 17 on `127.0.0.1:55432`, GoTrue on `55433`, PostgREST on `55434`, a small Node gateway on `55431`, and Next.js on `127.0.0.1:3188` with synthetic accounts and local keys. No hosted project was contacted.

| Check | Result |
| --- | --- |
| Fresh database proof: apply `20261224100003_prestige.sql` on a clone of the three earlier migrations, apply `prestige-seed.sql` twice, then run `tests/cosmetics/prestige.sql` and `tests/cosmetics/prestige-podium.sql` | PASS for all four steps |
| `tests/cosmetics/prestige.sql`: grants to browser roles denied; disabled boards hidden; creator rejected without admin role; admin cannot equip rank items or self-grant prestige; price mismatch rejected; duplicate settle idempotent (8 entitlements); refund revokes; VIP receipt, expiry and chargeback strip active-only sets; checkpoint stages and page validation; duplicate finish returns `recorded`; popular board needs moderated qualified likes and hides excluded accounts; 499/500/9,999/10,000/99,999/100,000 chapter boundaries on 100,000 synthetic chapters award exactly at 500, 10,000 and 100,000; awards idempotent; mission item remains after event end; historical unlock date unchanged; board refresh | PASS |
| `tests/cosmetics/prestige-podium.sql`: 3 synthetic members, ties, top-3 labels for both conditional boards (`Top Popular #n · Top Supporter #n`), God Emperor equipment saved | PASS |
| `npx tsx scripts/prestige-checkout.ts`: sandbox checkout, invalid signature, amount mismatch, duplicate webhook, refund, delayed success | PASS — `PASS local checkout, signature, amount, duplicate, refund, delayed success` |
| `npm run test:cosmetics` | 12 passed, 0 failed |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` with local test env | exit 0, 71 static pages generated |
| Playwright surface QA on the production build (`next` production server from `.next`, Chromium) | PASS — podium labels correct, leaderboard/collections/preview/detail/mobile screenshots captured, no horizontal overflow on checked views, checkpoint endpoint 200 |
| Axe WCAG A/AA scan on `/leaderboard`, `/collections#throne-of-doom`, `/profile?edition=winter-wish` | 0 violations on each |
| Theme verification on `/collections` | 19 themes verified, including `christmas-noir` and `christmas-ivory` |
| `eslint` on changed/new files in this feature (excluding a concurrent unrelated task in `TitleDetailPageContent.tsx` and its new files) | 0 errors, 175 `no-explicit-any` warnings |

Review evidence:

| Area | Files |
| --- | --- |
| Before | [`before/studio-1366.png`](before/studio-1366.png), [`before/studio-390.png`](before/studio-390.png), [`before/reader.json`](before/reader.json), [`before/results.json`](before/results.json) |
| Leaderboards | [`after/leaderboard-1366.png`](after/leaderboard-1366.png), [`after/leaderboard-390.png`](after/leaderboard-390.png), [`after/Top-Supporters.png`](after/Top-Supporters.png), [`after/Top-Popular.png`](after/Top-Popular.png), [`after/top-mobile.png`](after/top-mobile.png), [`after/leader-achievements.png`](after/leader-achievements.png) |
| Seasonal gallery | [`after/collections#throne-of-doom-1366.png`](after/collections#throne-of-doom-1366.png), [`after/collections#throne-of-doom-390.png`](after/collections#throne-of-doom-390.png), [`after/sovereign.png`](after/sovereign.png), [`after/sovereign-mobile.png`](after/sovereign-mobile.png), [`after/detail.png`](after/detail.png), [`after/detail-mobile.png`](after/detail-mobile.png), [`after/quest.png`](after/quest.png) |
| Profile, Studio and public profile | [`after/profile.png`](after/profile.png), [`after/studio-1366.png`](after/studio-1366.png), [`after/studio-390.png`](after/studio-390.png), [`after/user-1366.png`](after/user-1366.png), [`after/user-390.png`](after/user-390.png) |
| All 45 sets | [`after/profiles/`](after/profiles/) (static full profile) and [`after/motion/`](after/motion/) (animated WebP) |
| All 19 themes | [`after/themes/`](after/themes/) |
| Contact sheets and size matrix | [`sheets/`](sheets/) |
| Measurements | [`after/results.json`](after/results.json), [`after/reader.json`](after/reader.json) |

Not verified: hosted Supabase, real sign-in/session storage, realtime WebSockets, a production payment provider, live email, screen readers, every browser and device, and all 45 animated previews frame by frame. The local stack emulates Supabase auth and REST only. The checkout test replaces Stripe HTTP calls with synthetic responses.

## Performance

Single recorded run of the local Playwright harness on the local production build, before and after this change, desktop 1366 px and mobile 390 px. Synthetic accounts and fixtures. These are local measurements, not a guarantee for production.

Profile Studio (`results.json`):

| Metric | 1366 before | 1366 after | 390 before | 390 after |
| --- | ---: | ---: | ---: | ---: |
| Open (ms) | 2,075 | 755 | 739 | 795 |
| Gallery ready (ms) | 1,369 | 1,116 | 994 | 907 |
| Median frame (ms) | 16.7 | 16.7 | 16.7 | 16.7 |
| p95 frame (ms) | 16.8 | 16.8 | 16.8 | 16.8 |
| Long-task time (ms) | 690 | 334 | 636 | 353 |
| Requests | 29 | 21 | 28 | 20 |
| Heap delta (bytes) | −10,165,208 | +828,432 | +998,824 | +1,093,684 |

Reader page (`reader.json`, 28 images):

| Metric | 1366 before | 1366 after | 390 before | 390 after |
| --- | ---: | ---: | ---: | ---: |
| LCP (ms) | 212 | 428 | 240 | 112 |
| CLS | 0.00004 | 0.00004 | 0.00099 | 0.01884 |
| Long tasks (ms) | 74 | 153 | 0 | 0 |
| Median / p95 frame (ms) | 16.7 / 16.8 | 16.7 / 16.8 | 16.7 / 16.8 | 16.7 / 16.8 |
| Long-task time (ms) | 570 | 531 | 599 | 509 |

Bundle (Next.js build output): shared First Load JS stayed 103 kB. New routes: `/collections` 3.23 kB (227 kB first load), `/leaderboard` 2.93 kB (218 kB), `/profile` 177 B (280 kB), `/vip` 13.1 kB (237 kB). New SVG assets total 3.18 MB on disk (excluding existing regenerated assets); keep SVG compression and cache invalidation enabled at the host.

## Migration plan

Applied to hosted Supabase `rswxfmcpvvllnbzfmmdt` on 2026-12-24: the earlier atelier migrations and seeds were already present, and steps 4 and 7 were applied then. Use an isolated project or disposable database first for any new environment. Apply in this order:

1. `supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql`
2. `supabase/migrations/20261224100001_atelier_equipment.sql`
3. `supabase/migrations/20261224100002_admin_full_cosmetics_access.sql`
4. `supabase/migrations/20261224100003_prestige.sql`
5. `supabase/atelier-catalog.sql`
6. `supabase/atelier-achievements.sql`
7. `supabase/prestige-seed.sql`

The prestige migration is additive: it widens the rarity and eligibility checks, adds `prestige_*` tables/views/functions/triggers with RLS and service-role-only grants, extends `save_atelier_equipment` and `admin_manage_cosmetic_entitlement`, and replaces `notify pgrst, 'reload schema'`. `prestige-seed.sql` upserts the 360 catalog items and inserts 35 quest definitions with `on conflict do nothing`; it is safe to run twice (verified). Seeds do not enable events, products, supporter or popular boards.

In an environment without this schema, the server falls back to zero verified stats and empty prestige access. Older cosmetics, VIP items, profile pages and identity batches keep working. The leaderboard and collections pages show an honest unavailable state, reader checkpoints are ignored, and no new prestige reward can be granted. In the hosted project the migration and seed are applied, so the same build runs the full system.

Before applying, snapshot catalog rows, `user_achievements`, `cosmetic_entitlements`, `user_equipped_cosmetics`, `profiles.reader_settings`, VIP subscriptions and old equipment. Confirm all 22 existing achievements keep their IDs and unlock dates. On the hosted project use single-file execution with approval, not `supabase db push` (older migrations were applied out of band).

Staging smoke checks after apply: sign in with two accounts, confirm catalog count 416 and no duplicate entitlements; verify Avatar Studio save/reload; verify a locked preview writes nothing; verify VIP expiry strips active-only VIP sets; verify a non-admin gets 403 from `/api/admin/prestige`; verify supporter/popular boards return empty when disabled; confirm every `/cosmetics/svg/p-*.svg` URL returns 200.

Hosted result on 2026-12-24: catalog 416 rows (360 edition items), 57 achievements (35 quests, 33 active), 5 boards (3 enabled; `supporter` and `popular` stay disabled by design), seed rows 5 boards, 2 events and 2 products. Public roles have no privileges on prestige tables or functions; service role has access. Live signed-in checks matched the list above. The Top Readers board shows its empty state because no verified reads exist yet. Checkout returns 404 because production sandbox checkout is off. Quest unlock after real verified reading was not run on production; the checkpoint `open` response, sync-progress, quest list and progress display were verified, and the unlock proof stays in the local Postgres tests. The temporary account and its rows were deleted, and the pre-apply state (1 profile, 1 equipped row) is unchanged.

## Rollback

1. **Stop new features without deleting data:** keep migrations applied and turn off `prestige_boards` (`supporter`, `popular`), `prestige_events`, `prestige_products` and, if needed, deactivate prestige catalog rows via `prestige_manage` `edition` operations. The rest of the site continues on existing Profile Studio and VIP code paths.
2. **Application rollback:** deploy the previous build and static bundle, and purge changed `/cosmetics/svg/*` URLs from the cache. Restore previous SVG mapping fields and animation flags by ID from the snapshot. Keep new catalog rows referenced by equipment or entitlements.
3. **Database rollback (only if approved):** back up `cosmetic_entitlements`, `cosmetic_audit_log`, `prestige_*` tables and `user_achievements`. Restore the previous definitions of `save_atelier_equipment` and `admin_manage_cosmetic_entitlement`, then drop triggers, functions, views and `prestige_*` tables in reverse dependency order in a reviewed follow-up migration. Narrow the rarity/eligibility checks only after new rows are removed. Do not drop the baseline atelier schema, do not clear earned rows, and keep all original achievement unlock dates.
4. **Payments rollback:** disable the event/product rows; no live payment records exist in this change. Refund handling stays in place for any sandbox orders.

## Approvals needed before production

These items are intentionally disabled or unconfigured until the owner confirms them:

1. **Migration and seed application** — applied to the hosted Supabase project on 2026-12-24. Any new environment still needs the ordered list above.
2. **Top Supporter policy and board enablement** — approve the settled paid membership-day policy, or specify a ranking period/qualification. Board is disabled by default.
3. **Top Popular policy and board enablement** — approve moderated qualified likes from distinct established accounts, or specify another validated engagement rule. Board is disabled by default.
4. **Dark Sovereign (Doomsday) launch** — confirm the USD $10.00 price for Emerald Dominion and Throne of Doom, confirm the Iron Oath mission thresholds (75 event chapters + 10 event days), and set timezone-aware event start/end dates. All three editions are disabled by default.
5. **Christmas collection activation** — set the `winter` event dates; confirm Winter Wish thresholds (25/5) and approve an unlock method for Holly & Gold (proposed 40/8 festive quest) and Midnight Noel (unpriced premium set; no price invented). Both remain inactive previews.
6. **Production payments** — approve a payment provider account and check Nepal merchant/payout eligibility. The current checkout is Stripe test sandbox only and needs `PRESTIGE_SANDBOX=1`, test keys, a loopback site URL, webhook endpoint and product `test_price`; live keys are not accepted by the store flow.
7. **Rank permanence wording** — confirm that God Emperor sets are usable only while ranked and that purchased and mission sets stay owned permanently after the event.

The app is deployed to Cloudflare, and the additive hosted prestige migration and seed were applied on 2026-12-24 with a pre-apply snapshot. No payment change, price change, permission change or paid service was made.
