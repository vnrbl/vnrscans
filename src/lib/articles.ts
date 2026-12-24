/**
 * MommyScans — Editorial Reading Journal & Curated Series Guides.
 *
 * Every series recommendation links directly to an active title in our live
 * MommyScans catalog with self-hosted /media/covers/* artwork.
 */

export interface SeriesRecommendation {
  title: string;
  slug: string;
  coverUrl: string;
  format?: "Manhwa" | "Manhua" | "Manga";
  rating?: number | string;
  chapterCount?: number;
  genres: string[];
  status?: string;
  plot: string;
  whyRead: string;
}

export interface ArticleCallout {
  title?: string;
  text: string;
  type?: "tip" | "info" | "highlight";
}

export interface ArticleSection {
  heading: string;
  paragraphs: string[];
  list?: string[];
  callout?: ArticleCallout;
  seriesList?: SeriesRecommendation[];
}

export type ArticleCategory =
  | "Best Lists & Recs"
  | "Beginner Guides"
  | "Platform & Features"
  | "Lore & Culture";

export interface Article {
  slug: string;
  title: string;
  /** SEO <title> / og:title */
  seoTitle: string;
  description: string;
  keywords: string[];
  /** Short standfirst shown under the H1 */
  excerpt: string;
  /** ISO date for Article JSON-LD + sitemap lastmod */
  datePublished: string;
  dateModified?: string;
  readingMinutes: number;
  category: ArticleCategory;
  tags: string[];
  /** Optional backward compatibility */
  targets?: string[];
  /** Brief bullet points at a glance for comfortable reading */
  takeaways?: string[];
  sections: ArticleSection[];
  faq?: { question: string; answer: string }[];
}

const SITE = "https://www.vnrscans.com";

export function articleUrl(slug: string) {
  return `${SITE}/articles/${slug}`;
}

export const ARTICLE_CATEGORIES: ArticleCategory[] = [
  "Best Lists & Recs",
  "Beginner Guides",
  "Platform & Features",
  "Lore & Culture",
];

