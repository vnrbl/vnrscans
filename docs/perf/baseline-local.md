# Lighthouse Report — baseline-local

- Base URL: `http://localhost:3000`
- Runs per route/preset: 3 (median reported)
- Generated: 2026-12-23T13:40:48.210Z

| Preset | Route | Perf | LCP (ms) | FCP (ms) | TBT (ms) | CLS | TTFB (ms) | Total KB | JS KB | Img KB | Reqs | Long Tasks |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| mobile | `/` | 63 | 7494 | 2182 | 362 | 0 | 10 | 2259 | 505 | 1296 | 78 | 12 |
| mobile | `/home` | 38 | 13258 | 2177 | 1703 | 0.0002 | 20 | 32403 | 602 | 31259 | 105 | 16 |
| mobile | `/browse` | 45 | 10175 | 3208 | 989 | 0 | 6 | 2409 | 604 | 1295 | 91 | 12 |
| mobile | `/title/solo-leveling` | 44 | 9697 | 2223 | 1621 | 0.0239 | 6 | 2409 | 647 | 1293 | 105 | 12 |
| mobile | `/title/solo-leveling/chapter-181` | 51 | 8721 | 2062 | 636 | 0.1035 | 4 | 962 | 539 | 8 | 130 | 13 |
| mobile | `/novels` | 58 | 8684 | 2178 | 521 | 0 | 6 | 2229 | 512 | 1293 | 73 | 8 |
| mobile | `/search?q=solo` | 42 | 4738 | 2176 | 730 | 0.4194 | 7 | 2566 | 737 | 1293 | 122 | 9 |
| mobile | `/rankings` | 57 | 10686 | 2185 | 549 | 0.0394 | 5 | 2394 | 609 | 1305 | 111 | 12 |
| desktop | `/` | 78 | 1805 | 734 | 313 | 0 | 5 | 2393 | 617 | 1298 | 99 | 4 |
| desktop | `/home` | 56 | 3248 | 620 | 516 | 0.1383 | 18 | 32521 | 642 | 31260 | 118 | 4 |
| desktop | `/browse` | 77 | 2368 | 781 | 236 | 0 | 5 | 2617 | 642 | 1305 | 146 | 2 |
| desktop | `/title/solo-leveling` | 83 | 2077 | 667 | 194 | 0.0135 | 9 | 2508 | 687 | 1299 | 131 | 2 |
| desktop | `/title/solo-leveling/chapter-181` | 86 | 1918 | 521 | 124 | 0.0627 | 5 | 1004 | 563 | 8 | 133 | 4 |
| desktop | `/novels` | 93 | 1732 | 635 | 51 | 0 | 6 | 2269 | 539 | 1293 | 81 | 2 |
| desktop | `/search?q=solo` | 76 | 950 | 647 | 10 | 0.5356 | 5 | 2591 | 752 | 1293 | 125 | 2 |
| desktop | `/rankings` | 88 | 1580 | 791 | 64 | 0.0055 | 4 | 2457 | 642 | 1305 | 124 | 2 |
