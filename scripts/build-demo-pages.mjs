import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const COVERS_DIR = path.join(ROOT, "public", "demo-catalog", "covers");
const BANNERS_DIR = path.join(ROOT, "public", "demo-catalog", "banners");
const PAGES_DIR = path.join(ROOT, "public", "demo-catalog", "pages");

fs.mkdirSync(PAGES_DIR, { recursive: true });

const SERIES = [
  {
    slug: "solo-leveling",
    title: "Solo Leveling",
    genre: "Action • Fantasy • System",
    cover: "solo-leveling.jpg",
    banner: "solo-leveling.jpg",
    accent: "#a855f7",
    accentSoft: "#c084fc",
    bg: "#090612",
    chapters: [
      { num: 1, title: "The Weakest Hunter", line: "In a world of gates and hunters, even an E-rank has a reason to keep stepping forward." },
      { num: 2, title: "The Double Dungeon", line: "Behind a stone door where no one expected a second floor, the rules changed." },
      { num: 3, title: "Commandments of the Altar", line: "Three laws carved in granite demanded something far heavier than strength." },
      { num: 4, title: "The Secret Quest", line: "A glowing window appeared before him alone: You have become a Player." },
      { num: 5, title: "First Awakening", line: "Only one hunter can level up—and the penalty zone leaves no room for hesitation." },
    ],
  },
  {
    slug: "omniscient-reader",
    title: "Omniscient Reader",
    genre: "Action • Adventure • Fantasy",
    cover: "omniscient-reader.jpg",
    banner: "omniscient-reader.jpg",
    accent: "#38bdf8",
    accentSoft: "#7dd3fc",
    bg: "#060b14",
    chapters: [
      { num: 1, title: "Three Ways to Survive", line: "Ten years, one reader, and an epilogue that arrived ten minutes before reality broke." },
      { num: 2, title: "The Prologue Begins", line: "Subway car 3807 stopped between stations, and the sky filled with constellations." },
      { num: 3, title: "Main Scenario #1", line: "Knowing every chapter ahead never meant staying calm when the clock started." },
      { num: 4, title: "The Fourth Wall", line: "Between the protagonist and the reader stood a line no sponsor had predicted." },
      { num: 5, title: "Han River Crossing", line: "Rewriting the worst ending meant saving the characters the story forgot." },
    ],
  },
  {
    slug: "tower-of-god",
    title: "Tower of God",
    genre: "Action • Adventure • Mystery",
    cover: "tower-of-god.jpg",
    banner: "tower-of-god.jpg",
    accent: "#f59e0b",
    accentSoft: "#fcd34d",
    bg: "#0a0d16",
    chapters: [
      { num: 1, title: "Headon's Floor", line: "What do you desire? Money, power, revenge—everything waits at the top of the Tower." },
      { num: 2, title: "The Black March", line: "A steel eel, an impossible test, and a needle that rarely answers anyone." },
      { num: 3, title: "Evankhell's Hell", line: "Four hundred regulars entered the clearing; only two hundred would leave." },
      { num: 4, title: "The Crown Game", line: "Alliances shifted faster than the mist over the second floor arena." },
      { num: 5, title: "The Door Opens", line: "An irregular enters only when the Tower itself decides it needs a change." },
    ],
  },
  {
    slug: "the-greatest-estate-developer",
    title: "The Greatest Estate Developer",
    genre: "Comedy • Fantasy • Adventure",
    cover: "the-greatest-estate-developer.png",
    banner: "the-greatest-estate-developer.jpg",
    accent: "#eab308",
    accentSoft: "#fde047",
    bg: "#100c05",
    chapters: [
      { num: 1, title: "Civil Engineering in Another World", line: "Waking up as a broke noble heir was bad—inheriting the family debt was worse." },
      { num: 2, title: "Blueprint for Survival", line: "Before swinging a sword, build a drainage trench and a proper heating floor." },
      { num: 3, title: "The Knight's Objection", line: "Every shovel swing looked suspicious until the tax ledger flipped into the green." },
      { num: 4, title: "Contract Terms", line: "Monsters, nobles, and spirits all learned to read the fine print before signing." },
      { num: 5, title: "Frontera's First Boom", line: "A peaceful retirement requires one small miracle: absurd amounts of gold." },
    ],
  },
  {
    slug: "return-of-the-blossoming-blade",
    title: "Return of the Blossoming Blade",
    genre: "Action • Martial Arts • Comedy",
    cover: "return-of-the-blossoming-blade.png",
    banner: "return-of-the-blossoming-blade.jpg",
    accent: "#ec4899",
    accentSoft: "#f9a8d4",
    bg: "#12060e",
    chapters: [
      { num: 1, title: "A Hundred Years Later", line: "Mount Hua's finest sword closed his eyes on the summit—and woke up as a beggar." },
      { num: 2, title: "The Ruined Sect", line: "No silver in the treasury, weeds in the yard, and debtors at the front gate." },
      { num: 3, title: "Rebuilding the Foundation", line: "Before blooming again, every disciple had to survive ten thousand basic swings." },
      { num: 4, title: "Plum Blossom Wind", line: "Legends never really vanish; they just wait for someone loud enough to drag them back." },
      { num: 5, title: "Name of Mount Hua", line: "Spring arrived on the mountain ridge with a sharp edge and an invoice." },
    ],
  },
];

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text, maxChars = 34) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) lines.push(current.trim());
      current = w;
    } else {
      current = (current + " " + w).trim();
    }
  }
  if (current) lines.push(current.trim());
  return lines;
}

