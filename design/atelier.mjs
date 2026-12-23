// Editable engraving masters. Run with Node 24 from the project root.
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { COSMETIC_CATALOG, RARITY_META } from "../src/lib/cosmetics/catalog.ts";
import { ACHIEVEMENT_CATALOG as achievements } from "../src/lib/achievements/catalog.ts";
const catalog=COSMETIC_CATALOG.filter(i=>!i.edition);
const dir = "public/cosmetics/svg/";
const hues = {
  lotus: [
    "#422921",
    "#be8445",
    "#ffe5a3",
    "#073d39",
    "#27a489",
    "#caffcc",
    "Lotus reliquary · pierced bronze petals and cabochon jade",
  ],
  spire: [
    "#202032",
    "#828ba5",
    "#f3f6ff",
    "#410d25",
    "#c51c44",
    "#ff96a0",
    "Lancet windows · fluted silver and garnet lacquer",
  ],
  falcon: [
    "#30202a",
    "#c48c41",
    "#fff0b2",
    "#0b0e1c",
    "#313049",
    "#9390af",
    "Falcon codex · obsidian flight feathers and a gold sunburst",
  ],
  ink: [
    "#141620",
    "#535666",
    "#fcf3de",
    "#111520",
    "#b3433b",
    "#ffd6a0",
    "Dry brush · folded vellum and vermilion chop",
  ],
  vine: [
    "#362622",
    "#b27c45",
    "#ffe9ad",
    "#0b413e",
    "#48b18c",
    "#dcffbf",
    "Ginkgo · curling tendrils and paired jade leaves",
  ],
  seal: [
    "#231627",
    "#85869b",
    "#f4e4cc",
    "#500827",
    "#be2844",
    "#ffab90",
    "Epistle · scarlet wax seal and split ribbon tails",
  ],
  moon: [
    "#20203b",
    "#929fd6",
    "#fcf6e5",
    "#261c52",
    "#7662c2",
    "#e6d4ff",
    "Lunar almanac · crescent and hanging silver chains",
  ],
  orbit: [
    "#23153c",
    "#af7ac9",
    "#ffe3ba",
    "#151745",
    "#4e73ca",
    "#81f8ff",
    "Orrery · tilted ecliptic and constellation sights",
  ],
  gate: [
    "#30182b",
    "#c28137",
    "#fff0c0",
    "#281427",
    "#9b3c45",
    "#ffca5f",
    "Eternal gate · rising sun and stepped archive keys",
  ],
  patron: [
    "#412537",
    "#b07641",
    "#ffe5a3",
    "#301d39",
    "#8e4160",
    "#ffd89a",
    "Patron seal · open book and clasp",
  ],
};
const metal = "url(#m)",
  stone = "url(#s)";
