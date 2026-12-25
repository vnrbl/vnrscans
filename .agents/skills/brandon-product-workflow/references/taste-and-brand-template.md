# Templates for `TASTE.md` and `BRAND.md`

Use these templates when onboarding a repository to the `brandon-product-workflow` skill (`#how-15`: *"Taste file — What the AI works from"*, and `#pizzadao-5`: *"A Brand.md file builders and AI agents can read"*).

---

## Template 1: `TASTE.md`

```markdown
# TASTE.md — Visual, Interaction & Quality Bar

> "Built with AI, finished by hand. Make the thing, look at it, make it better."

## 1. Aesthetic Direction & References
- **What this product feels like**: [e.g., Art-directed editorial reading room / Linear-grade operational studio]
- **Benchmark references**: [2–4 real products and the specific mechanics admired in each]

## 2. Non-Negotiable Craft Rules
- **Content vs. Chrome**: Frame user/editorial content; never compete with or obscure artwork/data.
- **Density & Rhythm**: Compact, deliberate spacing on a 4px/8px grid; aligned tabular numerals (`tabular-nums`) for counts, ranks, prices, and timers.
- **Workspace Stability**: Fixed homes for panels and controls; no floating-window chaos, unexpected layout shifts (`CLS = 0`), or state flashes on navigation.
- **Plain-Language UI**: Labels and rules read as plain human sentences; show proof (real numbers, real timestamps) instead of marketing adjectives.

## 3. Anti-Slop Ban List (Reject Immediately in Visual Review)
- Purple/blue generic SaaS gradients, neon glows, or heavy glassmorphism over scrolling surfaces.
- Oversized marketing hero walls that push actual utility below the fold on mobile.
- Repetitive giant rounded boxes, random decorative badges, or inconsistent icon weights.
- Tiny unreadable functional labels (< 12px) or global `!important` heading overrides.
- Unbounded DOM dumps (e.g., rendering 6,000 tags at once instead of progressive disclosure / bottom sheets).

## 4. Required State Matrix (Every Screen Must Handle)
- **Quiet State**: Honest, helpful empty/zero state ("Nothing to do" / clear next action, zero fake metrics).
- **Ordinary State**: Fast everyday path in <= 4 beats.
- **Peak / Stress State**: 100+ items, long multilingual titles, slow/canceled network requests, mobile 375px–440px, and keyboard/touch accessibility.

## 5. Motion & Performance Bar
- Composite-only animations (`transform`, `opacity`), paused offscreen, respecting `prefers-reduced-motion`.
- First version that merely compiles is never auto-shipped: inspect real desktop + mobile screenshots and iterate until it clears The Bar.
```

---

## Template 2: `BRAND.md`

```markdown
# BRAND.md — Identity, Tokens & Surface Architecture

## 1. Product Identity & Voice
- **Name**: [Product Name]
- **Core Promise**: [One plain sentence]
- **Voice**: Direct, editorial, reader/user-first. Zero empty hype or fabricated numbers.

## 2. Surface Split
- **Public Product (`domain.com`)**: [Visual personality, theme support, primary user journeys]
- **Operations / Studio (`admin.domain.com`)**: [Neutral, high-density enterprise workspace isolated from consumer seasonal/decorative chrome]

## 3. Design System Operating Layer (`Tokens -> Primitives -> Modules`)
- **Semantic Color Tokens**: `--background`, `--surface-1`, `--surface-2`, `--border`, `--foreground`, `--text-secondary`, `--muted-foreground`, `--primary`, `--accent-text`, `--status-*` (paired across light and dark modes).
- **Typography Roles**:
  - UI / Body: [Font + fluid scale]
  - Editorial Display: [Font(s) + where permitted]
  - Technical / Numerals: [Monospace + `tabular-nums`]
- **Core Component Grammar**: Consistent control heights (`>= 44px` touch targets on coarse pointers, compact desktop controls), `:focus-visible` outlines, and unified drawer/sheet patterns.
```
