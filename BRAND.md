# BRAND.md — MommyScans (VNRScans) System & Architecture Guide

> Agent- and builder-readable brand, token, and platform specification (`#pizzadao-5` / `#how-15`).

---

## 1. Identity & Voice
- **Platform Name**: MommyScans (`vnrscans.com` / `www.vnrscans.com`)
- **Studio CMS**: MommyScans Studio (`admin.vnrscans.com`)
- **Core Promise**: High-resolution vertical manhwa, manga, manhua, and light novels with zero-shift reading, cloud-synced progression, 24 curated themes (including 5 handcrafted Winter Knit textiles), and collectible profile regalia.
- **Voice**: Crisp, editorial, reader-respecting, and transparent. Never fabricate stats, social links, or chapter availability.

---

## 2. Production Topology
- **Edge Perimeter & Domain Protection**: Cloudflare Orange-Cloud Proxy (`Full (strict)` SSL, WAF, DDoS protection) on `vnrscans.com`, `www.vnrscans.com`, and `admin.vnrscans.com`. Public domains remain open to all readers without Zero Trust login walls.
- **Application Origin**: Vercel (`vnrbl/vnrscans`, Next.js 15 App Router, Node 24.x, Fluid Compute).
- **Media CDN & Direct Uploads**: Cloudflare Edge Worker `vnrscans-media-edge` ([src/workers/media-edge.ts](src/workers/media-edge.ts), [wrangler.media.jsonc](wrangler.media.jsonc)) bound directly to R2 bucket `vnrscans-media` on `*vnrscans.com/media/*`, `*vnrscans.com/api/media/upload*`, and `media.vnrscans.com` (\$0 R2 egress, 0 Vercel image bandwidth, up to 25 MB magic-byte-verified uploads).
- **Authoritative Data & Auth**: Supabase Postgres + Supabase Auth + RLS (`src/integrations/supabase/`).

---

## 3. Design System Operating Layer (`Tokens -> Primitives -> Modules`)
- **Semantic Color Tokens** (paired across all 24 themes in `src/app/layout.tsx` & `src/styles.css`):
  - Canvas & Surfaces: `--bg-canvas`, `--background`, `--surface-1`, `--surface-2`, `--surface-3`, `--card`, `--popover`, `--sidebar`
  - Borders & Dividers: `--border`, `--border-subtle`, `--border-strong`, `--divider`
  - Text Hierarchy: `--foreground` / `--text-primary`, `--text-secondary`, `--muted-foreground`
  - Brand & Accents: `--primary`, `--primary-foreground`, `--accent-text`, `--accent-secondary`, `--accent-highlight`
  - Status: `--status-success`, `--status-info`, `--status-warning`, `--status-danger`
- **Typography Architecture** (self-hosted WOFF2 in `public/fonts/`, semantic fluid classes in `src/styles/fonts.css`):
  - Universal UI & Body: `Inter` variable (`type-body`, `type-control`, `type-chapter`, `type-meta`)
  - Theme-Coordinated Editorial Display (`data-display-font`): `Barlow Condensed`, `Cinzel`, `Cormorant Garamond`, `Lora`, `Source Serif 4`, `Noto Serif`, `Fraunces`, `Space Grotesk`, `Manrope` (`type-hero`, `type-page-title`, `type-section`, `type-series-title`)
  - Technical & Tabular Counts: `JetBrains Mono` (`tabular-nums`)
  - Admin Studio Override (`[data-admin-workspace="true"]`): Neutral `Inter` + `JetBrains Mono` only (Light / Dark / System).
