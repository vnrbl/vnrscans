# VNRScans Capacity & Cost Model (100 / 500 / 1,000 Concurrent Readers)

> Every workload parameter below is an **explicit assumption** anchored to the real `86,188 B` (~84 KB) WebP panel measured on 23 Dec 2026. Do not treat projections as SLA guarantees.

## 1. Assumptions

- **Average panel size:** `90 KB` (0.09 MB) compressed WebP (measured sample `page-01.webp` = `84.2 KB`, prompt sample = `95 KB`).
- **Reading speed:** 1 panel every `4 seconds` (`0.25 panels/sec/reader`).
- **Realistic chapter length:** `35 panels/chapter` (~`140 s` / 2.3 min per chapter; current synthetic catalog has 4 pages/chapter — see Limitations).
- **Requests per chapter view:**
  - `1` HTML document request (`~30 KB` uncompressed, `~10 KB` gzipped)
  - `~35` panel image requests (`90 KB` each, immutable `max-age=31536000`)
  - `1` debounced `reading_history` write per `3 s` active scroll → **~1–4 writes/chapter** after Step 1.7 (vs. dozens at 300 ms!)
  - `1` `increment_chapter_view` RPC per chapter per session (`sessionStorage`-deduped after Step 1.7)
- **Peak hours:** Assume `4 hours/day` sustained at peak concurrency (~120 peak-hours/month) for monthly totals.
- **CDN cache hit ratio:** Assume `92%` edge HIT on immutable panel images once warm; `0%` HTML cache hit **today** (no OpenNext incremental cache) vs. `~95%` warm HIT **after** approving the R2 cache proposal (`docs/perf/opennext-cache-proposal.md`).

## 2. Throughput & Bandwidth at Peak Concurrency

| Metric | 100 concurrent | 500 concurrent | 1,000 concurrent |
|---|---:|---:|---:|
| Panel image req/s (`0.25/s/reader`) | **25 req/s** | **125 req/s** | **250 req/s** |
| Panel bandwidth (egress from CF edge) | **2.25 MB/s** (~18 Mbps) | **11.25 MB/s** (~90 Mbps) | **22.5 MB/s** (~180 Mbps) |
| R2 Class B reads/s (8% edge miss) | ~2.0/s | ~10.0/s | ~20.0/s |
| HTML page req/s (1 ch / 140 s) | ~0.7 req/s | ~3.6 req/s | ~7.1 req/s |
| Supabase SSR reads/s (**before** R2 cache) | ~2.8–3.5/s | ~14–18/s | ~28–36/s |
| Supabase SSR reads/s (**after** R2 cache) | < 0.2/s | < 0.5/s | < 1.0/s |
| DB writes/s (debounced progress + 1× view) | ~1.5–2.5/s | ~7–12/s | ~14–25/s |
| Monthly panel data (4 peak hrs/day × 30 d) | **~972 GB** | **~4.86 TB** | **~9.72 TB** |
| Monthly Worker reqs (if panels hit Worker) | ~11.1 M | ~55.6 M | ~111.2 M |

> **Key Bottleneck Insight:** Serving `image/webp` through the OpenNext Worker route (`/media/[...key]`) counts every panel cache miss (and potentially every request depending on route cache behavior) toward **Workers requests**, whereas binding R2 to a **custom public media domain** (e.g. `media.vnrscans.com` with Cloudflare CDN caching in front) keeps Worker invocations exclusively for HTML/API traffic and cuts Worker request billing sharply.

## 3. Current Provider Plan Limits & Estimated Cost

### Sources
- Cloudflare Workers pricing & limits: https://developers.cloudflare.com/workers/platform/pricing/ and https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare R2 pricing (zero egress fees): https://developers.cloudflare.com/r2/pricing/
- Supabase pricing & compute connection limits: https://supabase.com/pricing and https://supabase.com/docs/guides/platform/compute-and-disk

### Monthly Limits Summary
- **Cloudflare Workers Free:** 100,000 req/day, 10 ms CPU/req — **exceeded immediately** by 100+ concurrent readers.
- **Cloudflare Workers Paid (`$5/mo`):** 10M req/mo + 30M CPU-ms included; overage `$0.30/M req` and `$0.02/M CPU-ms`.
- **Cloudflare R2:** 10 GB storage, 1M Class A writes, 10M Class B reads free/mo; `$0.015/GB-mo` storage (existing PAYG; `$0.0185/GB-mo` starting Jan 1, 2027), `$0.36/M` Class B reads, **`$0` egress**.
- **Supabase Free (`$0/mo`):** 500 MB DB, 5 GB egress, auto-pauses after 7 days inactivity; Micro compute = 60 direct / 200 pooler connections.
- **Supabase Pro (`$25/mo`):** 8 GB DB, 250 GB egress (`$0.09/GB` extra), Micro compute (60 direct / 200 pooler; Small `+$15/mo` = 90/400).

### Estimated Monthly Total (At Sustained 4 Peak Hrs/Day)
| Scale | Cloudflare Workers | Cloudflare R2 (Zero Egress) | Supabase | Est. Total / mo |
|---|---:|---:|---:|---:|
| **100 concurrent** | ~$5.30 (Paid + tiny overage) | ~$0–1 (free tier covers ~864K reads) | $0 (Free) or $25 (Pro recommended) | **~$5 – $31/mo** |
| **500 concurrent** | ~$18.70 (55.6M req) — or **~$5** with R2 custom domain | ~$1–2 (4.3M Class B reads) | $25 (Pro Micro; add R2 ISR cache!) | **~$32 – $46/mo** |
| **1,000 concurrent** | ~$35.40 (111M req) — or **~$5** with R2 custom domain | ~$1–3 (8.6M Class B reads) | $25–$40 (Pro Micro/Small) | **~$32 – $78/mo** |

**Highest-leverage cost & scalability actions (require owner approval):**
1. Enable **OpenNext R2 incremental cache + D1 tag cache** (`docs/perf/opennext-cache-proposal.md`) to eliminate repetitive Supabase SSR reads on HTML routes.
2. Put **R2 `vnrscans-media` behind a direct custom CDN domain** (zero Worker invocations per panel image + full CF edge cache HITs).
