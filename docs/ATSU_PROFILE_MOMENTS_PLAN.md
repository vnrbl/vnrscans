# atsu.moe Profile, Statistics, Integrations, Comments & Moments — Analysis + Prompt

Reusable analysis and copy-ready prompt for importing atsu.moe-style profile
features and the series Moments system into this white-label Next.js 15 +
Supabase + Cloudflare R2 template.

## 1. Reference analysis (atsu.moe)

> `/profile/integrations`, `/profile/statistics`, and `/profile/comments` need a
> signed-in atsu.moe account. Anonymous requests redirect to the signup page.
> The notes below come from the public profile `/u/vnrbl0`, the atsu.moe
> changelog, and public series Moments pages (for example
> `/manga/JCdou/moments`).

### 1.1 Public profile `/u/vnrbl0`

- Hero: banner, avatar, username, badge pills (`Grave Haunter`, `Uploader`,
  `Normie`, `Witness`, `Cultured`, `+1 more`), follower/following counts, group
  membership + reputation, social links (X, Comick, Instagram, Discord).
- Tabs: Overview, Wall, Posts, Groups, Uploads, Favorites, Characters.
- Statistics block:
  - Top KPIs: Series read, Chapters, Bookmarks, Comments, Posts, Days active.
  - Reading: Comics read, Chapters read, Novels read, Novel chapters, Series
    finished, Bookmarks.
  - Community: Comments, Posts, Chat level, Chat XP, Comment streak, Best streak.
  - Votes: Upvotes cast, Downvotes cast.
  - Series types: percent split (Manhua / Manga / Manhwa / Novel).
  - Favorite genres: counts and percent, with "Show more".
  - Activity: heatmap/dots for days active, year selector (`Past year`,
    per-year), category filters (`All`, `Reading`, `Comments`, `Posts`, `Lists`).
  - Chapters chart with `7 days`, `30 days`, `12 months` ranges.
  - Reputation line/bar chart by month.
  - Lists preview (Latest / Top / Popular) and Comments feed.
- Comments feed entry: source chip (`Chapter` or `Series`), chapter/series title,
  timestamp, body, inline `moment [Series · Ch. N]` chips that deep-link to the
  reader (`?momentId=<id>` and `#rs=p:<page>;o:<offset>`), vote counts, `Read`
  link to the chapter/series.

### 1.2 Integrations (`/profile/integrations`)

From the atsu.moe changelog:

- Tabs for Discord, AniList, Comick, MyAnimeList, MangaBaka, Toraka.
- Link/unlink each account; linked account name shows as a link to that profile.
- Two-way progress sync (`Mark as read syncs` to AniList, MAL, MangaBaka).
- List import with a review step (Skip / Replace), backups up to 64 MB, Aidoku
  backup import.
- Conflict handling when both sides differ.
- Comick read-only links cannot turn sync on; the reason is shown while off.
- Toraka comment/review sync; Toraka button in the series link row.
- Linked accounts menu in the user menu; MAL shown among profile socials.
- Connected apps list with revoke.

### 1.3 Statistics (`/profile/statistics`)

Detail view behind the profile statistics: KPI summary, ratings-by-score
distribution, breakdowns by reading status, series type, publication status,
genres and standout tags, with filters for each.

### 1.4 Comments (`/profile/comments`)

"My Comments" management: KPI cards (comments, upvotes, downvotes, replies
received), debounced search, source filters (Comics / Novels / Community), type
filter (Comments / Replies), sort (Latest / Oldest / Top / Worst), pagination,
delete with two-step confirm. Public profile comments also show inline Moment
chips and vote counts.

### 1.5 Series Moments

- Public series page `/manga/<id>/moments`: header shows moment count, reader
  count and chapter count; chapter dropdown (`All chapters`, `Ch. N`); `Top` /
  `Newest` sort; cards show username + chapter and the cropped panel.
- A Moment is a panel capture anchored to `page_number` + `page_offset` (0..1
  vertical ratio inside the page).
- Reader link format: `...?momentId=<id>` plus `#rs=p:<page>;o:<offset>`;
  opening it jumps to the page and offset and highlights the panel.

## 2. Scope checklist (current working tree)

