/**
 * Canonical FAQ content for the MommyScans (`vnrscans.com`) landing page.
 *
 * Kept in a framework-free module so BOTH the client editorial FAQ component
 * and server components (`FAQPage` JSON-LD structured data in `src/app/page.tsx`)
 * import the exact same source of truth.
 */

export type FaqCategoryId =
  | "reading"
  | "tracking"
  | "progression"
  | "creators";

export interface FaqItem {
  question: string;
  answer: string;
  category: FaqCategoryId;
  cta?: {
    label: string;
    href: string;
  };
}

export const FAQ_CATEGORIES: ReadonlyArray<{
  id: "all" | FaqCategoryId;
  label: string;
}> = [
  { id: "all", label: "All Questions" },
  { id: "reading", label: "Reading & Formats" },
  { id: "tracking", label: "Library & Themes" },
  { id: "progression", label: "Cultivation & Regalia" },
  { id: "creators", label: "Creators & Policy" },
];

export const MOMMYSCANS_FAQ_ITEMS: FaqItem[] = [
  {
    category: "reading",
    question: "Is MommyScans free to read without a subscription?",
    answer:
      "Yes. Every published manhwa, manga, manhua, and light novel chapter in our catalog is free to read—even without creating an account. Optional VIP memberships ($1–$4/month) exist strictly for readers who want to support faster releases, unlock supporter regalia sets, and download offline chapter archives.",
    cta: { label: "Open Reader Home", href: "/home" },
  },
  {
    category: "reading",
    question: "What is the difference between manhwa, manga, and manhua on this site?",
    answer:
      "Manhwa are full-color Korean vertical webtoons designed for continuous scrolling. Manga are Japanese comics traditionally read page-by-page (right-to-left or left-to-right), and manhua are full-color Chinese serialized comics often rooted in martial arts and xianxia cultivation. Our reader adapts automatically between seamless vertical strips and paginated spreads.",
    cta: { label: "Browse Full Catalog", href: "/browse" },
  },
  {
    category: "reading",
    question: "How does the zero-shift chapter reader work on mobile and desktop?",
    answer:
      "Each chapter reserves exact panel dimensions before images arrive so pages never jump while loading. You can switch between Vertical, LTR Paged, and RTL Paged modes mid-chapter without losing your logical page, adjust container width or canvas backdrop, and toggle Focus Mode to hide all UI chrome while reading.",
    cta: { label: "Explore Latest Releases", href: "/home" },
  },
  {
    category: "tracking",
    question: "How do bookmarks, reading history, and Continue Reading sync?",
    answer:
      "Guest reading positions save automatically in your browser so you never lose your spot. When signed in, your last-read panel, library statuses (Reading, Planned, Completed, Paused, Dropped), favorites, and release notifications sync across phone, tablet, and desktop.",
    cta: { label: "Open Personal Library", href: "/library" },
  },
  {
    category: "tracking",
    question: "Can I customize the site's color theme and novel typography?",
    answer:
      "Yes. MommyScans ships 19 WCAG-verified themes—including Obsidian, Midnight OLED, Paper Light, Manga Sepia, Murim Jade, Tokyo Night, Nord Frost, and seasonal Winter editions—each paired with its own self-hosted display typography. Light novel chapters also include independent font family, size, and line-height controls.",
    cta: { label: "Appearance Settings", href: "/settings?tab=appearance" },
  },
  {
    category: "progression",
    question: "How do Spiritual Qi, the 10 Cultivation Realms, and verified chapters work?",
    answer:
      "Authenticated readers earn Spiritual Qi from verified unique chapter completions (validated via server-side reading checkpoints rather than page refreshes). Gathering Qi and meeting breakthrough milestones advances your profile across 10 Cultivation Realms—from Qi Gathering up to Celestial Sovereign.",
    cta: { label: "View Cultivation Path", href: "/cultivation" },
  },
  {
    category: "progression",
    question: "How do I unlock avatar frames, 24K nameplates, and seasonal collectibles?",
    answer:
      "Cosmetic 8-piece sets—covering avatar halos, ornate profile frames, metallic nameplates, lettering styles, tags, titles, seals, and reveal effects—are earned through realm breakthroughs, long-term reading achievements, seasonal leaderboard podiums, limited events, or active VIP tiers.",
    cta: { label: "Visit Collector's Gallery", href: "/collections" },
  },
  {
    category: "progression",
    question: "What perks are included in Supporter, Empress, and Royal Founder VIP?",
    answer:
      "VIP tiers support hosting and translation workflows while granting ad-free browsing, batch offline chapter downloads, animated avatar/banner support, and tier-exclusive regalia collections (Jade Insignia, Crimson Regent, and Sovereign of the Archive). VIP never grants competitive leaderboard points or fabricated reading ranks.",
    cta: { label: "Compare VIP Tiers", href: "/vip" },
  },
  {
    category: "creators",
    question: "Can I request a new series or publish independent creator work?",
    answer:
      "Yes. Readers can submit series requests directly through our Request a Series board, and independent authors or scanlation teams can reach out via our Contact page to coordinate authorized hosting and creator attribution.",
    cta: { label: "Request a Series", href: "/request-series" },
  },
  {
    category: "creators",
    question: "How do copyright holders submit a DMCA takedown notice?",
    answer:
      "We respect intellectual property rights and respond promptly to verified notices. Rights holders or authorized agents can submit an itemized takedown request through our dedicated DMCA page, and our moderation team reviews verified submissions within 5 business days.",
    cta: { label: "Read DMCA Policy", href: "/dmca" },
  },
];
