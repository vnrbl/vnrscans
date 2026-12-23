# VNRScans Achievements Rebalance (v1 → v2)

> **Source of Truth:** [src/lib/achievements/catalog.ts](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/lib/achievements/catalog.ts)
> **Catalog Snapshot (`REAL_CATALOG_BASELINE`):** 2026-12-23 — `20` series (`4` completed), `400` published chapters, `29` genres.

---

## 1. Design Principles

1. **Real-Catalog Calibration:** No achievement marked `active_catalog` requires more series, completed series, chapters, or genres than actually exist in production (`20` / `4` / `400` / `29`).
2. **Honest Future-Catalog Gating:** Prestige long-term goals exceeding today's catalog size are explicitly labeled `catalogStatus: "future_catalog"` and never show fake attainability or unlock prematurely.
3. **Zero Revocation of History:** Previous v1 rows (`Bookworm`, `Marathon Reader`, `Week Warrior`) remain in the database with `is_legacy = true`, `rule_version = 1`, and `catalog_status = 'legacy'`. Historical unlock dates are preserved untouched.
4. **Healthy Longevity Over Streak Pressure:** Uninterrupted daily streaks are replaced with **distinct active days** + **account age** verified by server timestamps.
5. **No Spam Metrics:** Community achievements reward deduplicated ratings and liked Moments — never raw comment counts.
6. **Honest Rarity Display:** Measured rarity percentages remain `null` (hidden) until `totalUsers >= 25` (`MIN_USERS_FOR_MEASURED_RARITY = 25`).

---

## 2. Existing v1 Achievements → v2 Disposition

| Existing v1 Name | v1 Requirement | v2 Status | Replacement / Mapping |
| --- | --- | --- | --- |
| `First Chapter` | 1 chapter (common) | Upgraded to **v2 `first-chapter`** | Same onboarding milestone; now awards starter **Inkbound** avatar ring, nameplate & tag. |
| `Bookworm` | 10 chapters (uncommon) | Preserved as **`legacy-bookworm`** (`v1`) | Superseded by **`archive-initiate`** (`15` chs across `2+` series) & **`bibliophile`** (`100` chs across `5+` series). |
| `Marathon Reader` | 100 chapters (rare) | Preserved as **`legacy-marathon-reader`** (`v1`) | Superseded by **`bibliophile`** (`100` chs / `5+` series) and **`chronicle-keeper`** (`300` chs / `10+` series). |
| `Week Warrior` | 7-day streak (epic) | Preserved as **`legacy-week-warrior`** (`v1`) | Superseded by **`steadfast-reader`** (`14` distinct active days, no consecutive streak penalty). |

---

## 3. Complete v2 Achievement Catalog (`22` Definitions)

### Active Catalog (`15` Attainable Today)