const p = (d, f = metal, s = "#170f20", w = 1) =>
  `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const l = (d, s, w = 1) => p(d, "none", s, w);
const c = (x, y, r, f, s = "none", w = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const g = (t, v) => `<g transform="${t}">${v}</g>`;
const at = (x, y, v, k = 1, r = 0) => g(`translate(${x} ${y}) rotate(${r}) scale(${k})`, v);
const pair = (v, x = 0) => v + g(`translate(${2 * x} 0) scale(-1 1)`, v);
const star = (x, y, k = 1, f = metal) =>
  at(x, y, p("M0-14 3-3 11 0 3 3 0 14-3 3-11 0-3-3Z", f, "none"), k);
const gem = (x, y, k = 1) =>
  at(
    x,
    y,
    p("M0-15 10 0 0 15-10 0Z") +
      p("M0-11 7 0 0 11-7 0Z", stone) +
      p("M0-10 0 1-6 0Z", "#fff", "none") +
      l("M0 10 0 1 6 0", "#fff7c8", 0.8),
    k,
  );
function draw(id, w, h, key, body, stretch = false) {
  const [a, b, d, e, f, hue] = hues[key];
  const gradient = (id, colors, x) =>
    `<linearGradient id="${id}" x2="${x}" y2="1">${colors.map((col, i) => `<stop offset="${Math.round((100 * i) / (colors.length - 1))}%" stop-color="${col}"/>`).join("")}</linearGradient>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${stretch ? ' preserveAspectRatio="none"' : ""}><defs>${gradient("m", [b, d, b, a, b, d, b, a, d], 0.26)}${gradient("s", [hue, f, e, f, hue, e], 0.55)}</defs><g stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
  writeFileSync(dir + id + ".svg", svg);
}
function master(key, small) {
  const [a, b, d, e, f, h] = hues[key],
    fine = (v) => (small ? "" : v);
  const petal =
    p("M0 2Q-15-9-5-23L0-32 6-22Q14-8 0 2") +
    p("M0-3Q-10-12 0-26Q10-12 0-3", stone, a) +
    fine(l("M0-25V-6M-5-18Q-7-11-2-7", h, 0.95));
  const feather =
    p("M0 1Q-28 3-48-33L-52-43Q-37-31-23-30L-5-5Z") +
    p("M-5-3Q-29-7-45-35L-26-28Z", stone, a) +
    fine(l("M-36-29-11-8M-30-26-17-20", b, 1.4));
  const leaf =
    p("M0 0Q-31-1-28-30Q-3-31 0 0Z", stone, b, 1.8) +
    fine(l("M-26-28Q-20-14-2-2M-19-19-10-18M-14-13-15-7", h, 1.4));
  const scroll = p(
    "M0 0C-12 10-36-3-30-21C-26-36-4-28-12-15C-17-8-25-17-18-20C-14-20-17-16-16-17C-9-25-28-30-26-16Q-25-5 0-7Z",
  );
  const lance =
    p("M-7 3-8-13-4-14 0-38 4-14 8-13 7 3 0 9Z") +
    p("M-4-8 0-24 4-8 0-1Z", stone) +
    fine(l("M0-36V-25M-6-10V0L0 6", d, 1.3));
  const sun = c(0, 0, 17, e, b, 2) + c(0, 0, 13, stone, d, 1) + star(0, 0, 0.83, d);
  const moon =
    p("M12-23A26 26 0 1 0 20 18Q-4 24-9 1Q-12-13 12-23Z") +
    fine(l("M-2-15Q-27 3 1 21", a, 1.4) + star(-14, 2, 0.37, d)) +
    star(6, 0, 0.72, d);
  const wax =
    p("M-17 4-20 34-7 26 0 37 7 8Z", stone) +
    p("M5 7 16 32 20 22 30 24 17 0Z", f) +
    p(
      "M-20-8Q-17-22-7-20Q5-26 14-18Q24-14 21-3Q28 11 16 16Q12 27-4 21Q-16 23-20 11Q-26 4-20-8Z",
      stone,
    ) +
    c(0, 0, 16, e, f, 2) +
    c(0, 0, 13, f, h) +
    p("M-9-6 0-2 9-6 8 4 0 9-8 4Z", metal, e) +
    l("M0-1V7", e, 1.7);
  const book =
    pair(p("M0 12-22 2-24-14-3-7 0-3Z") + p("M-3 6-19 0-20-10-3-4Z", stone)) + star(0, -13, 0.77);
  const emblems = {
    lotus: pair(at(-1, 3, petal, 0.94, -51) + at(-1, 4, petal, 0.78, -83)) + petal + gem(0, 1, 0.8),
    spire:
      pair(at(-14, 2, lance, 0.8, -13) + p("M-27-12-5-4 0 13-26-4Z", stone)) +
      at(0, 2, lance, 1.14) +
      gem(0, -1, 0.81),
    falcon:
      pair(at(-2, 3, feather, 0.6, -27) + at(-2, 2, feather, 0.72) + at(-3, 3, lance, 0.72, -24)) +
      at(0, -6, lance, 0.89) +
      gem(0, 0, 1.16),
    gate:
      pair(
        p("M-30 6V-14H-22V-23H-12V-32H0V-23H-6V-14H-15V-6H-22V6Z") +
          l("M-26 4V-10H-19V-19H-10V-27", a, 2),
      ) + sun,
    seal: wax,
    vine: pair(leaf) + at(0, 0, petal, 0.8) + gem(0, 1, 0.75),
    ink:
      p("M-24 1-7-20 29-29 5 3-8 5-21 17Z", d) +
      p("M-21 14 6-11-9 8Z", a) +
      p("M6-11 26-27 13-10Z", b) +
      p("M3-4 16-8 18 6 5 9Z", f) +
      l("M8 3V-2H13V3", d, 2),
    moon,
    orbit:
      g(
        "rotate(-32)",
        c(0, 0, 23, "none", b, 2) + g("scale(1.55 .52)", c(0, 0, 23, "none", d, 2)),
      ) +
      star(0, 0, 1.6, h) +
      gem(0, 0, 0.68),
    patron: book,
  };
  const emblem = emblems[key];
  const bezel =
    c(120, 120, 81, "none", a, small ? 8 : 6) + c(120, 120, 81, "none", metal, small ? 5 : 3);
  const ticks = (n, from, to, r) =>
    Array.from({ length: n }, (_, i) =>
      g(
        "rotate(" + (from + (i * (to - from)) / (n - 1)) + " 120 120)",
        l("M120 " + r + "v" + (i % 4 ? 3 : 6), d, 1),
      ),
    ).join("");
  const fan = pair(
    [
      [-4, 18, 0.88, -47],
      [-6, 9, 0.95, -20],
      [0, 2, 1, 8],
    ]
      .map(([x, y, k, r]) => at(x, y, feather, k, r))
      .join(""),
  );
  const sides = (v) => pair(v, 120);
  const tip = {
    lotus: petal,
    spire: lance,
    falcon: feather,
    ink: emblem,
    seal: at(0, 0, wax, 0.62),
    moon: star(0, 0),
    orbit: gem(0, 0),
    gate: at(0, 0, sun, 0.7),
    vine: leaf,
    patron: book,
  }[key];
  const trim = {
    lotus: scroll + at(-28, -8, petal, 0.8, -62),
    spire: p("M0 0-66-4-38-11-64-25-20-15-11-23Z") + p("M-4-4-30-9-45-18-14-11Z", stone),
    falcon: at(0, 0, feather, 0.88, -20) + at(-4, 0, feather, 0.62, -45),
    ink: p("M0-8-84 0-29-1-40 3 0 1Z", a) + l("M-72-6-24-12", d, 2),
    seal: p("M0-8-70-13-55-6-68 4 0 1Z", stone) + l("M-61-10-9-6", d),
    moon: l("M0-15Q-36 28-72-7M-13-5Q-40 28-68 4", b, 2) + star(-47, 5, 0.55),
    orbit: l("M0 0-22-11-40-4-72-13M0-4-54-6", h, 1.4) + star(-22, -11, 0.5) + star(-40, -4, 0.34),
    gate: p("M0 0H-60V-7H-43V-16H-20V-23H0Z") + l("M-54-4H-38V-12H-14V-18", a, 2),
    vine: scroll + at(-24, -11, leaf, 0.73, -20),
    patron: scroll,
  }[key];
  const deco = {
    ink:
      p(
        "M177 49Q125 8 67 45L83 31Q30 51 25 115L22 98Q8 179 87 208L59 192Q127 228 184 178L173 195Q224 150 195 77L199 107Q202 151 176 177A80 80 0 1 1 177 49Z",
        a,
        d,
        1.6,
      ) +
      p("M53 161Q22 108 73 57L52 71Q14 126 68 183L55 162 88 191Z", d) +
      p("M85 205Q218 192 190 69L211 109 205 103Q215 193 106 211Z", b) +
      fine(
        l("M15 119Q9 57 85 26M72 47Q132 18 177 52M205 137Q192 202 100 202", d, 1.7) +
          c(28, 51, 4, d) +
          c(16, 62, 2, b) +
          c(218, 97, 3, d),
      ) +
      c(30, 68, 6, a, d) +
      c(194, 60, 4, f) +
      at(173, 191, emblem, 1.16),
    vine:
      bezel +
      at(61, 180, scroll, 1.45, -15) +
      at(55, 176, leaf, 1.23, 4) +
      at(84, 196, leaf, 1.16, -47) +
      at(113, 203, leaf, 0.84, -75) +
      at(174, 58, scroll, 1.4, 164) +
      at(177, 60, leaf, 1.26, 185) +
      at(143, 40, leaf, 1.1, 136) +
      at(196, 93, leaf, 0.93, 223) +
      fine(
        l("M36 162Q16 104 67 55M207 92Q220 143 183 180", d, 2) +
          gem(193, 166, 0.75) +
          gem(46, 67, 0.63),
      ),
    seal:
      bezel +
      sides(
        p("M40 131 29 117 42 74 80 40 48 81Z") + l("M31 112 51 68 87 35", b, 2) + gem(53, 66, 0.79),
      ) +
      p("M40 141Q75 218 158 192L135 218 101 209 77 224 83 207Z", stone) +
      l("M51 159Q90 216 169 187", h, 1.8) +
      at(175, 184, wax, 1.25, -15) +
      at(119, 39, emblem, 0.63, 180),
    moon:
      c(120, 120, 81, "none", metal, 3) +
      p("M126 23C16 39 21 193 134 202C13 222-29 37 126 23Z", metal, a, 2) +
      fine(
        l("M64 46Q-14 128 74 188M37 69Q-10 139 91 196", d, 1.2) +
          l("M169 51 191 42 209 75 199 100 221 113", b, 1.6) +
          star(191, 42, 0.61) +
          star(199, 100, 0.47),
      ) +
      at(183, 65, moon, 0.91, -21) +
      l("M44 165V201M57 177V215M72 188V201", b, 2) +
      star(44, 201, 0.65) +
      gem(57, 212, 0.85) +
      star(72, 204, 0.45) +
      star(27, 103, 1.12, d),
    orbit:
      bezel +
      fine(ticks(73, 0, 360, 31)) +
      g(
        "rotate(-32 120 120)",
        p("M36 121C-26 235 252 241 205 110C275 250-47 248 36 121Z", metal, d, 1.4) +
          l("M38 97Q-11 120 29 140M208 97Q230 107 216 132", b, 2),
      ) +
      l("M49 57 84 28 159 32 198 60M76 201 130 223 184 191", b, 2) +
      star(86, 28, 0.87, h) +
      star(159, 32, 0.65) +
      star(130, 222, 0.72) +
      at(51, 192, emblem, 0.83) +
      at(198, 64, emblem, 0.92),
    gate:
      bezel +
      sides(
        p("M46 79H26V106H16V138H31V160H46V149H36V126H29V117H39V94H46Z") +
          l("M31 84V111H22V132H34V154H41", d, 2) +
          gem(26, 121, 1.15) +
          at(55, 64, lance, 0.96, 47) +
          at(70, 185, trim, 0.88, 34),
      ) +
      at(120, 40, emblem, 1.02) +
      at(120, 201, emblem, 0.94, 180) +
      fine(ticks(21, -52, 52, 27)),

    lotus:
      bezel +
      sides(
        at(53, 162, scroll, 1.28, -45) +
          at(61, 180, petal, 1.25, -59) +
          at(76, 189, petal, 1.2, -86) +
          at(44, 146, petal, 1.05, -33) +
          fine(at(66, 60, leaf, 0.64, -18) + c(42, 79, 3, h, b, 2)),
      ) +
      at(120, 205, emblem, 1.1, 180) +
      at(120, 39, emblem, 0.92),
    spire:
      bezel +
      sides(
        p("M37 161 17 141 17 75 33 88 54 56 34 111 43 152Z") +
          p("M23 90V137L36 150 29 119Z", stone) +
          at(32, 114, lance, 1.39) +
          at(46, 77, lance, 1.18, 17) +
          at(68, 54, lance, 0.86, 25) +
          at(43, 158, gem(0, 0), 1, -22) +
          fine(l("M28 139 31 196 42 208 42 178 55 183", b, 2) + gem(36, 194, 0.61)),
      ) +
      at(120, 40, emblem, 0.95) +
      at(120, 202, emblem, 0.74, 180),
    falcon:
      bezel +
      fine(ticks(65, 0, 360, 32)) +
      sides(
        at(47, 115, feather, 0.85, -41) +
          at(41, 102, feather, 0.96, -13) +
          at(45, 91, feather, 1.08, 15) +
          at(50, 78, feather, 1, 32) +
          p("M28 96Q36 55 81 39L57 67 36 119Z") +
          at(35, 106, gem(0, 0), 0.9, 12) +
          at(55, 177, petal, 0.84, -57) +
          fine(l("M26 122Q26 179 106 212M34 126Q37 179 102 205", b, 1.4)),
      ) +
      at(120, 41, fan, 0.68) +
      at(120, 41, emblem, 0.91) +
      at(120, 204, emblem, 0.76, 180),
  };

  const corner =
    at(14, 14, trim, -1) +
    g("translate(14 14) rotate(90) scale(-1 1)", trim) +
    at(21, 21, emblem, 0.67, -45) +
    at(7, 7, gem(0, 0), 0.45);
  const rail = p("M0 4H320V60H0Z", e, b, 2) + l("M0 8H320M0 56H320", b) + l("M0 5H320", d, 1.5);
  const cap =
    p("M70 4H50L40 1 19 10 3 32 19 54 40 63 50 60H70V4Z", e, "none") +
    l(
      "M70 4H50L40 1 19 10 3 32 19 54 40 63 50 60H70M67 9H51L41 6 21 14 9 32 21 50 41 57 51 55H67",
      b,
      2,
    ) +
    fine(at(12, 20, trim, 0.72, 176) + at(12, 44, trim, 0.72, 179)) +
    at(34, 34, emblem, 0.81) +
    star(60, 32, 0.46, d);
  const strip = g("translate(66) scale(.5875 1)", rail);
  return {
    deco: deco[key],
    emblem,
    corner,
    plate: strip + pair(cap, 160),
    crest: pair(at(93, 23, g("scale(1 -1)", trim), 0.91, 5), 100) + at(100, 20, emblem, 0.72, 180),
    effect:
      pair(at(141, 31, trim, 1.12, 0) + at(34, 28, tip, 0.5, 28), 150) + at(150, 33, emblem, 0.71),
    badge: at(50, 53, emblem, 1.27),
    tip,
    trim,
    bezel,
    fine,
    scroll,
    leaf,
    moon,
    wax,
    petal,
    lance,
    star,
    gem,
    ticks,
    sun,
    sides,
  };
}
const groups = {
  "Jade Insignia": "lotus",
  "Crimson Regent": "spire",
  "Sovereign of the Archive": "falcon",
  "VIP Supporter": "patron",
  Inkbound: "ink",
  "Jade Archive": "vine",
  "Crimson Chronicle": "seal",
  "Moonlit Librarian": "moon",
  "Astral Codex": "orbit",
  "Astral Codex · Archive":"orbit",
  "Eternal Archive": "gate",
};
function emit(i) {
  const key = groups[i.collection.split(" — ").at(-1)];
  for (const small of [false, true]) {
    const { deco, plate, emblem, corner, crest, effect, badge, tip, trim } = master(key, small);
    const name = i.id + (small ? "-compact" : "");
    switch (i.slot) {
      case "avatar_decoration":
        draw(name, 240, 240, key, deco);
        break;
      case "profile_frame":
        draw(name, 96, 96, key, corner);
        draw(name + "-crest", 200, 62, key, crest);
        draw(name + "-side", 48, 100, key, at(23, 50, tip, 0.7, 90) + at(21, 50, gem(0, 0), 0.8));
        break;
      case "nameplate":
        draw(name, 320, 64, key, plate, true);
        break;
      case "tag":
        draw(name, 80, 80, key, at(40, 47, emblem, 1));
        break;
      case "title":
        draw(name, 110, 56, key, at(86, 32, trim, 0.91) + at(85, 29, tip, 0.62, 20));
        break;
      case "name_style":
        draw(name, 80, 80, key, at(41, 46, tip, 1.1, 20) + star(61, 51, 0.57));
        break;
      case "achievement_badge":
        draw(name, 100, 100, key, badge);
        break;
      case "profile_effect":
        draw(name, 300, 60, key, effect);
        break;
    }
  }
}
catalog.filter((i) => i.eligibilityType !== "default").forEach(emit);

