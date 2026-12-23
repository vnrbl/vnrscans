# VNRScans Collectible Cosmetics — Design & Baseline Audit

> **Branch:** `feat/collectibles-cosmetics-achievements-2026-12`
> **Figma Collectible Design File:** https://www.figma.com/design/gsxEOyHeC5z03DQXQXkm8R
> **Earlier Editorial Redesign Figma File:** https://www.figma.com/design/95S8q5eCrL9QwHdvGdWWhV
> **Snapshot Date:** 2026-12-23

---

## 1. Real Database & Codebase Baseline (Read-Only Verified)

All design decisions, tier names, eligibility rules, and achievement thresholds were derived directly from the live Supabase project **`mommyscans` (`rswxfmcpvvllnbzfmmdt`)** without altering billing rules, pricing, or production data.

### Live Catalog & User Counts
| Metric | Verified Count |
| --- | ---: |
| `series` total | `20` |
| `series` with `status = 'completed'` | `4` |
| `chapters` with `status = 'published'` | `400` |
| `genres` total | `29` |
| `profiles` total | `1` |
| `reading_history` rows | `0` |
| Active VIP subscriptions | `1` |
| `comments` total | `0` |
| `moments` total | `0` |
| `profile_badges` (existing cultivation rows) | `10` |
| `user_badges` | `0` |
| `achievements` (existing v1 rows) | `4` |
| `user_achievements` | `0` |

### Existing VIP Plans (Preserved Unchanged)
No subscription names, prices, durations, or payment gateways were modified.

| DB `vip_plans.id` | Real DB Plan Name | Monthly / Yearly | Mapped Exclusive Cosmetic Collection |
| --- | --- | --- | --- |
| `supporter` | **Supporter VIP** | `$1/mo`, `$9/yr` | **Jade Insignia** |
| `empress` | **Empress Patron** | `$2.50/mo`, `$22/yr` | **Crimson Regent** |
| `founder` | **Royal Founder** | `$4/mo`, `$36/yr` | **Sovereign of the Archive** |

All three active VIP tiers also unlock the shared **`badge-vip-patron-seal`** (*Archive Patron Seal*).

### Legacy Mock Data Removed
- In [DiscordAtsuProfile.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/profile/DiscordAtsuProfile.tsx), removed hardcoded demo lists, fabricated genre affinity, and fake weekly activity mocks, and mounted the DB-backed [ProfileStudio.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/profile/ProfileStudio.tsx).
- Measured rarity percentages are explicitly suppressed until `totalUsers >= 25` (`MIN_USERS_FOR_MEASURED_RARITY`).

---

## 2. Pure Figma Design File (3 Pages)

Created directly via the Figma Plugin API in **`https://www.figma.com/design/gsxEOyHeC5z03DQXQXkm8R`**:

1. **Page 1 — `01 — Collections & VIP Tiers` (`1:4`, `1560×805`)**
   - 6 earnable fantasy-manhwa sets (`Inkbound`, `Jade Archive`, `Crimson Chronicle`, `Moonlit Librarian`, `Astral Codex`, `Eternal Archive`) + 3 exclusive VIP collections (`Jade Insignia`, `Crimson Regent`, `Sovereign of the Archive`).
   - Sized proofs at `28px`, `40px`, `72px`, and `84px` plus Paper Light (`#F7F5F0`) contrast verification.
   - *Known minor Figma frame polish note:* Card 6 (`Eternal Archive`) slightly overhangs the right edge of section `secA` by a few pixels in the Figma reference canvas (does not affect application layout).
2. **Page 2 — `02 — Achievement Badges & Rarity` (`2:2`, `1560×687`)**
   - 6 distinct rarity SVG silhouettes (`Common` → `Mythic`) + v2 rebalance summary table.
3. **Page 3 — `03 — Profile Studio & Live Contexts` (`3:2`, `1560×537`)**
   - Desktop Profile Studio layout, `Royal Founder` card separating real `ADMIN` staff role chips from decorative `ROYAL FOUNDER` supporter tags, static comment/leaderboard rows, and `390px` mobile `Empress Patron` card.

---

## 3. Canonical Collectible Architecture (`52` Items, `8` Slots)

Defined in [src/lib/cosmetics/catalog.ts](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/lib/cosmetics/catalog.ts) and rendered through [src/components/cosmetics/CosmeticArt.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/cosmetics/CosmeticArt.tsx).

