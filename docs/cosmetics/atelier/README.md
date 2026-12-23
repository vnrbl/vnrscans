# Profile Studio · The night bindery

Local review on branch `design/profile-studio-atelier`. Production code, entitlement records, pricing and billing have not been changed on the hosted service. This branch requires a database migration and catalogue seed before its save and sync endpoints can be used.

## Visual review

[Before and after](comparison.png) · [Desktop](desktop.png) · [Phone](mobile.png) · [320 px with long names](narrow.png) · [Light mode](light.png) · [All 18 site themes](themes.png)

The original Studio attachment was unavailable. The baseline is a capture of the original component. Both sides use a labelled local test account, the same fox portrait and simulated inventory. The [reference studies](studies.png) explore the three collections. The central portrait crossing the horizon leaves space below for a readable plaque and separates the title from the tag and pins. The growing profile frame uses individual corners so that different biography lengths do not stretch the art.

| Review | Images |
| --- | --- |
| Collections | [All three VIP profiles](vip.png) · [Common, rare, epic and legendary examples](sets.png) |
| Catalogue | [All Studio pieces, achievements and free titles](catalogue.png) · [Archived portraits and badges](archive.png) |
| Categories | [Avatars](desktop.png) · [Frames](frames.png) · [Nameplates](nameplates.png) · [Styles](styles.png) · [Tags](tags.png) · [Titles](titles.png) · [Badges](badges.png) · [Effects](effects.png) |
| States | [Owned and equipped](desktop.png) · [Pending edits](unsaved.png) · [Locked set](locked.png) · [Mobile inspector](mobile-details.png) · [Expired membership](expired.png) |
| Scale and placement | [32, 48, 80, 128 and 160 px](sizes.png) · [Public profile](public.png) · [Public profile on mobile](public-mobile.png) · [Comments and rankings](comments.png) |

## Source and production art

[Art direction and references](Direction.md) · [Editable drawing source](../../../design/atelier.mjs) · [SVGs](../../../public/cosmetics/svg/) · [Fox portrait](../../../public/cosmetics/fox.svg) · [Landscape](../../../public/cosmetics/horizon.svg)

Figma access was unavailable. All drawings are editable SVGs. Edit the master geometry, material stops and layer order in the generator and run `node design/atelier.mjs` with Node 24 from the project root. Regeneration overwrites generated SVGs, the three inventory lists and the seed. Keep edits to generated geometry in the master. The fox and landscape have separate source files. The database key snapshot is maintained separately.

| Record | Contents |
| --- | --- |
| [Inventory](inventory.csv) | 51 non-default catalogue items, 22 achievement medallions and 10 historical database badges. Includes conditions, motifs, dimensions, motion and both SVG paths. |
| [Database keys](database-keys.csv) | 52 existing catalogue IDs including five defaults, four pending VIP additions, 22 achievement UUIDs and 10 historical badge UUIDs. UUIDs reflect the read-only catalogue snapshot. Use slugs to match achievement records between installations. |
| [Free titles](free-titles.csv) | Six existing preference labels and their paired ornamental ends. |
| [Archive](archive.csv) | 17 older portrait keys and 14 local badge designs. These assets carry no entitlement. |

| Membership | Collection | Distinguishing parts |
| --- | --- | --- |
| Supporter VIP | Jade Insignia | Carved lotus petals, bronze scroll tips and green enamel |
| Empress Patron | Crimson Regent | Silver lancets, garnet inlays and mirrored architectural points |
| Royal Founder | Sovereign of the Archive | Falcon feathers, obsidian plates, gold crest and a single reflected highlight |

Each tier has eight coordinated pieces. The Archive Patron Seal remains shared. Higher-tier access follows the original hierarchy. The example sets can include locked pieces or future milestones. A preview grants nothing.

## Rendering and performance

- [Shared art components](../../../src/components/cosmetics/CosmeticArt.tsx) keep a roughly 80-unit portrait radius clear around the center of a transparent 240 × 240 canvas. Use the compact portrait drawing at 48 px and below. Pins use the compact drawing at 34 px and below.
- For frames, the master file is one 96 × 96 corner. Reflect it at the other corners and place the separate crest, sides and bottom ornament independently. Miniatures omit the side fittings. Decorative layers ignore pointer input.
- Keep letters as selectable text. The 320 × 64 plaque reserves 68 units per terminal and stretches the middle. Long names truncate visually and retain the full text. A dark backing keeps the lettering readable during image loads.
- Full effects use one short reveal. Static SVGs remain visible after it settles. Compact identities suppress cosmetic motion and video autoplay. User-provided animated GIFs can still animate. The interface honors reduced motion for cosmetic reveals.
- The 288 SVG parts total 748,972 bytes before HTTP compression. The largest part is 20,137 bytes. The initial desktop fixture requested 22 distinct cosmetic resources totaling 108,777 bytes on disk, including the sample art. These figures exclude application code and user uploads. They are not page-load timings. Keep SVG compression enabled at the host and invalidate changed stable asset paths at release.
- [Compact identities](../../../src/components/cosmetics/Identity.tsx) batch up to 32 public member IDs per request. Equipment changes invalidate the identity queries. The public route removes hidden pins and restricts results to public profiles.

