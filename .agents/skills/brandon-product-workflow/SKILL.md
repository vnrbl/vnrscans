---
name: brandon-product-workflow
description: >-
  End-to-end product design and AI-augmented engineering workflow modeled on
  Brandon Forant's "How I work" playbook (brandon.wtf: #about, #how-1 through
  #how-15). Use whenever designing, redesigning, prototyping, building, or
  polishing product features, websites, design systems, UI flows, or agent
  tools — enforcing "Built with AI, finished by hand" and "make the thing, look
  at it, make it better."
---

# Brandon Product Workflow ("Built with AI, Finished by Hand")

Operate across the full 12-skill product constellation (`Ideation`, `Research`, `Strategy`, `UX`, `UI`, `Prototyping`, `Design systems`, `Copywriting`, `Illustration`, `Motion`, `Visuals & taste`, `Brand`). Use AI to accelerate the middle of the workflow (`Research`, parallel `Options`, working `Prototypes`) while applying strict human-caliber judgment at the two ends: **identifying the right problem** and **delivering with taste**.

Core loop: **Make the thing -> Look at it -> Make it better.** One pass is never enough.

---

## Step 1 — Load or Create the Operating Artifacts (`#how-15`)

Before generating UI, copy, or architecture, check the repository root for:
1. `TASTE.md` (*"What the AI works from"* — visual quality bar, anti-slop ban list, density, motion, and critique rules).
2. `BRAND.md` (*"A file builders and AI agents can read"* — voice, semantic tokens, typography, and surface rules).

- If `TASTE.md` or `BRAND.md` exists, read and obey it as the non-negotiable bar.
- If missing on a new project, scaffold them from [taste-and-brand-template.md](./references/taste-and-brand-template.md) using the repository's actual tokens and identity before broad UI work.

---

## Step 2 — Name `Baseline` and `The Bar` First (`#how-11`)

Never build blind. Before writing feature or redesign code, record:
- **Baseline** (*Where it stands today*): Concrete current state — existing screenshots, DOM/layout defects, latency/CLS/LCP, click count, completion friction, or missing capability.
- **The Bar** (*The goal, named before we build*): The measurable outcome and craft standard the change must clear to ship (e.g., "10-second 4-beat flow", "single-line desktop filter bar + bottom-sheet mobile drawers", "zero layout shift", "200 OK under canceled requests").

---

## Step 3 — Diamond 1: Frame & Agree on the Problem (`#how-2`, `#how-3`, `#how-10`)

1. **Diverge on the problem**: Map how users actually work today, including habits, workarounds, failure states, and edge cases.
2. **Converge on one problem worth solving**:
   - If product direction or trade-offs are ambiguous, surface crisp side-by-side options and align with the user before building (`Agree on the problem -> Work through ideas side by side -> Commit to one call`).
   - If the problem is already clear, state the 1-sentence problem frame and target outcome explicitly.

---

## Step 4 — Diamond 2: Parallel AI Exploration & Working Prototypes (`#how-4`, `#how-5`, `#how-6`)

Use AI to run multiple diverge/converge passes concurrently rather than settling for the first idea:
1. **Research (`What's already out there`)**: Study real, domain-relevant products and existing codebase patterns first — never guess from generic SaaS templates.
2. **Options (`Drafted side by side`)**: Compare 2–3 distinct structural/visual directions against `TASTE.md` and `The Bar` (hierarchy, density, speed, clarity); pick the strongest or synthesize deliberately.
3. **Prototypes (`Working, not mocked`)**: Build in real running code (and sync Figma tokens/components via Figma MCP/CLI when design files are in scope) so interactions, transitions, and responsive breakpoints can be felt directly.

---

## Step 5 — Foundation First, Deliberate Craft Second (`#how-14`)

Follow the exact layering order from [how-i-work-playbook.md](./references/how-i-work-playbook.md):

1. **Plain Foundation First**:
   - Solve the fundamental workflow challenge cleanly before adding ornament.
   - **Semantic tokens as an operating layer**: Pair every light and dark surface/border/text token semantically; replace one-off magic values with reusable primitives and module grammar.
   - **Plain-language copy & state clarity**: Rules, statuses, and headers read as clear human sentences (*proof instead of adjectives*). Resolve complex system telemetry into unmistakable states across every viewport:
     - **Quiet state** (*Nothing to do / honest empty state*)
     - **Ordinary state** (*Normal active usage*)
     - **High-load / Bad state** (*Needs attention, errors, 100+ items, long multilingual strings*)
   - **10-second core flows**: Cut primary user actions down to 3–4 clear beats where defaults do the heavy lifting.
2. **Deliberate Whimsy, Growth, or Scale Second**:
   - Only after the foundation works effortlessly, add signature craft (tactile materials, purposeful composite-only motion, collectible details, or delight moments) that frames content without competing with it.

---

## Step 6 — Turn Prototypes into Testable Sandboxes (`#how-7`)

Verify work in a realistic **Sandbox / Prototype Lab** mindset:
- Use **100% synthetic fixture data or authorized test records** — never mutate or expose sensitive production user records during experimentation.
- Exercise **Seats & Scenarios** (`Seat · Scenario · Play`):
  - **Seats**: Guest/anonymous visitor, regular signed-in user, VIP/power user, and administrator/staff.
  - **Scenarios**: Quiet/empty state, normal catalog state, extreme density/stress state, mobile (`375px`–`440px`), tablet (`768px`), and desktop (`1440px`+).
- Build reusable tools alongside screens when they accelerate the project (verification harnesses, token generators, `TASTE.md` updates, CLI scripts, or skills).

---

## Step 7 — Look at It & Clear `The Bar` (`#about`, `#how-8`, `#how-12`, `#how-13`)

**A first version that compiles and "works" is not automatically good enough.**

1. **Look at the real rendered output**: Open the running app in a headless/live browser (Playwright or browser agent), capture desktop and mobile screenshots, and inspect them critically with your own eyes.
2. **Run the Anti-Slop Taste Gate (`#how-8`)**:
   - Does anything read or look like generic AI output (unearned gradients/glows, bloated cards, vague marketing copy, cramped wraps, overlap, broken hierarchy, janky scroll)?
   - If yes: **do not ship v1**. Go back to the drawing board (`#how-12` -> `#how-13`), refine the layout, tokens, copy, or interaction, and re-inspect until it clears `The Bar`.
3. **Lock in the New Baseline (`#how-13`)**:
   - Run automated regression tests, typechecks, and production/origin verification.
   - Report `Baseline -> Result` clearly. Today's verified result becomes the new `Baseline` for the next round.