- **8 Supported Slots:** `avatar_decoration`, `profile_frame`, `nameplate`, `name_style`, `tag`, `title`, `achievement_badge`, `profile_effect`.
- **5 Default Items (All Readers):** `deco-none`, `frame-none`, `nameplate-none`, `namestyle-default`, `effect-none`.
- **6 Earnable Fantasy-Manhwa Sets (Achievement-Gated, Permanent Once Earned):**
  - **Inkbound** (`Common`): `deco-inkbound`, `frame-inkbound`, `nameplate-inkbound`, `tag-inkbound`, `title-inkbound`.
  - **Jade Archive** (`Uncommon`): `deco-jade-archive`, `frame-jade-archive`, `nameplate-jade-archive`, `namestyle-jade-serif`, `title-jade-archive`.
  - **Crimson Chronicle** (`Rare`): `deco-crimson-chronicle`, `frame-crimson-chronicle`, `nameplate-crimson-chronicle`, `tag-crimson-chronicle`.
  - **Moonlit Librarian** (`Rare`): `deco-moonlit-librarian`, `frame-moonlit-librarian`, `nameplate-moonlit-librarian`, `title-moonlit-librarian`.
  - **Astral Codex** (`Epic`): `deco-astral-codex`, `frame-astral-codex`, `nameplate-astral-codex`, `effect-astral-glint`.
  - **Eternal Archive** (`Legendary` / `Mythic`): `deco-eternal-archive`, `frame-eternal-archive`, `nameplate-eternal-archive`, `title-eternal-archive`.
- **3 Exclusive Active VIP Collections (`permanentOnVipEnd: false`):**
  - **Shared Patron Seal:** `badge-vip-patron-seal` (all active tiers).
  - **Supporter VIP — Jade Insignia (Tier 1+):** `deco-vip-jade-insignia`, `nameplate-vip-jade`, `tag-vip-supporter`, `title-vip-supporter`, `badge-vip-jade`.
  - **Empress Patron — Crimson Regent (Tier 2+):** `deco-vip-crimson-regent`, `frame-vip-crimson-regent`, `nameplate-vip-crimson`, `tag-vip-empress`, `title-vip-empress`, `badge-vip-crimson`, `effect-vip-regent-unfurl`.
  - **Royal Founder — Sovereign of the Archive (Tier 3):** `deco-vip-sovereign-archive`, `frame-vip-sovereign-archive`, `nameplate-vip-sovereign`, `namestyle-vip-sovereign`, `tag-vip-founder`, `title-vip-founder`, `badge-vip-sovereign`, `effect-vip-sovereign-sheen`.
- **Anti-Impersonation Guard:** `isReservedStaffLabel()` blocks decorative cosmetic tags/titles from impersonating `admin`, `administrator`, `moderator`, `staff`, `owner`, `group lead`, `official`, `verified`, `system`, `security`, or `developer`. Real staff roles render exclusively via `StaffRoleChip`.

---

## 4. Handcrafted Pure-Vector SVG Asset Inventory (`27` Assets)

All assets live under `public/cosmetics/svg/`, contain pure vector markup with transparent avatar centers, zero `<script>`, zero event handlers, zero external URLs (only standard `xmlns="http://www.w3.org/2000/svg"`), and are verified automatically by [tests/cosmetics/svg-security.test.ts](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/tests/cosmetics/svg-security.test.ts).

### Rarity Medallion Silhouettes (`6`)
- `badge-rarity-common.svg`
- `badge-rarity-uncommon.svg`
- `badge-rarity-rare.svg`
- `badge-rarity-epic.svg`
- `badge-rarity-legendary.svg`
- `badge-rarity-mythic.svg`

### VIP Badges (`4`)
- `badge-vip-patron-seal.svg`
- `badge-vip-jade.svg`
- `badge-vip-crimson.svg`
- `badge-vip-sovereign.svg`

### Avatar Decorations (`9`, transparent centers)
- `deco-inkbound.svg`
- `deco-jade-archive.svg`
- `deco-crimson-chronicle.svg`
- `deco-moonlit-librarian.svg`
- `deco-astral-codex.svg`
- `deco-eternal-archive.svg`
- `deco-vip-jade-insignia.svg`
- `deco-vip-crimson-regent.svg`
- `deco-vip-sovereign-archive.svg`

### Profile Frames (`8`)
- `frame-inkbound.svg`
- `frame-jade-archive.svg`
- `frame-crimson-chronicle.svg`
- `frame-moonlit-librarian.svg`
- `frame-astral-codex.svg`
- `frame-eternal-archive.svg`
- `frame-vip-crimson-regent.svg`
- `frame-vip-sovereign-archive.svg`

---

## 5. Theme Contrast & Motion Accessibility

- **Dark + Light Parity:** Every nameplate and display-name style defines explicit `colorDark`/`colorLight` and `bgDark`/`bgLight` values verified against Obsidian (`#0D0E11`) and Paper Light (`#F7F5F0`).
- **One-Shot Motion & Reduced Motion:** CSS keyframes (`cosmeticSheenOnce`, `cosmeticUnfurlOnce`, `cosmeticFadePulseOnce` in [src/styles.css](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/styles.css)) animate compositor-safe properties once on entrance, pause offscreen via IntersectionObserver (`useCanAnimate`), and disable automatically under `prefers-reduced-motion: reduce`.