// Purpose-drawn devices, in achievement catalogue order. Geometry is centered on the die.
const insignia = [
  "M-24-19Q-9-21 0-12Q9-21 24-19V15Q10 12 0 21Q-10 12-24 15ZM0-12V19",
  "M-22-24H22V20H-22ZM-10-24V23L-2 16 6 23V-24",
  "M-27-17H-16V22H-27ZM-10-25H2V22H-10ZM5-15 16-19 27 18 16 22Z",
  "M-23-24H18Q29-21 20-10H-13V16H19V-10V22H-21Q-30 18-23 11ZM-8-1H13M-8 6H9",
  "M-21 24-23-9-7-21 10-10 23-21 22 12 9 23-8 11ZM-7-21-8 11M10-10 9 22",
  "M-28-6 0-23 28-6 0 7ZM-17 2V13Q0 28 17 13V2M25-5V18",
  "M0-29 9-10 27 0 9 10 0 29-9 10-27 0-9-10ZM0-11 8 0 0 11-8 0Z",
  "M-20 26V-26Q-10-34 1-24T25-23V7Q15 15 2 5T-16 4V26Z",
  "M-22-26H21V22L0 10-22 22ZM-13-8-4 1 13-16",
  "M-24-18H24V22H-24ZM-14-26V-11M14-26V-11M-22-4H23M-12 7H12",
  "M0-28 7-9 27-9 11 4 17 24 0 12-17 24-11 4-27-9-7-9Z",
  "M-21-23H21Q9-9 3 0Q14 10 21 23H-21Q-14 9-3 0Q-16-13-21-23ZM-18-12H18M-16 16H16",
  "M-26 25V-24H26V25H14V-13H-14V25ZM0-9 9 4 0 18-9 4Z",
  "M-24 26Q-20-22 26-26Q29-5 11 3L0 4 5 9Q-3 15-16 16ZM-23 25 16-15",
  "M-26-21H26V19H-26ZM-24 17-8-4 2 8 11 0 25 18M8-10A5 5 0 1 0 18-10 5 5 0 1 0 8-10",
  "M-24-15-12-28 0-15-12-2ZM0-15 12-28 24-15 12-2ZM-13 4 0 19 22-6 26 1 0 28-19 9Z",
  "M-27-9 0-26 27-9ZM-23 20H23V26H-23ZM-18-5V15H-11V-5ZM-3-5V15H3V-5ZM12-5V15H18V-5Z",
  "M0 0C-34-48-37 44 0 0C34-48 37 44 0 0ZM0 0C-19-31-13-5 0 0C19 31 13 5 0 0Z",
  "M0 26V-12M0 12Q-30 8-26-18Q-2-15 0 12M0 0Q0-28 27-25Q25 0 0 0M-17 25H17",
  "M-24-15Q0-4 21-20L24 17Q3 10-22 24ZM-10-9V16M3-11V13",
  "M-25-1 12-29 5-6H24L-14 29-8 4Z",
  "M-21-21H22V-12L0 26H-13L9-11H-21Z",
];
const cuts = [
  "M-41-30Q-18-35 0-26Q18-35 41-30V30Q20 26 0 40Q-20 26-41 30Z",
  "M0-44Q43-38 40 2Q36 31 0 45Q-36 31-40 2Q-43-38 0-44Z",
  "M0-47 15-32 40-27 36 0 40 26 14 32 0 47-14 32-40 26-36 0-40-27-15-32Z",
  "M0-45 16-30 45-33 36-11 46 6 26 23 23 39 0 45-23 39-26 23-46 6-36-11-45-33-16-30Z",
  "M0-48 18-28 42-40 38-12 48 0 33 17 31 40 13 34 0 48-13 34-31 40-33 17-48 0-38-12-42-40-18-28Z",
  "M0-48 16-32 41-39 33-16 48 0 33 16 41 39 16 32 0 48-16 32-41 39-33 16-48 0-33-16-41-39-16-32Z",
];
function mint(id, n, rank, key) {
  const [a, b, d, e, f, h] = hues[key];
  for (const small of [false, true]) {
    const cut = cuts[rank],
      die = p(cut, metal, a, 2) + at(0, 0, p(cut, stone, d, 1.2), 0.88);
    const marks = small
      ? ""
      : at(0, 0, p(cut, e, b, 1.2), 0.74) + pair(star(-35, 0, 0.32, d)) + star(0, 32, 0.28, d);
    const device = p(insignia[n], metal, a, small ? 3 : 2) + l(insignia[n], d, small ? 1.8 : 1);
    draw(
      id + (small ? "-compact" : ""),
      100,
      100,
      key,
      at(50, 50, die + marks + at(0, 0, device, small ? 1.04 : 0.87)),
    );
  }
}
const dies = ["ink", "vine", "moon", "orbit", "gate", "seal"];
achievements.forEach((a, i) => {
  const r = RARITY_META[a.rarity].rank - 1;
  mint("achievement-" + a.slug, i, r, dies[r]);
});
Object.keys(RARITY_META).filter(k=>RARITY_META[k].rank<=6).forEach((r, i) =>
  mint("badge-rarity-" + r, [0, 4, 10, 6, 11, 18][i], i, dies[i]),
);
const historical = {
  "supreme-dao-ancestor": [18, 4, "gate"],
  "qi-condensation-speedrunner": [20, 1, "vine"],
  "grandmaster-of-demonic-cultivation": [6, 3, "seal"],
  "sword-sect-disciple": [15, 2, "spire"],
  "asura-demon-emperor": [12, 4, "seal"],
  "rising-sun-qi-gatherer": [10, 1, "gate"],
  "shadow-realm-wanderer": [4, 2, "moon"],
  "myriad-beast-emperor": [17, 4, "falcon"],
  "heavenly-dao-gossip-scholar": [3, 3, "orbit"],
  "supreme-immortal-judge": [11, 4, "lotus"],
};
for (const [id, args] of Object.entries(historical)) mint("legacy-" + id, ...args);
const inventory = catalog
  .filter((i) => i.assetSvg)
  .map((i) => [
    i.id,
    i.name,
    i.slot,
    i.collection,
    i.rarity,
    i.requiredAchievementSlug || i.vipMinTier,
    i.unlockHint,
    hues[groups[i.collection.split(" — ").at(-1)]][6],
    i.animated ? "Reveal once" : "Static",
  ]);
