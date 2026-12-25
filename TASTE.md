# TASTE.md — VNRScans / MommyScans Quality & Craft Bar

> *"Built with AI, finished by hand. Make the thing, look at it, make it better."*
> This is the **Taste File** (`#how-15`) that every agent and builder works from before writing UI, copy, or interaction code for MommyScans (`vnrscans.com` and `admin.vnrscans.com`).

---

## 1. Aesthetic Direction & Real Benchmarks
- **Public Reader (`vnrscans.com`)**: A tactile, high-density, art-directed manga/manhwa/manhua and novel library where comic artwork owns the visual richness and the UI quietly frames it.
  - **Benchmarks**: `atsu.moe` (compact single-line desktop filter bars, progressive tag disclosure, continuous one-scroll vertical reader with single-tap compact floating HUD, official external tracker logos, and knitted winter material craftsmanship), `WEBTOON` / `MANGA Plus` (zero-friction reading entry), and Discord Collectibles (layered vector regalia with recognizable silhouettes).
- **Admin Studio (`admin.vnrscans.com`)**: A neutral, fast, Linear/Supabase-inspired operational CMS strictly isolated from reader themes, display serifs, knit textures, and seasonal snow/ornaments.

---

## 2. Non-Negotiable Craft Rules
1. **Plain Foundation First, Deliberate Whimsy Second (`#how-14`)**:
   - Core reading, chapter continuity, search/filtering, and data integrity must work effortlessly before adding ornament.
   - Seasonal/material themes (Christmas, 5 Winter Knit textiles, 24 color themes) style surrounding chrome only — **never** cover, tint, or intercept scrolling over manga panels, covers, or user avatars.
2. **Workspace & Layout Stability**:
   - Every control has a fixed home: pre-reserved chapter panel aspect ratios (`CLS = 0`), fixed/non-scrolling knit backgrounds, non-flashing sidebar state pre-stamped in `<head>`, and non-intrusive single-tap compact reader HUD (`AtsuReaderHud`).
3. **High-Density Editorial Rhythm**:
   - 4px/8px spacing grid, crisp 1px borders (`var(--border)`), restrained shadows, and `tabular-nums` on all chapter numbers, ratings, Qi, leaderboard ranks, prices, and timers.
   - Desktop filter bars fit cleanly on a single row; mobile controls use responsive bottom sheets/drawers with `>= 44px` touch targets.
4. **Plain Sentences & Proof Over Adjectives**:
   - Write UI copy in direct human sentences. Show real database counts, verified chapter ranges (`Chapter 181 · 1 of 20 available`), and honest provenance (`Sample Preview` vs `Verified`) — never invent metrics, fake activity, or misleading "Read Chapter 1" labels when Chapter 1 is unavailable.

---

## 3. Anti-Slop Ban List (Reject Immediately on Visual Inspection)
- Generic AI purple-blue SaaS gradients, neon outer glows, or heavy `backdrop-filter` blur over scrolling lists.
- Giant marketing walls or full-screen mobile heroes that push Latest Updates and Continue Reading offscreen.
- Dumping thousands of DOM nodes at once (e.g., all 6,249 tags rendered uncollapsed, or entire chapters preloaded eagerly).
- Microscopic `< 12px` functional text or global `!important` heading weight/line-height overrides.
- Mass-produced recolored badges/frames pretending to be distinct collectibles, or animations that obscure display names and avatars.

---

## 4. Required State Matrix (`Quiet · Ordinary · Peak`)
Every route and component must be verified across:
- **Quiet State**: Honest empty/zero state (e.g., `"Release pipeline is clear (0 drafts, 0 scheduled)"`, `"No novels published yet"`, `"0 qualifying seasonal records"`) with one clear next action.
- **Ordinary State**: 3–4 beat path (`Discover -> Series -> Chapter -> Continuous Scroll`).
- **Peak / Stress State**: 50–100 panel chapters, 6,249-tag taxonomy filtering, long multilingual CJK/romaji titles, mid-flight canceled requests, guest vs. signed-in vs. VIP vs. Admin seats, and `375px` / `440px` / `768px` / `1440px` viewports.

---

## 5. "Clearing The Bar" Shipping Gate (`#how-11` – `#how-13`)
- Name **Baseline** and **The Bar** before editing.
- A first draft that merely compiles (`tsc` / `next build`) is only a starting point.
- Render it in a real browser, inspect desktop and mobile screenshots against this file, fix anything off, run the regression suites (`npm run test:quality`, `test:security`, `test:admin`), and ship only when it clears **The Bar**.
