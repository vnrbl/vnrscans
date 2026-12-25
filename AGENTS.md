---
description: Default product design, UI, and engineering workflow for VNRScans / MommyScans based on Brandon Forant's "How I work" playbook (brandon.wtf).
---

# Workspace Workflow — "Built with AI, Finished by Hand"

For every product feature, UI/UX change, redesign, or user-facing fix in this repository, follow Brandon Forant's workflow codified in `.agents/skills/brandon-product-workflow/SKILL.md`:

1. **Work from `TASTE.md` and `BRAND.md`**: Read `TASTE.md` and `BRAND.md` before designing or modifying UI, themes, copy, or routes.
2. **Name `Baseline` and `The Bar` First**: Establish where the screen/metric stands today (`Baseline`) and the target craft/performance bar (`The Bar`) before editing code.
3. **Agree on the Problem, Explore in Parallel, Prototype in Real Code**: Frame the problem clearly; evaluate options side by side rather than settling for the first generic draft; build working code prototypes over static mocks.
4. **Plain Foundation First, Deliberate Craft Second**: Solve the core functional and data-integrity challenge first using semantic tokens, plain-language copy, and complete state coverage (`Quiet`, `Ordinary`, and `Peak/Edge` states across guest, reader, VIP, and admin seats), then layer purposeful motion or thematic craft.
5. **Make -> Look -> Make It Better**: Never treat "it compiles" as finished. Inspect real rendered desktop and mobile views (using synthetic/fixture data for experiments), reject anything on the `TASTE.md` anti-slop ban list, run the relevant test suites (`npm run test:quality`, `npm run test:security`, `npm run test:admin`), and iterate until the result clears `The Bar`.