achievements.forEach((i, n) =>
  inventory.push([
    "achievement-" + i.slug,
    i.name,
    "achievement",
    i.category,
    i.rarity,
    i.catalogStatus,
    JSON.stringify(i.rules),
    [
      "Opening book",
      "Bound bookmark",
      "Volumes",
      "Scroll",
      "Map",
      "Mortarboard",
      "Compass",
      "Flag",
      "Finished folio",
      "Calendar",
      "Star",
      "Hourglass",
      "Gate",
      "Quill",
      "Landscape",
      "Checked tiles",
      "Archive",
      "Infinity",
      "Sapling",
      "Codex",
      "Lightning",
      "Seven",
    ][n],
    "Static",
  ]),
);
for (const id of Object.keys(historical))
  inventory.push([
    "legacy-" + id,
    id.replaceAll("-", " "),
    "profile_badges",
    "Legacy",
    "Existing",
    "user_badges",
    "Original grant",
    hues[historical[id][2]][6],
    "Static",
  ]);
writeFileSync(
  "docs/cosmetics/atelier/inventory.csv",
  [
    [
      "Asset key",
      "Name",
      "Slot",
      "Collection",
      "Rarity",
      "Rule",
      "Condition",
      "Motif",
      "Motion",
      "SVG master and production",
      "Compact",
      "Dimensions",
      "Bytes",
    ],
    ...inventory.map((row) => {
      const src = dir + row[0] + ".svg";
      return [
        ...row,
        src,
        src.replace(".svg", "-compact.svg"),
        readFileSync(src, "utf8").match(/viewBox="0 0 (\d+ \d+)"/)[1],
        statSync(src).size,
      ];
    }),
  ]
    .map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","))
    .join("\n") + "\n",
);