### A. Moments (capture + listing)
- [x] Reader hold gesture: press and hold any panel image for ~550 ms.
- [x] Cropped panel preview dialog with optional caption (280 chars) and Save.
- [x] Deletion, optimistic like toggle (`moment_likes`).
- [x] Series page `Moments` tab: All/Mine + chapter select + Newest/Top sort.
- [x] Profile Moments page: All/Mine/Others + Newest/Top + lazy "Load more".
- [x] Deep links: `/title/<seriesSlug>/<chapterSlug>?momentId=<id>#rs=p:<page>;o:<offset>`.
- [x] Reader resolves `?momentId`/`#rs=...`, jumps to page + offset, highlights
      the panel and shows a Moment spotlight card.
- [x] Dedicated shareable `/title/<slug>/moments` route (like atsu `/manga/<id>/moments`)
      with header counts (moments / readers / chapters).
- [x] Moment chips inside comments on profile/series/reader (via `comments.moment_id`).
- [x] "Also post as a chapter comment" option in the capture dialog (live mode).
- [x] Report action on Moments inserts into `public.reports` (`target_type = 'moment'`).

Required copy (keep verbatim):
- `No Moments for this series yet.`
- `You haven't captured any Moments here yet.`
- `Couldn't load Moments.`
- `Hold any panel in the reader to capture one.`
- `Couldn't load your Moments`

### B. Profile Statistics (`/profile/statistics`)
- [x] KPI cards from `get_my_profile_statistics()` RPC.
- [x] Ratings-by-score distribution chart (1–10).
- [x] Filters: reading status, series type, publication status, genre.
- [x] Reading-pattern breakdowns: status, type, publication.
- [x] Standout tags aggregated from `series_tags` + `tags`.
- [x] Error copy: `Unable to load your statistics`.
- [x] Deterministic demo fallback when Supabase is not configured.

### C. My Comments (`/profile/comments`)
- [x] KPI cards: comments, upvotes, downvotes, replies received.
- [x] Debounced search (300 ms) across content, series and parent comment.
- [x] Source filters: Comics / Novels / Community.
- [x] Type filter: Comments / Replies.
- [x] Sort: Latest / Oldest / Top / Worst.
- [x] Pagination (6 per page) + remove comment with two-step confirm.
- [x] Error copy: `Couldn't load your comments`.
- [x] Demo fallback with realistic sample rows.

### D. Integrations (`/profile/integrations`)
- [x] Link/unlink Discord, AniList, Comick, MyAnimeList, MangaBaka, Toraka.
- [x] Sync toggles + last sync status + Sync now action.
- [x] Conflict modes: `RemoteWins` = Keep remote, `LocalWins` = Overwrite remote.
- [x] List import action for AniList, Comick, MAL, MangaBaka.
- [x] Toraka comment/review sync toggle.
- [x] Connected Apps list with Revoke action.
- [x] Persists locally and to `public.profile_integrations` when Supabase is live.
- [ ] Real provider OAuth/API calls. The page is currently UI + local/DB state
      only: Connect, Sync now and Import list simulate success. It is labeled as
      "Preview mode" in the UI and toasts; implement provider APIs before
      claiming sync works.

### E. Profile Dashboard links
- [x] Quick-link strip for Statistics, Moments, My Comments, Integrations.
- [x] Embedded Moments tab in the main profile dashboard.
- [x] Public profile `/user/[username]`: Moments tab (`PublicProfileMoments`),
      Moment chips in comments, and a Series Types breakdown on the Preferences tab.

## 3. Database

Migration: `supabase/migrations/20261221120000_moments_and_profile_features.sql`

- `public.moments`: owner, series/chapter FKs, `page_number`, `page_offset`
  (0..1 vertical anchor), `media_key`, `media_url`, `width`, `height`,
  `caption`, `visibility`, `like_count`, timestamps.
- `public.moment_likes`: unique `(moment_id, user_id)`, trigger keeps
  `moments.like_count` in sync.
- `public.profile_integrations`: per-user JSON integration state.
- `public.get_my_profile_statistics()`: SECURITY DEFINER, signed-in user only.
- RLS: public read for public Moments + owner/staff override; self insert/update/
  delete; likes public read + self write; integrations self CRUD.

Follow-up migration: `supabase/migrations/20261221130000_comment_moments.sql`
adds `comments.moment_id` + index and `get_series_moments_stats(_series_id)`.

Apply with `npx supabase db push` when a Supabase project is linked.

## Verification (last run)

- `npx tsc --noEmit` exit 0.
- `npm run build` exit 0 (new `/title/[slug]/moments` route built).
- Production server smoke check returned HTTP 200 for
  `/title/solo-leveling/moments`, `/profile/integrations`,
  `/profile/statistics`, `/profile/comments`, `/profile/moments`,
  `/user/vnrbl0`, and `/title/solo-leveling?tab=moments`;
  the Moments page HTML includes the capture hint copy.