export const ARTICLES: Article[] = [
  {
    slug: "best-action-manhwa-2026",
    title: "Best Action & Tower-Climb Manhwa in the MommyScans Archive",
    seoTitle: "Best Action Manhwa 2026 — Top Series Ranked with Covers & Synopses | MommyScans",
    description:
      "Read the highest-stakes action, dungeon, and tower-climb manhwa in the MommyScans archive: Solo Leveling, Omniscient Reader, Pick Me Up, SSS-Class Revival Hunter, and Eleceed.",
    keywords: [
      "best action manhwa 2026",
      "solo leveling manhwa",
      "omniscient reader webtoon",
      "pick me up infinite gacha",
      "sss class revival hunter",
      "eleceed manhwa",
      "tower climb manhwa",
    ],
    excerpt:
      "From shadow monarchs and constellation survival scenarios to ruthless 1-star gacha towers, these five action manhwa set the standard for vertical combat choreography.",
    datePublished: "2026-12-18",
    dateModified: "2026-12-24",
    readingMinutes: 6,
    category: "Best Lists & Recs",
    tags: ["Action Manhwa", "Tower & Dungeon", "Archive Picks"],
    takeaways: [
      "Vertical webtoon framing turns tall sword slashes, dungeon drops, and lightning speedlines into seamless cinematic motion.",
      "Solo Leveling offers a complete front-to-back power progression arc ready to binge without waiting on cliffhangers.",
      "Omniscient Reader, Pick Me Up, and SSS-Class Revival Hunter subvert standard system rules with tactical wit and emotional weight.",
      "Every series below is hosted in our live archive with pre-reserved panel dimensions and automatic chapter progress sync.",
    ],
    sections: [
      {
        heading: "Why Vertical Action Manhwa Hits Differently",
        paragraphs: [
          "Traditional page-turn comics compress fight choreography into tight rectangular grids. Vertical manhwa flips the camera ninety degrees: a single downward scroll can follow a spear plunge across three stories of stone or reveal a boss chamber towering above a lone hunter.",
          "We selected five standout action series from our live catalog that pair sharp visual storytelling with genuinely memorable protagonists.",
        ],
        callout: {
          type: "tip",
          title: "Reader Setup Recommendation",
          text: "Open Reader Settings inside any chapter and set Reading Mode to Webtoon with Page Gap at 0px so double-height action spreads connect seamlessly.",
        },
      },
      {
        heading: "Five Essential Action Manhwa to Start Tonight",
        paragraphs: [
          "Each title below links straight to its MommyScans series page with its latest 20 high-resolution chapters ready to read.",
        ],
        seriesList: [
          {
            title: "Solo Leveling",
            slug: "solo-leveling",
            coverUrl: "/media/covers/solo-leveling.jpg",
            format: "Manhwa",
            status: "Completed",
            chapterCount: 20,
            genres: ["Action", "Fantasy", "Dungeon"],
            plot: "In a world where awakened hunters enter monster-filled gates to protect humanity, E-rank porter Seong Jin-U barely survives a hidden double dungeon—and wakes up bound to a secret leveling program only he can see.",
            whyRead:
              "Iconic shadow-army summons, razor-crisp choreography, and a decisive completed story arc that defined modern dungeon manhwa.",
          },
          {
            title: "Omniscient Reader",
            slug: "omniscient-reader",
            coverUrl: "/media/covers/omniscient-reader.jpg",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Action", "Apocalypse", "Psychological"],
            plot: "Office worker Kim Dok-Ja spent ten years as the sole reader of an obscure 3,149-chapter web novel. On his subway ride home, Seoul fractures into that exact story's deadly Star Stream scenarios.",
            whyRead:
              "Brilliant meta-narrative twists where knowledge of future arcs becomes a sharper weapon than raw stats.",
          },
          {
            title: "Pick Me Up",
            slug: "pick-me-up",
            coverUrl: "/media/covers/pick-me-up.jpg",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Action", "Strategy", "Survival"],
            plot: "Fifth-ranked master player Seojin Han gets pulled inside his own brutal mobile gacha game—not as the commander, but as a disposable 1-star summon under a clueless novice master where death is permanent.",
            whyRead:
              "Relentless tactical tension: every floor clear feels earned because no party member has plot armor.",
          },
          {
            title: "SSS-Class Revival Hunter",
            slug: "sss-class-revival-hunter",
            coverUrl: "/media/covers/sss-class-revival-hunter.jpg",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Action", "Tower Climb", "Drama"],
            plot: "Lowly hunter Gong-Ja Kim unlocks a skill that copies one ability from whoever kills him—and accidentally steals a 24-hour death-rewind clock from the Tower's deadliest ranker.",
            whyRead:
              "Starts like a clever time-loop revenge story and evolves into some of the most moving character arcs in Korean webtoons.",
          },
          {
            title: "Eleceed",
            slug: "eleceed",
            coverUrl: "/media/covers/eleceed.jpg",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Action", "Supernatural", "Comedy"],
            plot: "Kind-hearted teenager Ji-U hides lightning-fast reflexes until he rescues a battered, chubby stray cat—who happens to be Kayden, the most feared rogue awakener alive.",
            whyRead:
              "Balances kinetic super-speed duels with effortless humor and one of the warmest found-family casts in comics.",
          },
        ],
      },
    ],
    faq: [
      {
        question: "Which action series should I read first if I want a finished story?",
        answer:
          "Start with Solo Leveling or The Greatest Estate Developer—both are marked Completed in our catalog so you can read their climactic chapters right away.",
      },
      {
        question: "Do chapter reads save automatically across desktop and phone?",
        answer:
          "Yes. When signed in, your exact reading progress syncs to your MommyScans account and counts toward verified reader leaderboards and achievements.",
      },
    ],
  },

  {
    slug: "cultivation-manhwa-starter-guide",
    title: "Murim & Cultivation Guide: Sects, Realms & Five Essential Series",
    seoTitle: "Murim & Cultivation Starter Guide — Best Martial Arts Series | MommyScans",
    description:
      "Decode Murim sects, Dantian realms, and demonic orthodoxy—then jump straight into Return of the Blossoming Blade, Nano Machine, I Am the Fated Villain, Magic Emperor, and Top Tier Providence.",
    keywords: [
      "cultivation manhwa starter guide",
      "murim manhwa explained",
      "return of the blossoming blade",
      "nano machine manhwa",
      "i am the fated villain",
      "magic emperor manhua",
      "top tier providence",
    ],
    excerpt:
      "Mount Hua plum-blossom swordplay, future nanotech inside demonic academies, and ruthless immortal schemers: here is how Murim and Xianxia worlds work and where to begin.",
    datePublished: "2026-12-19",
    dateModified: "2026-12-24",
    readingMinutes: 7,
    category: "Beginner Guides",
    tags: ["Murim", "Cultivation", "Martial Arts", "Manhua & Manhwa"],
    takeaways: [
      "Korean Murim stories focus on rival martial sects, swordsmanship lineages, and grounded internal energy.",
      "Chinese Xianxia manhua scale higher into immortal realms, alchemy, destiny theft, and multi-world ascension.",
      "Return of the Blossoming Blade and Nano Machine are the cleanest entry points for readers new to martial-arts terminology.",
      "Pair Murim reading sessions with our Murim Jade or Manga Sepia theme for warm contrast over ink brushwork.",
    ],
    sections: [
      {
        heading: "Six Core Terms Every Martial Reader Meets",
        paragraphs: [
          "Murim and cultivation comics share a classic vocabulary rooted in wuxia and Taoist folklore. Knowing six foundational ideas unlocks almost every sect rivalry and power breakthrough:",
        ],
        list: [
          "Internal Qi: Refined breath and vitality circulated through meridians to amplify speed, blade aura, and longevity.",
          "Dantian: The core reservoir below the navel where a martial artist stores and condenses spiritual energy.",
          "Orthodox vs. Unorthodox vs. Demonic Cult: The three classic political blocs constantly vying for supremacy over the Central Plains.",
          "Realm Breakthrough: Crossing a major cultivation bottleneck—often defended by inner-demon trials or heavenly lightning.",
          "Sword Intent / Plum Blossom Aura: Manifesting one's martial philosophy visibly through weapon technique.",
          "Son of Fate: In villain-protagonist manhua, the luck-blessed hero whom cunning schemers like Gu Changge systematically outmaneuver.",
        ],
      },
      {
        heading: "Five Standout Murim & Cultivation Titles in Our Catalog",
        paragraphs: [
          "We picked two Korean Murim powerhouses and three fan-favorite Chinese cultivation manhua from the MommyScans library:",
        ],
        seriesList: [
          {
            title: "Return of the Blossoming Blade",
            slug: "return-of-the-blossoming-blade",
            coverUrl: "/media/covers/return-of-the-blossoming-blade.png",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Murim", "Action", "Comedy"],
            plot: "Cheong-Myeong, the Plum Blossom Sword Saint who died slaying the Heavenly Demon, awakens a century later in a beggar's body—only to discover his beloved Mount Hua Sect is broke and forgotten.",
            whyRead:
              "Hilarious gremlin energy balanced against breathtaking plum-blossom sword art and genuine reverence for fallen comrades.",
          },
          {
            title: "Nano Machine",
            slug: "nano-machine",
            coverUrl: "/media/covers/nano-machine.jpg",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Murim", "Sci-Fi", "Martial Arts"],
            plot: "Scorned illegitimate heir Cheon Yeo-Un survives an assassination attempt when a descendant from the distant future injects a seventh-generation nanomachine AI directly into his bloodstream.",
            whyRead:
              "Fuses cold sci-fi combat analysis with brutal Demonic Cult succession politics.",
          },
          {
            title: "I Am the Fated Villain",
            slug: "i-am-the-fated-villain",
            coverUrl: "/media/covers/i-am-the-fated-villain.jpg",
            format: "Manhua",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Cultivation", "Villain Lead", "Fantasy"],
            plot: "Transmigrated into an ancient cultivation realm as righteous prodigy Gu Changge, he must quietly drain the golden luck of 'Chosen Ones' while keeping his spotless saintly reputation intact.",
            whyRead:
              "Lavish painted artwork and an unapologetically cunning villain protagonist who wins ten moves ahead.",
          },
          {
            title: "Magic Emperor",
            slug: "magic-emperor",
            coverUrl: "/media/covers/magic-emperor.jpg",
            format: "Manhua",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Cultivation", "Action", "Strategy"],
            plot: "Betrayed for an ancient demonic scripture, Demonic Emperor Zhuo Yifan awakens inside the frail body of a disgraced clan steward bound by a heart-curse to rebuild a collapsing household.",
            whyRead:
              "High-stakes political mind games where ruthless alchemy and formation traps beat brute strength.",
          },
          {
            title: "Top Tier Providence",
            slug: "top-tier-providence",
            coverUrl: "/media/covers/top-tier-providence.jpg",
            format: "Manhua",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Cultivation", "Comedy", "Simulation"],
            plot: "Blessed with a lifespan-and-luck simulation interface, Han Jue refuses to leave his quiet mountain cave—quietly cultivating for centuries until he can obliterate any threat in a single strike.",
            whyRead:
              "A refreshing parody of reckless cultivation tropes that rewards patience, stealth, and deadpan comedic timing.",
          },
        ],
      },
    ],
    faq: [
      {
        question: "What is the difference between Murim and Xianxia?",
        answer:
          "Murim stories stay grounded in martial-arts sects, sword techniques, and imperial politics, whereas Xianxia expands into immortal realms, flying artifacts, and cosmic tribulations.",
      },
    ],
  },

  {
    slug: "best-manga-to-read-2026",
    title: "Five Modern Manga Masterpieces in the MommyScans Archive",
    seoTitle: "Best Manga to Read in 2026 — Frieren, Chainsaw Man, Dandadan & More | MommyScans",
    description:
      "Explore five critically acclaimed Japanese manga available on MommyScans: Frieren: Beyond Journey's End, Chainsaw Man, Sakamoto Days, Dandadan, and Kagurabachi.",
    keywords: [
      "best manga 2026",
      "frieren beyond journeys end manga",
      "chainsaw man manga",
      "sakamoto days manga",
      "dandadan manga",
      "kagurabachi manga",
    ],
    excerpt:
      "Whether you crave quiet elven nostalgia, convenience-store assassin choreography, or enchanted katana vengeance, our Japanese manga shelf delivers pure pen-and-ink craft.",
    datePublished: "2026-12-22",
    dateModified: "2026-12-24",
    readingMinutes: 6,
    category: "Best Lists & Recs",
    tags: ["Manga", "Black & White Ink", "Paginated Reader"],
    takeaways: [
      "Switch to Paginated Single or Spread layout in the reader HUD when reading Japanese manga for authentic panel composition.",
      "Paper Light and Manga Sepia themes frame monochrome manga linework cleanly without tinting the original artwork.",
      "Sakamoto Days and Kagurabachi showcase some of the sharpest double-page action framing in modern shonen.",
    ],
    sections: [
      {
        heading: "Monochrome Linework Built for Paginated Reading",
        paragraphs: [
          "Unlike color vertical webtoons, Japanese manga is composed around page-turn rhythm, negative space, and crisp ink hatching. On MommyScans, you can toggle any manga chapter into Paginated RTL mode while preserving original black-and-white contrast.",
        ],
        seriesList: [
          {
            title: "Frieren: Beyond Journey's End",
            slug: "frieren-beyond-journeys-end",
            coverUrl: "/media/covers/frieren-beyond-journeys-end.jpg",
            format: "Manga",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Fantasy", "Adventure", "Drama"],
            plot: "Decades after her ten-year quest to defeat the Demon King ends, near-immortal elf mage Frieren retraces her footsteps with a new apprentice to finally understand the fleeting human friends she outlived.",
            whyRead:
              "Quietly devastating fantasy storytelling about memory, grief, and small everyday spells.",
          },
          {
            title: "Chainsaw Man",
            slug: "chainsaw-man",
            coverUrl: "/media/covers/chainsaw-man.png",
            format: "Manga",
            status: "Completed",
            chapterCount: 20,
            genres: ["Action", "Dark Fantasy", "Horror"],
            plot: "Debt-ridden teenager Denji merges with his chainsaw-devil dog Pochita and gets recruited into Public Safety's experimental devil-hunting squad.",
            whyRead:
              "Unpredictable film-cut panel pacing that swings between grindhouse chaos and quiet heartbreak in two pages flat.",
          },
          {
            title: "Sakamoto Days",
            slug: "sakamoto-days",
            coverUrl: "/media/covers/sakamoto-days.jpg",
            format: "Manga",
            status: "Completed",
            chapterCount: 20,
            genres: ["Action", "Comedy"],
            plot: "Legendary hitman Taro Sakamoto gave up the underworld for marriage, fatherhood, and a neighborhood convenience store—until a billion-yen bounty drags every assassin in Japan down his snacks aisle.",
            whyRead:
              "Jackie Chan-level environmental fight choreography drawn with effortless spatial clarity.",
          },
          {
            title: "Dandadan",
            slug: "dandadan",
            coverUrl: "/media/covers/dandadan.jpg",
            format: "Manga",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Supernatural", "Sci-Fi", "Action"],
            plot: "Spirit-believer Momo Ayase and UFO-obsessed 'Okarun' dare each other to visit haunted hotspots on the same night—and discover both ghosts and aliens are violently real.",
            whyRead:
              "Jaw-dropping double-page spreads, chaotic paranormal creatures, and genuine teenage chemistry.",
          },
          {
            title: "Kagurabachi",
            slug: "kagurabachi",
            coverUrl: "/media/covers/kagurabachi.png",
            format: "Manga",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Action", "Swordplay", "Supernatural"],
            plot: "Trained under his famed swordsmith father, young Chihiro Rokuhira wakes every morning looking at a fresh scar—hunting the sorcerer syndicate that stole six war-ending enchanted blades.",
            whyRead:
              "Noir lighting, inked goldfish motifs, and ruthless katana showdowns from chapter one.",
          },
        ],
      },
    ],
  },

  {
    slug: "isekai-manhwa-beginners-guide",
    title: "Reincarnation, Regression & World-Building: Where to Start",
    seoTitle: "Isekai & Regression Manhwa Guide — Best Series to Read | MommyScans",
    description:
      "Understand reincarnation, time-rewind regression, and epic world-building—featuring The Greatest Estate Developer, The Beginning After the End, Tower of God, and Tales of Demons and Gods.",
    keywords: [
      "isekai manhwa beginners guide",
      "regression manhwa",
      "the greatest estate developer",
      "the beginning after the end",
      "tower of god manhwa",
      "tales of demons and gods",
    ],
    excerpt:
      "Second-chance kings, civil-engineering nobles, and time-rewound demon spiritualists: here is how reincarnation and regression stories diverge and which ones hold up.",
    datePublished: "2026-12-17",
    dateModified: "2026-12-24",
    readingMinutes: 6,
    category: "Beginner Guides",
    tags: ["Isekai", "Regression", "Fantasy", "World-Building"],
    takeaways: [
      "Reincarnation drops an experienced soul into an unfamiliar fantasy world, emphasizing discovery and second-chance relationships.",
      "Regression rewinds a hero back into their own younger body with future catastrophe memories intact.",
      "The Greatest Estate Developer turns civil engineering and contract law into pure comedic gold.",
    ],
    sections: [
      {
        heading: "Reincarnation vs. Regression vs. Tower Fantasy",
        paragraphs: [
          "While often grouped together under fantasy, each subgenre scratches a distinct narrative itch. Reincarnation focuses on rebuilding a life from infancy with hard-won wisdom; regression races against a ticking doomsday calendar; and tower fantasy builds entire civilizations floor by floor.",
        ],
        seriesList: [
          {
            title: "The Greatest Estate Developer",
            slug: "the-greatest-estate-developer",
            coverUrl: "/media/covers/the-greatest-estate-developer.png",
            format: "Manhwa",
            status: "Completed",
            chapterCount: 20,
            genres: ["Fantasy", "Comedy", "Isekai"],
            plot: "Civil-engineering student Su-Ho Kim wakes inside a fantasy novel as bankrupt minor noble Lloyd Frontera—armed only with blueprints, a shovel, and the most terrifyingly greedy grin on the continent.",
            whyRead:
              "Unmatched facial expressions, smart infrastructure world-building, and a deeply satisfying completed finale.",
          },
          {
            title: "The Beginning After the End",
            slug: "the-beginning-after-the-end",
            coverUrl: "/media/covers/the-beginning-after-the-end.webp",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Fantasy", "Reincarnation", "Action"],
            plot: "Solitary warrior-monarch King Grey is reborn as Arthur Leywin on the magic-rich continent of Dicathen, determined to protect the loving family he never knew in his first life.",
            whyRead:
              "Classic epic-fantasy progression with structured mana systems and escalating continental war arcs.",
          },
          {
            title: "Tower of God",
            slug: "tower-of-god",
            coverUrl: "/media/covers/tower-of-god.jpg",
            format: "Manhwa",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Fantasy", "Adventure", "Mystery"],
            plot: "Twenty-Fifth Bam breaches the sealed doors of a colossal mystical Tower not for wealth or godhood, but solely to reunite with Rachel, the only friend who ever brought light into his cave.",
            whyRead:
              "Vast mythological world-building where every floor introduces distinct rules, factions, and tactical team games.",
          },
          {
            title: "Tales of Demons and Gods",
            slug: "tales-of-demons-and-gods",
            coverUrl: "/media/covers/tales-of-demons-and-gods.jpg",
            format: "Manhua",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Regression", "Cultivation", "Fantasy"],
            plot: "Slain by the Sage Emperor after centuries of lonely survival, demon spiritualist Nie Li rewinds through the Temporal Demon Spirit Book back to his 13-year-old classroom in Glory City.",
            whyRead:
              "One of the foundational regression series—packed with alchemy, demon-spirit fusion, and protective city-building.",
          },
        ],
      },
    ],
  },

  {
    slug: "manga-vs-manhwa-vs-manhua",
    title: "Manga vs. Manhwa vs. Manhua: Reading Formats, Art & Layout Guide",
    seoTitle: "Manga vs Manhwa vs Manhua Explained — Formats & Reader Tips | MommyScans",
    description:
      "Compare Japanese manga, Korean manhwa, and Chinese manhua across panel direction, coloring, pacing, and how to configure MommyScans' reader for each format.",
    keywords: [
      "manga vs manhwa vs manhua",
      "difference between manga and manhwa",
      "webtoon vs manga layout",
      "martial peak manhua",
    ],
    excerpt:
      "Right-to-left monochrome tankobon spreads, full-color vertical webtoon strips, and painted cultivation realms—here is how the three East Asian comic traditions differ.",
    datePublished: "2026-12-15",
    dateModified: "2026-12-24",
    readingMinutes: 5,
    category: "Lore & Culture",
    tags: ["Manga", "Manhwa", "Manhua", "Format Comparison"],
    takeaways: [
      "Manga (Japan) is traditionally monochrome and read right-to-left in single or two-page spreads.",
      "Manhwa (South Korea) pioneered full-color vertical continuous scrolling designed around mobile screens.",
      "Manhua (China) blends digital painting with long-running martial and historical epics like Martial Peak.",
      "MommyScans lets you filter by format in one click from the Browse catalog or sidebar.",
    ],
    sections: [
      {
        heading: "Three Distinct Visual Grammars",
        paragraphs: [
          "Although readers often switch effortlessly between all three, each medium evolved for a different physical canvas. Japanese manga grew inside weekly print anthologies where screentone shading and page-turn reveals drive suspense. Korean manhwa grew native to smartphones, using whitespace between panels to pace dialogue and drop beats.",
          "Chinese manhua bridges digital illustration and serialized web novels, frequently running into hundreds or thousands of brisk chapters covering multi-plane ascension.",
        ],
        list: [
          "Japanese Manga: Best read in Paginated (RTL) mode or Comfortable 780px width on Paper Light or Midnight OLED.",
          "Korean Manhwa: Best read in Continuous Webtoon mode with 0px page gap so vertical gradients align seamlessly.",
          "Chinese Manhua: Great in Continuous Webtoon mode with Auto-Scroll Creep enabled for relaxed marathon sessions.",
        ],
        seriesList: [
          {
            title: "Martial Peak",
            slug: "martial-peak",
            coverUrl: "/media/covers/martial-peak.jpg",
            format: "Manhua",
            status: "Ongoing",
            chapterCount: 20,
            genres: ["Martial Arts", "Cultivation", "Adventure"],
            plot: "Trial disciple Yang Kai uncovers an indestructible black stone pillow containing a golden skeleton page, propelling him from High Heaven Pavilion across the Starry Sky and Three Thousand Worlds.",
            whyRead:
              "The quintessential long-form Chinese manhua epic—fast-moving realms, artifacts, and relentless upward momentum.",
          },
        ],
      },
    ],
  },

  {
    slug: "mommyscans-vs-other-manga-readers",
    title: "Inside MommyScans: Zero-Shift Reader, 18 Themes & Cloud Sync",
    seoTitle: "Inside the MommyScans Reader Engine — Zero CLS, 18 Themes & Sync",
    description:
      "A technical and design tour of what makes MommyScans fast and comfortable: pre-reserved panel dimensions, 18 WCAG-verified themes, Moment capture, and Fate Die discovery.",
    keywords: [
      "mommyscans reader features",
      "fast webtoon reader",
      "manga reader themes",
      "oled manga reader",
    ],
    excerpt:
      "No jumping panels, no blinding ad pop-ups, and no lost chapter positions. Here is how MommyScans is engineered for everyday readers on mobile and desktop.",
    datePublished: "2026-12-23",
    dateModified: "2026-12-24",
    readingMinutes: 5,
    category: "Platform & Features",
    tags: ["Reader Engine", "18 Themes", "Zero CLS", "Fate Roller"],
    takeaways: [
      "Every chapter page reserves exact width and height aspect ratios up front so panels never jump during slow network loads.",
      "18 curated themes—including Obsidian, Midnight OLED, Paper Light, Manga Sepia, Tokyo Night, Dracula, and Christmas editions—adapt typography, icons, and cursors.",
      "Independent Reader Canvas presets let you keep a light UI while reading chapters on pure OLED black (or vice versa).",
      "The 3D Fate Die rolls 1–6 and recommends that exact number of series with instant genre filters.",
    ],
    sections: [
      {
        heading: "Built Around Uninterrupted Panel Flow",
        paragraphs: [
          "Nothing ruins a dramatic cliffhanger faster than a late-loading image shifting the viewport three hundred pixels mid-sentence. MommyScans stores verified image dimensions in the database manifest so every panel slot holds its exact geometry before a single pixel downloads.",
          "Images stream in a bounded lookahead window around your current scroll position rather than hogging mobile memory with entire chapters at once.",
        ],
        callout: {
          type: "info",
          title: "Independent Canvas Background",
          text: "Even if you browse the catalog in Paper Light or Christmas Ivory, you can lock the chapter reader canvas itself to OLED Black or Warm Paper inside Appearance settings.",
        },
      },
      {
        heading: "18 Themes With Adaptive Typography, Icons & Cursors",
        paragraphs: [
          "Each theme family tunes more than surface colors: literary parchment themes pair warm serif headings with fountain-nib cursors, cyber night themes switch to crisp monospace display type and reticle pointers, and seasonal winter themes bring gentle 60fps snowfall and sculpted brass ornaments.",
        ],
      },
    ],
  },

  {
    slug: "gamified-manga-reading-platforms",
    title: "Profile Studio, Collectibles & Seasonal Events on MommyScans",
    seoTitle: "Profile Studio, Collectibles, Leaderboards & Seasonal Events | MommyScans",
    description:
      "How verified chapter completions unlock achievement badges, vector avatar halos, 24K metallic nameplates, leaderboard standings, and seasonal event rewards on MommyScans.",
    keywords: [
      "profile customization manga site",
      "avatar decorations profile frames",
      "manga reading achievements",
      "reader leaderboards",
    ],
    excerpt:
      "Earn original vector avatar halos, engraved profile frames, metallic nameplates, and prestigious reader titles through verified chapter completions and seasonal missions.",
    datePublished: "2026-12-24",
    dateModified: "2026-12-24",
    readingMinutes: 5,
    category: "Platform & Features",
    tags: ["Profile Studio", "Collectibles", "Leaderboards", "Events"],
    takeaways: [
      "All achievements and leaderboard standings derive strictly from deduplicated, server-verified chapter completions.",
      "Profile Studio supports eight equippable slots: Avatar Halos, Profile Frames, Nameplates, Name Styles, Tags, Titles, Featured Badges, and Entry Effects.",
      "Seasonal hubs like the Winter Solstice & New Year 2027 Event feature live countdowns, missions, and exclusive cosmetic sets.",
    ],
    sections: [
      {
        heading: "Hand-Crafted Digital Collectibles, Not Fake Counters",
        paragraphs: [
          "Every badge, frame, and nameplate in MommyScans' Profile Studio is an original multi-layered vector collectible designed to stay legible across comments, rankings, and public reader profiles—in both dark and light themes.",
          "Progress is never inflated by page refreshes: completing eligible chapters across distinct series and active reading days unlocks Common through Mythic milestones naturally over time.",
        ],
        list: [
          "Profile Studio (/profile): Preview any locked or owned item live on your portrait card before equipping.",
          "Collections Gallery (/collections): Browse full sets including Inkbound, Jade Archive, Astral Codex, Christmas Sovereign, and First Dawn 2027.",
          "Verified Leaderboards (/leaderboard): Track Reader, Completionist, Achievement, and Prestige standings updated from real reading history.",
        ],
      },
    ],
  },

  {
    slug: "best-free-manga-sites-compared",
    title: "What Makes a Great Webtoon & Manga Reader in 2026?",
    seoTitle: "What Makes a Great Manga & Webtoon Reader in 2026? | MommyScans",
    description:
      "Evaluate modern comic platforms across image fidelity, scroll stability, mobile ergonomics, privacy, and cross-device library management.",
    keywords: [
      "best manga reader features 2026",
      "smooth webtoon scrolling",
      "ad free manga reading experience",
      "mobile webtoon UX",
    ],
    excerpt:
      "Six practical benchmarks that separate a thoughtfully engineered comic archive from cluttered, laggy template sites.",
    datePublished: "2026-12-14",
    dateModified: "2026-12-24",
    readingMinutes: 5,
    category: "Lore & Culture",
    tags: ["UX Benchmarks", "Performance", "Mobile Reading"],
    takeaways: [
      "Native GPU compositor scrolling always outperforms heavy JavaScript scroll hijacking on 120Hz phones.",
      "True dark OLED and warm sepia modes prevent eye strain during multi-hour night sessions.",
      "Instant Ctrl+K search across series titles, genres, and reader profiles saves clicks on every visit.",
    ],
    sections: [
      {
        heading: "The Six Benchmarks That Actually Matter While Reading",
        paragraphs: [
          "Readers spend 90% of their session inside the chapter viewport. Flashy landing animations mean very little if panels stutter on mid-range phones or if tapping near the edge accidentally triggers unwanted overlays.",
        ],
        list: [
          "1. Native Scroll Fidelity: Passive touch and wheel handling so 60Hz and 120Hz screens feel immediate.",
          "2. Crisp Source Resolution: Clean WebP/PNG delivery cached at the edge without blurry recompression artifacts on dialogue bubbles.",
          "3. Collapsible HUD Controls: Width presets, chapter switcher, and progress indicators that step out of the artwork's way.",
          "4. Accurate First-Chapter Routing: 'Read Series' always opens the lowest available published chapter rather than guessing broken links.",
          "5. Structured Library States: Separate Reading, Plan to Read, Completed, On Hold, and Followed feeds.",
          "6. Accessible Contrast: WCAG AA text legibility across every theme rather than unreadable low-contrast gray text.",
        ],
      },
    ],
  },

  {
    slug: "how-to-track-manga-reading-progress",
    title: "How to Organize Your Library, Bookmarks & Reading History",
    seoTitle: "How to Track Manga & Manhwa Reading Progress Across Devices | MommyScans",
    description:
      "Keep dozens of ongoing weekly series organized using MommyScans' cloud-synced bookmarks, automatic 80% chapter completion tracking, and Top 5 profile showcase.",
    keywords: [
      "how to track manga reading progress",
      "sync manhwa bookmarks",
      "reading history tracker",
      "organize ongoing webtoons",
    ],
    excerpt:
      "Never forget which chapter you stopped on three weeks ago. Here is how automatic scroll checkpoints, library shelves, and guest-to-account sync work.",
    datePublished: "2026-12-16",
    dateModified: "2026-12-24",
    readingMinutes: 4,
    category: "Platform & Features",
    tags: ["Library Sync", "Reading History", "Bookmarks"],
    takeaways: [
      "Guest bookmarks and reading history merge automatically into your cloud account the moment you sign in.",
      "Reaching the final stretch of a chapter marks it complete and updates your Continue Reading shelf on Home.",
      "Pin up to five all-time favorites to your public profile's Top 5 Showcase.",
    ],
    sections: [
      {
        heading: "Three Layers of Effortless Progress Tracking",
        paragraphs: [
          "Following fifteen ongoing weekly manhwa at once quickly becomes chaotic without structured shelves. MommyScans separates quick automatic history from intentional library curation:",
        ],
        list: [
          "Continue Reading Rail: Automatically surfaces the exact chapter and scroll progress of series you recently opened.",
          "Followed Updates: Filters your Home feed to show fresh chapter drops strictly from series you follow.",
          "Library Lists (/library): Sort titles by status, format, or latest update and control whether your shelves are public or private in Profile Settings.",
        ],
      },
    ],
    faq: [
      {
        question: "What happens to chapters I read before creating an account?",
        answer:
          "Local guest bookmarks and reading progress are preserved in your browser and automatically merged into your database profile upon sign-in.",
      },
    ],
  },

  {
    slug: "how-to-publish-manga-online",
    title: "Creator & Request Guide: Formatting Webtoons & Suggesting Titles",
    seoTitle: "Formatting Webtoons & Requesting Series on MommyScans",
    description:
      "Best practices for slicing crisp vertical webtoon panels, preparing cover artwork, and requesting new series for the MommyScans catalog.",
    keywords: [
      "how to publish manga online",
      "webtoon panel dimensions",
      "request manhwa series",
      "indie webtoon formatting",
    ],
    excerpt:
      "From 800px vertical slice specs and 2:3 cover ratios to submitting series requests directly to our catalog team.",
    datePublished: "2026-12-12",
    dateModified: "2026-12-24",
    readingMinutes: 5,
    category: "Beginner Guides",
    tags: ["Creator Specs", "Series Requests", "Panel Formatting"],
    takeaways: [
      "Export vertical webtoon strips at 800px–1080px width in lossless or high-quality WebP to keep lettering razor sharp.",
      "Design series covers at a 2:3 portrait aspect ratio (e.g. 800×1200) with focal characters centered in the upper two-thirds.",
      "Readers and indie creators can suggest new additions anytime through our Request Series page.",
    ],
    sections: [
      {
        heading: "Recommended Asset Specifications for Crisp Delivery",
        paragraphs: [
          "Clean source exports ensure dialogue speech bubbles remain sharp on high-DPI phones and 2K desktop monitors without inflated download sizes.",
        ],
        list: [
          "Chapter Panels: 800px–1080px width, sliced cleanly along natural gutter pauses (1280px–2400px tall per slice).",
          "Portrait Cover Art: 2:3 aspect ratio (minimum 600×900px) without cluttered bottom text overlays.",
          "Spotlight Hero Backdrop: 16:9 widescreen artwork (1920×1080px) with clean focal composition on the right two-thirds.",
        ],
        callout: {
          type: "highlight",
          title: "Want a Series Added to the Catalog?",
          text: "Use the Request Series link in the Catalog menu or footer to send title suggestions directly to the MommyScans editorial queue.",
        },
      },
    ],
  },
];

export function getArticle(slug: string): Article | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function getArticlesByCategory(category?: string): Article[] {
  if (!category || category === "All") return ARTICLES;
  return ARTICLES.filter((a) => a.category === category);
}

export function articlePaths() {
  return ARTICLES.map((a) => `/articles/${a.slug}`);
}