// Reviewed separately from schema changes. Conflicts update artwork only.
const sql = (value) =>
  value == null
    ? "NULL"
    : typeof value === "boolean"
      ? String(value)
      : "'" + value.replaceAll("'", "''") + "'";
const records = catalog.map((i) => [
  i.id,
  i.slug,
  i.name,
  i.collection,
  i.slot,
  i.description,
  i.rarity,
  i.eligibilityType,
  i.requiredAchievementSlug,
  i.vipMinTier,
  i.permanentOnVipEnd,
  i.displayLabel,
  i.unlockHint,
  i.accentColor,
  i.secondaryColor,
  i.assetSvg,
  i.staticFallbackSvg,
  !!i.animated,
]);
writeFileSync(
  "supabase/atelier-catalog.sql",
  `-- Run after the base catalogue migration. No grants, prices or subscriptions.
insert into public.cosmetic_catalog (id,slug,name,collection,slot,description,rarity,eligibility_type,required_achievement_slug,vip_min_tier,permanent_on_vip_end,display_label,unlock_hint,accent_color,secondary_color,asset_svg,static_fallback_svg,animated) values
${records.map((row) => "(" + row.map(sql).join(",") + ")").join(",\n")}
on conflict(id) do update set asset_svg=excluded.asset_svg,static_fallback_svg=excluded.static_fallback_svg,animated=excluded.animated
where cosmetic_catalog.slot=excluded.slot and excluded.asset_svg is not null;
`,
);