## Local verification

Use the project's installed dependencies. The review environment used Node 24 with Playwright 1.59.1, esbuild 0.27.3, axe-core 4.14.1 and PGlite 0.3.14 installed outside this checkout. Make them available through NODE_PATH and set CHROME_PATH to a compatible Chromium executable if needed.

```powershell
npm.cmd run test:cosmetics
node node_modules/typescript/bin/tsc --noEmit --pretty false
node scripts/atelier-postgres.cjs
node scripts/atelier-review.cjs
foreach ($mode in 'ARCHIVE_ONLY', 'STATES_ONLY', 'AUDIT_ONLY') {
  Set-Item "Env:$mode" 1
  try { node scripts/atelier-review.cjs } finally { Remove-Item "Env:$mode" }
}
node scripts/atelier-sheets.cjs
```

- TypeScript passed. All 11 repository cosmetic tests passed, including SVG safety, achievements, dates, revocation and tier eligibility.
- [Database test](../../../scripts/atelier-postgres.cjs) ran the real baseline, save migration and twice-applied seed in a fresh in-memory Postgres database with two test accounts and simulated auth roles. Checks covered each tier, invalid slots, badge denial, expiry, grant dates, free title and reader preferences, revocation, rollback, row visibility, direct write denial and admin audit attribution. The test supplies earned slugs at the service boundary.
- [Chromium test](../../../scripts/atelier-review.cjs) rendered real React components with local API responses and session fixtures. No captured viewport overflowed horizontally or had broken image elements. Tested locked preview, try-on, cancel, error and retry, loading, expired, legacy and unavailable states. Seven one-shot animations in the VIP comparison settled within 1.65 seconds. Reduced motion left none running.
- The scoped axe WCAG A/AA scans reported zero violations on dark desktop, light mobile and the locked dialog. Keyboard Enter and Escape opened and closed the inspector and returned focus. This does not certify screen-reader support or every theme.
- The fixture bypasses the full Next.js shell. Hosted sign-in, real PostgREST requests, synchronization across sessions, full route layouts, production performance and assistive technology still need staging review. The screenshots of compact comments and the public profile are component captures. Other integrated surfaces such as the full leaderboard, VIP checkout page and admin route have not had full-page visual review.

## Staging order

1. Use an isolated project and disposable accounts. Back up the current catalogue fields, function definitions and grants, and take a snapshot of profile preferences, achievements, entitlement and equipment records. Compare migration history to the [base schema](../../../supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql). Only install the baseline if absent. Confirm existing achievement rows and rules match the inventory.
2. Apply [the service-only save transaction](../../../supabase/migrations/20261224100001_atelier_equipment.sql) after the baseline. It also revokes direct achievement writes from anonymous and authenticated clients. Confirm PostgREST has refreshed its schema cache.
3. Apply the [catalogue seed](../../../supabase/atelier-catalog.sql) and the [achievement seed](../../../supabase/atelier-achievements.sql). Existing IDs with matching slots receive visual field updates only. The new pieces are frame-vip-jade, namestyle-vip-jade, effect-vip-jade and namestyle-vip-crimson. Verify all 56 catalogue IDs, all 22 achievement rows (slug, rarity, rule version, status and reward IDs), the existing slots, eligibility types, minimum tiers and achievement requirements. Resolve any drift before enabling writes.
4. Run the application against staging. Confirm an owned item survives save and reload, denied items fail, changing a membership refreshes eligibility, hidden badges stay private, revoked access stays revoked and the admin audit actor is correct. Check two independent signed-in sessions, public and private profiles, real uploads, the full route layout and mobile navigation. Verify that unlock timestamps, billing and preferences remain intact.
5. Production requires separate approval. No remote migration, grant, publish, commit or push was performed.

## Rollback

Stop new Studio writes and restore the previous application and static asset bundle together. Purge only affected cached asset URLs. Restore the previous SVG mapping fields and animation flags by ID from the snapshot. Retain all new catalogue records referenced by equipment or entitlements. Keep the additional service-only function until every caller is rolled back, then remove it through a reviewed follow-up migration if unused. Review previous grants before changing permissions and keep direct ownership writes restricted. Compare equipment, reader preferences, grants and original unlock timestamps with the backup, preserving any legitimate changes since the snapshot. Do not drop the baseline schema, clear entitlements or restore billing tables.