- Not tested in a real browser (hold-capture, comment chip flow) and not
  tested against a live Supabase project (migrations not applied).

## 4. Media Storage (Cloudflare R2)

- `MEDIA_PREFIXES` includes `moments` in `src/lib/media.ts`.
- `/api/media/upload` scopes `moments` to `moments/<auth.userId>`.
- Only raster images are accepted for `moments`; video remains limited to
  `avatars`, `banners`, `comments`.
- Public URLs stay `/media/<key>` unless `NEXT_PUBLIC_MEDIA_URL` is set.
- Client helper: `uploadMediaFile(file, { prefix: "moments" })`.

## 5. Key Files

| Area | File |
|------|------|
| Moment data/capture helpers | `src/lib/moments.ts` |
| Moment cards/masonry | `src/components/moments/MomentsGrid.tsx` |
| Capture preview dialog | `src/components/moments/MomentCaptureDialog.tsx` |
| Series Moments tab | `src/components/moments/SeriesMomentsPanel.tsx` |
| Profile Moments page | `src/components/moments/ProfileMomentsContent.tsx` |
| Reader capture + deep link | `src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx` |
| Series page tab | `src/app/title/[slug]/TitleDetailPageContent.tsx` |
| Profile links + tab | `src/components/profile/DiscordAtsuProfile.tsx` |
| Statistics | `src/components/profile/ProfileStatisticsContent.tsx` |
| My Comments | `src/components/profile/ProfileCommentsContent.tsx` |
| Integrations | `src/components/profile/ProfileIntegrationsContent.tsx` |
| Public profile | `src/app/user/[username]/UserProfileContent.tsx` |
| Routes | `src/app/(authenticated)/profile/{moments,statistics,comments,integrations}/page.tsx` |

## 6. Copy-ready prompt