| Slug | Name | Category | Rarity | Requirement | XP | Cosmetic Rewards |
| --- | --- | --- | --- | --- | ---: | --- |
| `first-chapter` | First Chapter | reading | Common | 1 unique chapter | 25 | `deco-inkbound`, `nameplate-inkbound`, `tag-inkbound` |
| `archive-initiate` | Archive Initiate | reading | Common | 15 unique chapters, 2+ series | 60 | `frame-inkbound`, `title-inkbound` |
| `bibliophile` | Bibliophile | reading | Uncommon | 100 unique chapters, 5+ series | 200 | `deco-jade-archive`, `nameplate-jade-archive`, `namestyle-jade-serif`, `title-jade-archive` |
| `chronicle-keeper` | Chronicle Keeper | reading | Rare | 300 unique chapters, 10+ series | 500 | `deco-crimson-chronicle`, `nameplate-crimson-chronicle`, `tag-crimson-chronicle` |
| `genre-wanderer` | Genre Wanderer | exploration | Uncommon | 5 distinct genres | 120 | `frame-jade-archive` |
| `genre-scholar` | Genre Scholar | exploration | Rare | 12 distinct genres | 300 | `frame-moonlit-librarian` |
| `myriad-curator` | Myriad Curator | exploration | Epic | 20 distinct genres | 650 | `frame-astral-codex` |
| `first-finale` | First Finale | completion | Uncommon | 1 completed series (`status='completed'`) | 180 | — |
| `folio-finisher` | Folio Finisher | completion | Rare | 3 completed series (`status='completed'`) | 420 | `frame-crimson-chronicle` |
| `steadfast-reader` | Steadfast Reader | longevity | Uncommon | 14 distinct active days | 160 | `title-moonlit-librarian` |
| `seasoned-patron` | Seasoned Patron | longevity | Rare | 45 distinct active days & 60d account age | 400 | `deco-moonlit-librarian`, `nameplate-moonlit-librarian` |
| `veteran-archivist` | Veteran Archivist | longevity | Epic | 120 distinct active days & 180d account age | 900 | `deco-astral-codex`, `nameplate-astral-codex`, `effect-astral-glint` |
| `ancient-keeper` | Ancient Keeper | longevity | Legendary | 270 distinct active days & 365d account age | 1800 | `deco-eternal-archive`, `frame-eternal-archive`, `title-eternal-archive` |
| `thoughtful-critic` | Thoughtful Critic | community | Uncommon | 10 distinct series rated | 140 | — |
| `moment-archivist` | Moment Archivist | community | Rare | 5 Moments with 1+ like each | 260 | — |

### Future Catalog (`4` Explicitly Locked Until Catalog Expands)

| Slug | Name | Category | Rarity | Requirement | XP | Cosmetic Rewards | Reason Locked Today |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| `series-completionist` | Series Completionist | completion | Epic | 10 completed series | 850 | — | Only `4` completed series currently in DB |
| `grand-archivist` | Grand Archivist | reading | Epic | 1,500 chs, 25+ series, 60 days | 1200 | — | `400` published chapters currently in DB |
| `eternal-reader` | The Eternal Reader | reading | Legendary | 5,000 chs, 50+ series, 180 days | 2500 | — | Long-term catalog target |
| `living-archive` | The Living Archive | reading | Mythic | 10,000 chs, 100+ series, 365 days, 365d age | 5000 | `nameplate-eternal-archive` | Capstone Mythic milestone |

### Legacy Preserved (`3`)

| Slug | Name | Rarity | Rule Version | Historical Condition |
| --- | --- | --- | ---: | --- |
| `legacy-bookworm` | Bookworm (Legacy v1) | Uncommon | 1 | 10 chapters under v1 rules |
| `legacy-marathon-reader` | Marathon Reader (Legacy v1) | Rare | 1 | 100 chapters under v1 rules |
| `legacy-week-warrior` | Week Warrior (Legacy v1) | Epic | 1 | 7-day consecutive streak under v1 rules |

---

## 4. Deduplication & Anti-Abuse Rules

- **Chapter Completion (`countUniqueCompletedChapters` + SQL `recompute_user_progression_and_achievements`):**
  - Only `chapters.status = 'published'` and `reading_history.progress >= 90` qualify.
  - Deduplicated by `(series_id, chapter_number)` so re-reads, retries, or alternate scan sources never double-count.
- **Series Completion:** Counts ONLY series where `series.status::text = 'completed'` and every distinct published chapter number has `progress >= 90`. Ongoing or hiatus series never count.
- **Distinct Active Days:** Uses `(reading_history.updated_at AT TIME ZONE 'UTC')::date` distinct count — immune to client clock tampering and repeated same-day refreshes.
- **VIP Separation:** VIP membership NEVER grants XP, reading progress, or achievement unlocks.
- **Idempotency & Concurrency:** Both the evaluator and SQL RPC are strictly idempotent and serialized per user with `pg_advisory_xact_lock(hashtext('cosmetics:' || _user_id::text))`.
