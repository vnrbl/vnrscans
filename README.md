# ScanForge — Commercial White-Label Manga & Manhwa Template

A high-speed, full-featured manga, manhwa, manhua, and light novel **scanlation group platform** built with Next.js, Tailwind CSS, Supabase, and optional Cloudflare Worker/R2 edge media. Designed for **multi-buyer white-label resale** — every purchaser configures their own branding, accent color, domain, database, and feature flags from one `.env.local` file without touching component code.

## Key Features Included

- **Original Dark-Obsidian Reader UI:** Responsive layouts across desktop, tablet, and mobile with customizable accent presets, reading filters (`Normal`, `Warm`, `Dim`, `OLED`), offline chapter downloads, and `⌘K` instant search.
- **Full Reader & Community Stack:** Homepage carousel, Latest Releases, Popular & Top-Rated feeds, Browse with genre/tag/status filters, Series Detail pages, Vertical/Page reader, Light Novel support, Library, Reading History, Reviews, Comments, Ratings, Badges, Leaderboard, and User Profiles.
- **Focused Scanlation Admin Studio (`/admin`):** Dashboard, Analytics, Announcements, Banners, Series & Chapter Manager, Novels Writer, Moderation, Comments, Reports, Users, Roles, Recycle Bin, and **Template Setup** (`/admin/template-setup`).
- **5 Bundled Preview Manhwas with Official Covers & Banners (×5 Chapters Each = 25 Chapters):**
  1. **Solo Leveling** (`solo-leveling`) — 5 chapters
  2. **Omniscient Reader** (`omniscient-reader`) — 5 chapters
  3. **Tower of God** (`tower-of-god`) — 5 chapters
  4. **The Greatest Estate Developer** (`the-greatest-estate-developer`) — 5 chapters
  5. **Return of the Blossoming Blade** (`return-of-the-blossoming-blade`) — 5 chapters
  *(Run `npm run seed:demo:clear` before public launch and upload your group's own licensed/translated titles.)*
- **Multi-Buyer Template Tooling:**
  - Centralized config: `src/config/template.ts`
  - Visual white-label `.env.local` generator & readiness checklist: `/setup` (demo mode) and `/admin/template-setup` (authenticated admin)
  - One-command DB seeding & cleanup: `npm run seed:demo` / `npm run seed:demo:clear`
  - Safe non-secret health endpoint: `GET /api/template/status`
  - **No Vercel lock-in** — deploy on any Node host, Docker, VPS, or Cloudflare.

## Quickstart

```bash
npm install
npm run dev
```

Visit `http://localhost:3000/home` to browse immediately with the 5 bundled demo manhwas, or `http://localhost:3000/setup` to generate your buyer `.env.local`.

See **[docs/BUYER_SETUP.md](docs/BUYER_SETUP.md)** for full post-purchase setup, Supabase migration, demo seeding, Cloudflare R2, and production deployment instructions.
