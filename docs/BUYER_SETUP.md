# Buyer Setup & White-Label Deployment Guide

This guide walks every purchaser of this template through launching their own independent manga, manhwa, manhua, and light novel scanlation site in minutes.

---

## 1. Instant Local Preview (Zero Database Required)

You can inspect the full site, UI, reader, and **5 bundled demo manhwas (25 chapters total)** before connecting any database:

```bash
npm install
npm run dev
```

Open:
- `http://localhost:3000/home` — Homepage carousel, latest updates, popular & top-rated feeds
- `http://localhost:3000/browse` — Browse & filter the 5 preview manhwas
- `http://localhost:3000/title/solo-leveling` — Series detail page with 5 chapters
- `http://localhost:3000/title/solo-leveling/chapter-1` — Full vertical reader
- `http://localhost:3000/setup` — Visual white-label configurator & `.env.local` generator
- `http://localhost:3000/auth` — Sign in with Demo Admin (**ID / Email:** `admin@demo.local` or `admin`, **Password:** `AdminDemo123!`). Automatically disabled once real Supabase credentials are configured in `.env.local`.

---

## 2. Rebrand in 60 Seconds (Multi-Buyer White-Labeling)

Every buyer customizes their own branding without editing React components:

1. Open `/setup` (or `/admin/template-setup` once connected to Supabase).
2. Enter your **Site Name**, **Short Logo Badge**, **Tagline**, **Domain**, **Contact Email**, **Default Accent Color**, and **Feature Toggles**.
3. Click **Copy Snippet** and paste it into `.env.local` (based on `.env.example`).
4. Restart the dev server or redeploy.

All SEO metadata, OpenGraph cards, JSON-LD schema, PWA manifest, Navbar, Footer, and `robots.txt` automatically reflect your settings from `src/config/template.ts`.

---

## 3. Connect Your Own Database (Supabase)

1. Create a new Supabase project at https://supabase.com.
2. Apply the SQL migrations in `supabase/migrations/`.
3. From **Project Settings → API**, copy into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to the browser)
4. Enable Email/OAuth sign-in in **Authentication → Providers**.
5. Create your first account on `/auth`, then grant yourself the `admin` role in `user_roles`:
   ```sql
   insert into public.user_roles (user_id, role)
   values ('YOUR_AUTH_USER_UUID', 'admin');
   ```

---

## 4. Seed or Remove the 5 Bundled Demo Manhwas

Once `.env.local` has your Supabase credentials:

```bash
# Populate your live database with the 5 demo manhwas + 25 chapters (100 local pages)
npm run seed:demo

# Remove ONLY the 5 demo series cleanly before launching your own catalog
npm run seed:demo:clear
```

All preview covers and wide banners live locally in `public/demo-catalog/covers/` and `public/demo-catalog/banners/`. Before launching a public or commercial site, clear the preview entries with `npm run seed:demo:clear` and upload your group's own licensed/translated series and artwork.

---

## 5. Optional: Cloudflare Worker & R2 Media Storage

No Vercel lock-in is included. To enable edge media storage via Cloudflare R2 and scheduled chapter auto-publish crons:

1. Update `wrangler.toml` with your own R2 bucket name, KV namespace ID, and Supabase URL.
2. Set secrets:
   ```bash
   npx wrangler secret put WORKER_UPLOAD_SECRET
   npx wrangler secret put RESEND_API_KEY
   ```
3. Deploy:
   ```bash
   npm run cf:deploy
   ```

---

## 6. Production Hosting Options

Build and serve anywhere Node.js runs (VPS, Railway, Fly.io, Coolify, Render, Docker):

```bash
npm run build
npm run start
```