// Free reader title ornaments retain their original preference labels.
const titles = [
  "Shadow Monarch",
  "Binge Sovereign",
  "Night Owl",
  "Day-One Reader",
  "Lore Keeper",
  "Scanlation Patron",
];
titles.forEach((title, n) => {
  const key = ["moon", "gate", "orbit", "ink", "vine", "patron"][n];
  for (const compact of [false, true]) {
    const m = master(key, compact);
    draw(
      "preset-" + n + (compact ? "-compact" : ""),
      110,
      56,
      key,
      at(76, 30, m.trim, 0.86) + at(83, 31, m.emblem, 0.57),
    );
  }
});
writeFileSync(
  "docs/cosmetics/atelier/free-titles.csv",
  "Preference,Source and production,Compact,Size,Rule\n" +
    titles
      .map((s, i) =>
        [
          s,
          dir + "preset-" + i + ".svg",
          dir + "preset-" + i + "-compact.svg",
          "110x56 SVG",
          "Free · reader_title",
        ].join(","),
      )
      .join("\n") +
    "\n",
);

// Pre-ledger display assets have no authority to award or equip anything.
import {BADGE_CATALOG} from '../src/lib/badges-store.ts'
const oldFrames={
 neon:['orbit','M-40-22-14-17 4-30 33-29 8-18 14-14-13-6Z'],
 gold:['gate','M-43-11-31-29-22-17 0-42 22-17 31-29 43-11 0-5Z'],
 cyber:['spire','M-40-9V-23H-18V-30H22V-17H40V-8H12V-15H-10V-8Z'],
 fire:['seal','M-41-8Q-31-34-24-35Q-24-20-15-16Q0-26-1-45Q25-32 17-15Q32-20 30-31Q43-19 41-9Z'],
 sakura:['moon','M0-9Q-28-23-29-9Q-42-23-29-32Q-17-37-13-22Q-10-43 0-36Q15-43 13-20Q33-42 39-21Q39-7 0-9Z'],
 shadow:['moon','M-44-28-16-14 0-27 16-14 44-28 30-6 0-12-30-6Z'],
 qi:['vine','M-42-7Q-12-39-1-43Q-13-27 0-23Q22-40 36-26Q14-25 10-11Z'],
 asura:['seal','M-43-43Q-26-16-7-24L0-36 7-24Q26-16 43-43Q42-3 0-9Q-42-3-43-43Z'],
 system:['orbit','M-38-5V-31H-20V-25H-32V-9ZM38-5V-31H20V-25H32V-9ZM0-33 15-21 0-9-15-21Z'],
 abyss:['ink','M-40-7Q-45-42-20-32Q-6-27-21-18Q-3-29 0-41Q3-29 21-18Q6-27 20-32Q45-42 40-7L0-15Z'],
 glitch:['orbit','M-44-32H18V-27H-22V-20H41V-12H14V-6H-30V-14H-41V-21H-34V-27H-44Z'],
 divine:['lotus','M-40-8-38-32-19-19-16-36-7-25 0-46 7-25 16-36 19-19 38-32 40-8 0-12Z'],
 creator:['falcon','M-38-9-32-33-18-19 0-46 18-19 32-33 38-9 0-16Z'],
 bronze:['vine','M-38-8-25-24H25L38-8 19-13H-19Z'],
 iron:['spire','M-33-8V-26L-19-16 0-29 19-16 33-26V-8L0-13Z'],
 silver:['moon','M-35-6Q-33-33-13-24L0-35 13-24Q33-33 35-6L0-13Z'],
 platinum:['orbit','M-38-6-26-29-12-17 0-37 12-17 26-29 38-6 0-11Z']
}
for(const [id,[key,path]] of Object.entries(oldFrames)){
 for(const small of [true,false]){
 const m=master(key,small)
 const talisman=p(path,metal)+at(0,-9,m.emblem,.6)
 draw('archive-'+id+(small?'-compact':''),240,240,key,m.bezel+at(120,48,talisman)+at(120,199,m.tip,.84,180)+m.sides(at(39,121,gem(0,0),.79,0)+m.fine(at(40,103,m.trim,.62,64))))
 }
}
BADGE_CATALOG.forEach((item,n)=>mint('archive-'+item.iconKey,[12,15,7,0,11,10,16,13,3,2,18,14,20,8][n],[4,1,2,0,3,2,4,1,0,2,3,1,2,4][n],['spire','orbit','ink','vine','seal','moon','gate','lotus','moon','orbit','falcon','vine','spire','gate'][n]))
const extras=[...Object.entries(oldFrames).map(([id,[key]])=>[id,id,'avatar_frame',key,'240x240']),...BADGE_CATALOG.map(item=>[item.iconKey,item.id,'local badge',item.title,'100x100'])]
writeFileSync('docs/cosmetics/atelier/archive.csv','ID,Type,Design,Size,Full,Compact,Access\n'+extras.map(([key,id,type,name,size])=>[id,type,name,size,dir+'archive-'+key+'.svg',dir+'archive-'+key+'-compact.svg','Reference only - no new grants'].join(',')).join('\n')+'\n')