```text
Finish importing the atsu.moe feature set into this white-label Next.js 15 +
Supabase + Cloudflare R2 template. Work in the existing repo. Do not break
demo mode (no Supabase env vars), auth roles (admin, moderator, uploader),
reader settings/HUD, SEO/sitemaps, RLS, or the SSRF guard.

Current state: a first pass already exists (uncommitted) with `src/lib/moments.ts`,
`src/components/moments/*`, `src/components/profile/Profile{Statistics,Comments,Integrations}Content.tsx`,
profile routes `/profile/{moments,statistics,comments,integrations}`, a series
`Moments` tab in `TitleDetailPageContent.tsx`, reader hold-to-capture + deep
links in `ChapterReaderContent.tsx`, R2 `moments` upload scope, and migration
`supabase/migrations/20261221120000_moments_and_profile_features.sql`.
Keep that work and close the remaining gaps below.

A. Moments on every series (match atsu.moe series Moments)
1. Add a shareable page `/title/[slug]/moments` (server component + client view)
   that reuses the Series Moments data and shows: "<N> moments • <X> readers •
   <Y> chapters", chapter dropdown (All chapters, Ch. N), Top/Newest sort,
   All/Mine filter, and Moment cards. Keep the existing `Moments` tab and link
   it to this page ("View all Moments").
2. Add a server endpoint or RPC (or compute from the query result) for the
   reader count and chapter count without loading every row.
3. Add Moment chips to comments that have an attached Moment: a chip shows
   "moment · <Series> · Ch. <N>" and links to
   `/title/<seriesSlug>/<chapterSlug>?momentId=<id>#rs=p:<page>;o:<offset>`.
   Store the attachment as a nullable `moment_id UUID REFERENCES public.moments(id)`
   on `public.comments` with a new migration, or derive it from the Moment's
   `comment_id` if you prefer; choose one and document it.
4. Wire the Report action on Moment cards (reuse the existing reports table and
   moderation queue if present). Keep delete + optimistic like behavior.
5. Keep the reader hold (~550 ms) capture, preview dialog, 280-char caption,
   deep-link jump and highlight working for both manga/manhwa and remote pages
   through the SSRF-guarded image proxy. Add markers for Moments on the current
   page if cheap, but do not regress scroll performance.

B. Public profile `/user/[username]` (atsu `/u/<name>` style)
1. Add a Moments tab/section (public Moments of that user via `fetchUserMoments`,
   or reuse ProfileMomentsContent in a `userId` mode) with Top/Newest sort.
2. Show Moment chips inside public comments where attached.
3. Show the atsu-style profile statistics sections when the user's privacy
   allows it: Series read, Chapters, Bookmarks, Comments, Posts, Days active;
   reading/community/votes counters; series-type percent; favorite genres;
   activity heatmap with year and category filters; monthly reputation chart
   (only if data exists; hide when private, keep existing privacy flags).

C. Profile pages
1. `/profile/integrations`: make clear which actions are placeholders. Either
   (a) implement real provider OAuth/API sync for at least one provider
   (Discord link + AniList/MAL import) with server-side secrets, or
   (b) keep the current local/DB state but label Sync now / Import as
   "Demo" and never claim data was synced. Prefer (a) for Discord + AniList if
   credentials exist; otherwise ship (b) and document the env vars needed.
   Keep provider state in `public.profile_integrations` with self-only RLS.
2. `/profile/statistics` and `/profile/comments`: keep existing KPIs, filters,
   search (300 ms debounce), sort, pagination and delete flows. Make sure SQL
   uses the existing `comments`, `comment_reactions`, `ratings`, `user_library`,
   `reading_history`, `series_*`, `tags` schemas; add indexes if a query scans
   large tables.
3. Keep the required copy verbatim:
   - `No Moments for this series yet.`
   - `You haven't captured any Moments here yet.`
   - `Couldn't load Moments.`
   - `Hold any panel in the reader to capture one.`
   - `Couldn't load your Moments`
   - `Unable to load your statistics`
   - `Couldn't load your comments`

D. Data + security
1. Add a Supabase migration for any new columns/tables/indexes/policies. RLS:
   public read for public Moments; owner/staff delete; self insert; likes
   public read + self write; integrations self CRUD only.
2. Update `src/integrations/supabase/types.ts` for any new tables/columns.
3. Reuse R2 prefixes (`moments` scoped to `moments/<userId>`) and the existing
   SSRF-guarded image proxy. Do not store remote page URLs in `media_url` when
   Supabase is live.
4. Demo mode must remain deterministic with no Supabase env vars.

E. Verification
1. Run `npx tsc --noEmit` and `npm run build`. If the build throws
   `PageNotFoundError` for existing pages, delete `.next` and rebuild before
   changing code.
2. Smoke test in demo mode: open a demo series page, switch to Moments, capture
   a Moment in the reader via hold, check it appears in the series Moments tab
   and `/profile/moments`, open its deep link and confirm jump + highlight.
3. Check `/profile/statistics`, `/profile/comments`, `/profile/integrations`,
   `/user/<demo-user>` render with demo data and show the required empty/error
   copy paths.
4. Do not commit or push unless asked.
```

## Verification notes (2026-12-21)

- **Browser test (Local Chromium, demo mode, production build):** Verified the
  hold-to-capture flow in the reader, preview crop dialog, caption save,
  linked Moment card, series Moments page/panel, `/profile/moments`,
  `/profile/comments` chips, `/profile/integrations` preview label,
  `/profile/statistics`, `/profile` embedded Moments tab, and comment/create
  Moment chips. Fixed bugs found during the test: same-origin absolute page
  URLs were sent to the SSRF-guarded image proxy (capture failed); demo local
  Moments were not filtered by series; the `Mine` filter without a signed-in
  user returned public Moments; the chapter-comment checkbox was shown in demo
  mode where it does nothing; Moment card images in the CSS-columns grid could
  stay unloaded in Chromium until changed to eager loading.
- **Migration test (PGlite / embedded Postgres 15 in WASM):** Both migrations
  apply cleanly on top of the existing schema stubs. 13/13 checks passed:
  tables/indexes/RLS, self insert only, private Moment visibility, like_count
  trigger, `comments.moment_id` with ON DELETE SET NULL, moment report insert,
  public-only series stats RPC, `get_my_profile_statistics`, and
  `profile_integrations` self access.
- **Not verified:** No hosted Supabase test project, Docker, `psql`, or
  Supabase credentials were available on this machine, so the migrations were
  not applied to a live Supabase project. Live-only paths (R2 upload,
  `Also post as a chapter comment`, report persistence) and public profile
  `/user/[username]` (profiles load from Supabase; demo mode shows "User not
  found") could not be exercised in demo mode. Smooth scrolling could not be
  observed in the preview Chromium (`window.scrollTo({ behavior: "smooth" })` is
  a no-op there); the deep-link highlight and linked Moment card rendered on
  the target page.