async function buildPages() {
  for (const s of SERIES) {
    const coverPath = path.join(COVERS_DIR, s.cover);
    const bannerPath = path.join(BANNERS_DIR, s.banner);

    // Page 2: Crisp full-bleed official artwork vertical poster showcase
    await sharp(coverPath)
      .resize(800, 1200, { fit: "cover", position: "attention" })
      .modulate({ brightness: 1.03, saturation: 1.06 })
      .sharpen()
      .jpeg({ quality: 88, mozjpeg: true })
      .toFile(path.join(PAGES_DIR, `${s.slug}-panel-1.jpg`));

    // Page 3: Dual-frame widescreen official banner + dramatic close-up strip
    const topBanner = await sharp(bannerPath)
      .resize(760, 440, { fit: "cover", position: "attention" })
      .modulate({ brightness: 1.04, saturation: 1.08 })
      .toBuffer();

    const bottomDetail = await sharp(coverPath)
      .resize(760, 680, { fit: "cover", position: "top" })
      .modulate({ brightness: 1.02, saturation: 1.08 })
      .toBuffer();

    const dividerSvg = Buffer.from(
      `<svg width="800" height="1220" xmlns="http://www.w3.org/2000/svg">
        <rect x="20" y="486" width="760" height="2" fill="${s.accent}" fill-opacity="0.75"/>
        <text x="400" y="508" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" letter-spacing="4">${escapeXml(s.title.toUpperCase())} • PREVIEW ARTWORK</text>
      </svg>`
    );

    await sharp({
      create: {
        width: 800,
        height: 1220,
        channels: 3,
        background: { r: 7, g: 7, b: 12 },
      },
    })
      .composite([
        { input: topBanner, left: 20, top: 28 },
        { input: dividerSvg, left: 0, top: 0 },
        { input: bottomDetail, left: 20, top: 522 },
      ])
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(path.join(PAGES_DIR, `${s.slug}-panel-2.jpg`));

    for (const ch of s.chapters) {
      const chNum = ch.num;
      const titleLines = wrapText(ch.title, 22);
      const quoteLines = wrapText(ch.line, 38);

      const bannerBg = await sharp(bannerPath)
        .resize(800, 1180, { fit: "cover", position: "attention" })
        .blur(8)
        .modulate({ brightness: 0.34, saturation: 1.12 })
        .toBuffer();

      const bannerOverlaySvg = `
<svg width="800" height="1180" viewBox="0 0 800 1180" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${s.bg}" stop-opacity="0.72"/>
      <stop offset="45%" stop-color="${s.bg}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${s.bg}" stop-opacity="0.96"/>
    </linearGradient>
    <linearGradient id="accentBar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${s.accent}"/>
      <stop offset="100%" stop-color="${s.accentSoft}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1180" fill="url(#fade)"/>
  <rect x="44" y="44" width="712" height="1092" rx="22" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="2"/>
  <rect x="76" y="100" width="84" height="5" rx="3" fill="url(#accentBar)"/>
  <text x="76" y="148" fill="${s.accentSoft}" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="4">PREVIEW CHAPTER • ${escapeXml(s.genre.toUpperCase())}</text>
  <text x="76" y="218" fill="rgba(255,255,255,0.92)" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="800" letter-spacing="1">${escapeXml(s.title.toUpperCase())}</text>

  <text x="76" y="540" fill="${s.accentSoft}" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="800" letter-spacing="6">CHAPTER ${String(chNum).padStart(2, "0")}</text>
  ${titleLines
    .map(
      (line, i) =>
        `<text x="76" y="${618 + i * 74}" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="58" font-weight="800">${escapeXml(line)}</text>`
    )
    .join("")}

  <rect x="76" y="${660 + titleLines.length * 74}" width="180" height="4" rx="2" fill="url(#accentBar)"/>
  ${quoteLines
    .map(
      (line, i) =>
        `<text x="76" y="${726 + titleLines.length * 74 + i * 42}" fill="rgba(240,240,250,0.92)" font-family="Georgia, serif" font-style="italic" font-size="27">${escapeXml(line)}</text>`
    )
    .join("")}

  <text x="76" y="1076" fill="rgba(255,255,255,0.62)" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="2">SCROLL TO READ  ↓</text>
  <text x="724" y="1076" text-anchor="end" fill="rgba(255,255,255,0.48)" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="600">PAGE 01 / 04</text>
</svg>`;

      await sharp(bannerBg)
        .composite([{ input: Buffer.from(bannerOverlaySvg), top: 0, left: 0 }])
        .jpeg({ quality: 86, mozjpeg: true })
        .toFile(path.join(PAGES_DIR, `${s.slug}-ch${chNum}-banner.jpg`));

      const nextLabel =
        chNum < 5
          ? `CONTINUE TO CHAPTER ${String(chNum + 1).padStart(2, "0")}`
          : "END OF SAMPLE PREVIEW";
      const nextSub =
        chNum < 5
          ? "Tap Next Chapter below to continue the sample sequence."
          : "Upload your group's own scans inside /admin/series anytime.";

      const outroSvg = `
<svg width="800" height="900" viewBox="0 0 800 900" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07070c"/>
      <stop offset="100%" stop-color="${s.bg}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="46%">
      <stop offset="0%" stop-color="${s.accent}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${s.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="900" fill="url(#bg)"/>
  <rect width="800" height="900" fill="url(#glow)"/>
  <rect x="44" y="44" width="712" height="812" rx="22" fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>

  <text x="400" y="185" text-anchor="middle" fill="${s.accentSoft}" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="5">END OF CHAPTER ${String(chNum).padStart(2, "0")}</text>
  <text x="400" y="252" text-anchor="middle" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="800">${escapeXml(s.title)}</text>
  <line x1="280" y1="300" x2="520" y2="300" stroke="${s.accent}" stroke-width="3" stroke-opacity="0.85"/>

  <rect x="120" y="362" width="560" height="170" rx="18" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.14)"/>
  <text x="400" y="422" text-anchor="middle" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="800" letter-spacing="1">${escapeXml(nextLabel)}</text>
  <text x="400" y="470" text-anchor="middle" fill="rgba(220,220,235,0.78)" font-family="Arial, Helvetica, sans-serif" font-size="18">${escapeXml(nextSub)}</text>

  <text x="400" y="646" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700" letter-spacing="3">TEMPLATE PREVIEW NOTICE</text>
  <text x="400" y="688" text-anchor="middle" fill="rgba(255,255,255,0.44)" font-family="Arial, Helvetica, sans-serif" font-size="16">Before launching publicly, remove sample titles with</text>
  <text x="400" y="720" text-anchor="middle" fill="${s.accentSoft}" font-family="Courier New, monospace" font-size="17" font-weight="700">npm run seed:demo:clear</text>
  <text x="400" y="800" text-anchor="middle" fill="rgba(255,255,255,0.45)" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700" letter-spacing="2">PAGE 04 / 04</text>
</svg>`;

      await sharp(Buffer.from(outroSvg))
        .jpeg({ quality: 86, mozjpeg: true })
        .toFile(path.join(PAGES_DIR, `${s.slug}-ch${chNum}-outro.jpg`));
    }
  }

  console.log(`Built ${fs.readdirSync(PAGES_DIR).length} preview chapter pages from official covers & banners.`);
}

buildPages().catch((err) => {
  console.error(err);
  process.exit(1);
});
