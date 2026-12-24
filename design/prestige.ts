import { pathSteps } from "../src/lib/cosmetics/path";
// Editable engraved dies. Coordinates relative to centre, 100 unit seal.
import { writeFileSync, readFileSync } from "node:fs";
import { editions, prestigeItems } from "../src/lib/cosmetics/prestige";
import { COSMETIC_CATALOG } from "../src/lib/cosmetics/catalog";
if (new Set(editions.map(e=>e.id)).size !== editions.length) throw Error("Duplicate cosmetic edition");
const cuts: Record<string, string> = {
  Ancestor: "M0-45L11-20L34-33L27-8L45-1L24 12L28 38L0 25L-28 38L-24 12L-45-1L-27-8L-34-33L-11-20ZM0-20L-13 2L0 16L13 2Z",
  Reed: "M-24 37Q-24-13 31-41Q30-6-9 18L-3 5Z M-25 12Q-43-6-32-29Z",
  Flint: "M0 40Q-43 21-21-15L-18 1Q5-16-3-43Q28-20 18 4L29-8Q39 21 0 40L3 6Z",
  Kite: "M-34-14L1-42L35-14L0 29ZM0 29Q18 34-2 44L-8 38Z",
  Cedar: "M0-45L20-16H11L30 6H18L38 28H6V41H-6V28H-38L-18 6H-30L-11-16H-20Z",
  Heron: "M-43 23Q-12-4-6-35Q5-28 0-4L18-17L39-12L20-9Q12 20-8 14L-22 36L-18 13Z",
  Bell: "M-38 16Q-21 10-24-10Q-24-33-6-34L0-44L6-34Q24-33 24-10Q21 10 38 16Q0 38-38 16ZM-9 31Q0 48 9 31Z",
  Compass: "M-38-24L-5-10L27-40L10-5L40 27L5 10L-28 41L-10 5Z",
  Shell: "M-10 28Q-53-3-33-25L-13-7L-23-34Q0-47 23-34L13-7L33-25Q53-3 10 28L15 39H-15Z",
  Key: "M0-43L23-21L6 0V14H20V24H10V34H19V40H-5V0L-23-21ZM0-30L-9-21L0-12L9-21Z",
  Moth: "M0-5Q-24-38-44-30Q-45-10-24 2Q-37 26-25 38L0 13L25 38Q37 26 24 2Q45-10 44-30Q24-38 0-5Z",
  Lantern:
    "M-22-25L0-41L22-25L33-15L22 21L6 27L9 43H-9L-6 27L-22 21L-33-15ZM-11-12V14L0 19L11 14V-12Z",
  Owl: "M-37-36L0-20L37-36L30 14L0 42L-30 14ZM-27-11Q-17 12-4 0ZM27-11Q17 12 4 0Z",
  Briar: "M0 42L-7 16L-31 23L-24 1L-41-16L-12-14L0-44L12-14L41-16L24 1L31 23L7 16Z",
  Stag: "M0 40L-16 12L-37 5L-20-1L-39-19L-37-39L-24-16L-16-38L-14-11L0-4L14-11L16-38L24-16L37-39L39-19L20-1L37 5L16 12Z",
  Harp: "M-31-35Q-6-15 34-39L22-17L12 33L-12 39L-29 6Q-7 18-17-17ZM-9-12L-4 24L10 22L16-16Z",
  Chalice: "M-36-33H36Q32 0 6 7V23L24 34H-24L-6 23V7Q-32 0-36-33Z",
  Raven: "M-44-26L-11-16L-1-32L24-27L41-13L14-12L-4 32L-2 42L-28 9L-9 14L-35-8L-17-5Z",
  Hourglass: "M-34-38H34L10 0L34 38H-34L-10 0ZM0-4L15-24H-15ZM0 6L-15 28H15Z",
  Iris: "M0-43Q20-26 6 4Q34-32 41 3Q19-7 8 15L25 24L8 23L0 43L-8 23L-25 24L-8 15Q-19-7-41 3Q-34-32-6 4Q-20-26 0-43Z",
  Quill: "M-35 42L-12 6Q-18-34 33-42L25-14L12-9L24-9L13 6L-8 10Z",
  Eclipse:
    "M40-14C9-50-38-5-13 20Q12 39 39 6Q24 38-10 34C-67 21-30-66 26-33L12-33Z M-44 33Q-5 12 45-30Q12 10-44 33Z",
  Sabre:
    "M-7-44L13-20L5 16L30 4L24 23L6 24L0 45L-6 24L-24 23L-30 4L-5 16Z M-36-26L-14-12L-12 6ZM36-26L14-12L12 6Z",
  Orrery: "M0-46L9-10L38-25L17 0L45 8L9 12L0 45L-9 12L-38 25L-17 0L-45-8L-9-10Z",
  Kraken:
    "M0-42Q31-31 17-4Q39 10 41-21Q47 28 18 14L30 37Q12 33 8 15L0 44L-8 15Q-12 33-30 37L-18 14Q-47 28-41-21Q-39 10-17-4Q-31-31 0-42Z",
  Lotus: "M0 34Q-42 24-43-8Q-24-7-13 9Q-26-16 0-43Q26-16 13 9Q24-7 43-8Q42 24 0 34Z",
  Serpent:
    "M-18 42Q30 17-11 10Q-48 4-28-22L-36-39L-4-33L10-13L-11-19Q-27-9 8-7C50-4 33 39-18 42ZM-15-27L-22-28L-16-23Z",
  Glacier: "M-12 26L-40-18L-17-6L0-46L17-6L40-18L12 26L0 44ZM0-29L-10 0L0 25L10 0Z",
  Script:
    "M0-25Q-25-40-42-30V23Q-21 17 0 37Q21 17 42 23V-30Q25-40 0-25ZM-6-18L-32-24V14L-6 22ZM6-18V22L32 14V-24Z",
  Phoenix:
    "M-3-11Q-8-37 13-31L23-23L9-22L6-7L44-41L37-12L17-2L37-6L22 12L9 9L0 45L-9 9L-22 12L-37-6L-17-2L-37-12L-44-41Z",
  Shard: "M-39-27L-13-9L-4-43L13-18L4 1L15-8L34-35L26 11L4 41L-3 15L-14 32L-28 9Z",
  Aurora:
    "M-44 4C-19-55-7 22 15-40C6 19-16-18-44 4ZM-38 33C-2-38 7 22 43-28C25 34-17-5-38 33ZM-4 42Q10 14 41 6Z",
  Dragon:
    "M-39-29L-19-17L-29-44L-3-25L14-30L41-12L22-5L10-13L0-2L26 1L10 11L31 23L4 21L16 41L-16 27L-28 39L-21 8L-41 9L-23-4ZM-4-19L7-17L-2-12Z",
  Citadel:
    "M0-44L11-19V5L23-3V-20L36-30V18L0 42L-36 18V-30L-23-20V-3L-11 5V-19ZM0 0L-8 20L0 30L8 20Z",
  Throne:
    "M0-45L20-20L14 3L38-13L27 22L0 41L-27 22L-38-13L-14 3L-20-20ZM0-26L-9-13L0 10L9-13ZM-18 13L0 30L18 13Z",
  Void: "M35-24Q-1-35-16 4L-5 30L-33 14L-39-11L-8-43ZM-35 24Q1 35 16-4L5-30L33-14L39 11L8 43Z",
  Imperial:
    "M0-45L13-27L7-12L43-36L39-13L23-5L39-7L28 10L12 11L24 23L0 44L-24 23L-12 11L-28 10L-39-7L-23-5L-39-13L-43-36L-7-12L-13-27ZM0-5L-8 17L0 28L8 17Z",
  Regalia:
    "M-42-41L-20-32L0-6L20-32L42-41L11 6L32 10L23 19L13 16L24 36L5 27L0 45L-5 27L-24 36L-13 16L-23 19L-32 10L-11 6ZM0-43L9-28L0-15L-9-28Z",
  Tablet:
    "M0-42L29-25L19-8L40 2L17 25L0 43L-17 25L-40 2L-19-8L-29-25ZM0-28L-12-19L0-6L12-19ZM0 5L-7 17L0 26L7 17Z",
  Monogram: "M-44 34L-34-36L-21-29L0 5L21-29L34-36L44 34H23L19-4L0 26L-19-4L-23 34ZM-9-31L0-44L9-31L0-18Z",
  Doomsday:
    "M0-45Q30-37 38-8L42 26Q24 37 16 41H-16Q-24 37-42 26L-38-8Q-30-37 0-45ZM0-31L-18-24L-23-7L-19 15L-11 30L0 34L11 30L19 15L23-7L18-24Z",
  Mantle:
    "M0-45Q31-35 36-5L45 30L23 39L0 32L-23 39L-45 30L-36-5Q-31-35 0-45ZM0-33Q-20-26-22-4L-16 14L0 20L16 14L22-4Q20-26 0-33Z",
  Bastion:
    "M0-46L10-24L24-38L22-12L42-24L35 14L20 38L0 45L-20 38L-35 14L-42-24L-22-12L-24-38L-10-24ZM0-27L-15-20L-18-4L-14 15L0 26L14 15L18-4L15-20Z",
  Snow: "M0-46L9-33L4-23V-11L16-17L21-30L38-24L35-9L21-9L9 0L21 9H35L38 24L21 30L16 17L4 11V23L9 33L0 46L-9 33L-4 23V11L-16 17L-21 30L-38 24L-35 9H-21L-9 0L-21-9H-35L-38-24L-21-30L-16-17L-4-11V-23L-9-33Z",
  Holly:
    "M0 36Q-4 14-25 24Q-18 5-42-4Q-19-8-32-35Q-9-16 0-44Q9-16 32-35Q19-8 42-4Q18 5 25 24Q4 14 0 36Z",
  Candle:
    "M-12-1H12V26L35 13L22 36L0 42L-22 36L-35 13L-12 26ZM0-6Q-19-14 4-44Q3-29 11-24Q17-12 0-6Z",
  YuleCrown:
    "M0-45L9-23L27-35L21-10L41-19L30 12H-30L-41-19L-21-10L-27-35L-9-23ZM-32 18H32L26 28Q0 23-26 28ZM0 31L12 39L0 45L-12 39Z",
  SolsticeClock:
    "M0-44A44 44 0 1 0 .1-44ZM0-36A36 36 0 1 1-.1-36ZM0-34V2L16-12L4 4H-4V-34ZM0-44L6-30L0-22L-6-30ZM38 0L26 5L20 0L26-5ZM-38 0L-26 5L-20 0L-26-5ZM0 38L5 26L0 20L-5 26Z",
};
const dir = "public/cosmetics/svg/";
const metal = "url(#alloy)",
  jewel = "url(#enamel)",
  ink = "#101722";
function path(d: string, fill = metal, stroke = ink, w = 1) {
  return (
    '<path fill-rule="evenodd" d="' +
    d +
    '" fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    w +
    '"/>'
  );
}
function at(x: number, y: number, s: number, art: string, angle = 0) {
  return (
    '<g transform="translate(' +
    x +
    " " +
    y +
    ") rotate(" +
    angle +
    ") scale(" +
    s +
    ')">' +
    art +
    "</g>"
  );
}
const mirror = (a: string) => a + '<g transform="scale(-1 1)">' + a + "</g>";
const repeat = (n: number, f: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => f(i)).join("");
const pin =
  path("M0-8L5 0L0 8L-5 0Z", jewel, "#fce9bd", 0.7) + path("M0-6V1L-3 0Z", "#fff", "none");
const wings = [
  "M-8 1Q-29-3-47-17Q-42 0-27 3L-39 3Q-29 11-13 7Z",
  "M-7-3Q-25-20-47-9L-24-6Q-39 2-44 14L-13 4Z",
  "M-8-2L-24-13L-23-7L-48-12L-33 1L-38 5L-25 5L-21 12L-14 3Z",
  "M-4 0C-22-29-51-8-34 2Q-40-10-23-5Q-11 6-49 10Q-23 19-4 0Z",
  "M-7 8L-24 6L-37-9L-49-6L-39-16L-20-6L-15-12Z",
  "M-6 1Q-28-24-46 1Q-24-11-24 1Q-25 12-42 7Q-19 23-6 1Z",
  "M-6-3L-35-17L-28-9L-48-1L-21 1L-27 12L-15 6Z",
  "M-8 4Q-29 12-45-14Q-28-3-19-14Q-26-3-8 4ZM-12 6Q-29 8-38 1Q-32 20-12 6Z",
];
const gradient = (id: string, colors: string[]) =>
  '<linearGradient id="' +
  id +
  '" x1="0" y1="0" x2=".32" y2="1">' +
  colors
    .map(
      (c, i) =>
        '<stop offset="' + (i / (colors.length - 1)).toFixed(2) + '" stop-color="' + c + '"/>',
    )
    .join("") +
  "</linearGradient>";
for (const [n, e] of editions.entries()) {
  // Increase the relief and the silhouette separately, so compact pins still read.
  const pathStep = pathSteps.find(p=>p.id===e.id);
  const grade = pathStep ? Math.min(10, pathStep.step + (pathStep.track==="tier"?1:2)) : e.rank ? 10 - e.rank : e.rarity === "limited"
    ? [5,6,7,5,6,7,9,8][e.index]
    : ["common","uncommon","rare","epic","legendary","mythic","divine","god_emperor","creator"].indexOf(e.rarity);
  const high = grade >= 5, royal = grade >= 6;
  const alloy = gradient("alloy", ["#423c3b", e.metal, "#fff8e4", e.metal, "#625453", e.metal]),
    enamel = gradient("enamel", [e.dye, ink, e.dye, ink]);
  for (const small of [false, true]) {
    const fine = (s: string) => (small ? "" : s);
    const write = (id: string, w: number, h: number, body: string) =>
      writeFileSync(
        dir + id + ".svg",
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '" viewBox="0 0 ' +
          w +
          " " +
          h +
          '"><defs>' +
          alloy +
          enamel +
          "</defs>" +
          body +
          "</svg>",
      );
    const id = (slot: string) => "p-" + e.id + "-" + slot + (small ? "-compact" : "");
    const die = cuts[e.mark];
    if (!die) throw Error(e.name);
    const doomArt =
      e.mark === "Doomsday"
        ? path("M0-45Q30-37 38-8L42 26Q24 37 16 41H-16Q-24 37-42 26L-38-8Q-30-37 0-45Z", "#093d24", "#d4af37", 1.8) +
          path("M0-37Q24-30 28-5L26 27L0 37L-26 27L-28-5Q-24-30 0-37Z", "#050d09", "#158049", 1) +
          path("M0-31L18-24L23-7L19 15L11 30L0 34L-11 30L-19 15L-23-7L-18-24Z", metal, ink, 1.8) +
          fine(path("M-18-14L-4-7L0-9L4-7L18-14L15-22L0-28L-15-22ZM0-13V9M-18 4L-9 12M18 4L9 12", "none", ink, 1.2)) +
          path("M-18-10L-4-5L-6 2L-19-2ZM18-10L4-5L6 2L19-2Z", "#06100b", ink, 0.9) +
          path("M-16-8L-6-5L-7 0L-17-3ZM16-8L6-5L7 0L17-3Z", "#2ef284", "#d9ffe9", 0.5) +
          path("M-9 14H9L7 26H-7Z", "#081017", e.metal, 0.9) +
          fine(path("M-5 15V25M-2 15V25M1 15V25M4 15V25", "none", e.metal, 0.9)) +
          '<circle cx="-23" cy="31" r="4.8" fill="#e5bc72" stroke="#101722" stroke-width="1"/><circle cx="23" cy="31" r="4.8" fill="#e5bc72" stroke="#101722" stroke-width="1"/>' +
          path("M-18 32Q0 40 18 32", "none", "#e5bc72", 1.5)
        : e.mark === "Mantle"
          ? path("M0-45Q31-35 36-5L45 30L23 39L0 32L-23 39L-45 30L-36-5Q-31-35 0-45Z", "#0a4f2c", "#e5bc72", 1.8) +
            path("M0-35Q20-27 22-4L16 14L0 20L-16 14L-22-4Q-20-27 0-35Z", "#050d09", "#18a85c", 1) +
            path("M0-28L15-21L17-5L9 9L0 13L-9 9L-17-5L-15-21Z", metal, ink, 1.5) +
            path("M-14-10L-4-6L-6-1L-15-4ZM14-10L4-6L6-1L15-4Z", "#2ef284", "#d9ffe9", 0.45) +
            '<circle cx="-19" cy="21" r="7.5" fill="#e5bc72" stroke="#101722" stroke-width="1.2"/><circle cx="19" cy="21" r="7.5" fill="#e5bc72" stroke="#101722" stroke-width="1.2"/>' +
            fine('<circle cx="-19" cy="21" r="4" fill="none" stroke="#fff5cc" stroke-width="0.9"/><circle cx="19" cy="21" r="4" fill="none" stroke="#fff5cc" stroke-width="0.9"/>') +
            path("M-11 21Q0 30 11 21M-11 25Q0 35 11 25", "none", "#ffe59a", 1.4)
          : e.mark === "Bastion"
            ? path("M0-46L10-24L24-38L22-12L42-24L35 14L20 38L0 45L-20 38L-35 14L-42-24L-22-12L-24-38L-10-24Z", metal, ink, 2) +
              path("M0-36L17-23L27 4L15 30L0 37L-15 30L-27 4L-17-23Z", "#083d23", "#2ef284", 1.3) +
              path("M0-25L14-19L17-4L13 14L0 24L-13 14L-17-4L-14-19Z", metal, ink, 1.5) +
              path("M-13-8L-4-4L-5 0L-14-3ZM13-8L4-4L5 0L14-3Z", "#38ff8e", "#e4ffef", 0.45) +
              path("M-7 11H7L5 20H-5Z", "#081017", e.metal, 0.8) +
              fine(path("M-3 12V19M0 12V19M3 12V19", "none", e.metal, 0.8))
            : null;
    const face =
      doomArt ??
      (path(die, e.mark === "Holly" ? "#14694c" : metal, ink, 3) +
        fine(at(0, 0, 0.79, path(die, e.mark === "Holly" ? "#126146" : jewel, e.metal, 1.5))) +
        (e.mark === "Holly"
          ? '<circle cx="-9" cy="11" r="10" fill="#d53647"/><circle cx="7" cy="19" r="9" fill="#a82036"/>'
          : e.mark === "YuleCrown"
            ? '<circle cx="0" cy="-6" r="6.5" fill="#a52639" stroke="#f7f0e2" stroke-width="0.9"/>'
            : e.mark === "Monogram"
              ? ""
              : at(0, 0, 1.15, pin)));
    const feathers =
      path(wings[n % 8]) +
      fine(at(-3, 0, 0.79, path(wings[n % 8], jewel, e.metal, 0.6))) +
      (high
        ? at(-8, 4, 0.76, path(wings[(n + 3) % 8], metal, ink, 0.75), -14) +
          at(-23, 1, 0.58, pin, 72)
        : "") +
      (royal
        ? at(-18, -2, 0.62, path(wings[(n + 1) % 8], jewel, e.metal, 0.8), 19) +
          fine(path("M-14 5Q-43 21-52-3M-11 6Q-28 24-45 8", "none", e.metal, 0.55))
        : "");
    // Edition-specific finials, drawn from the joint toward the left edge.
    const finials: Record<string, string> = {
      Imperial: "M-8-3L-26-20L-21-8L-54-21L-42-8L-33-4L-45-6L-30 5L-13 9L-27-3Z",
      Regalia: "M-5 4L-40-27L-47-29L-43-20L-9 9ZM-24-1L-34 10L-21 6L-14-11L-20-14Z",
      Tablet: "M-5 2L-22-15L-43-1L-28 12L-17 6L-29-4L-35-1L-28 4L-30 0L-23 4L-29 8L-38-1L-22-9Z",
      Monogram: "M-9 9L-31-19L-51-18L-29-9L-44-10L-23 1L-34 0ZM-8 3L-17-19L-24-16Z",
      Doomsday: "M-5 4L-18-16L-36-22L-48-11L-39 5L-22 9L-14 3L-31-3L-37-13L-23-9Z",
      Mantle: "M-9 2Q-33-33-50-5L-37-6Q-41 7-54 13Q-28 14-25-6Q-22 3-9 2Z",
      Bastion: "M-5 9L-10-13L-21-2L-31-27L-35-11L-49-19L-40 4L-28 10L-32-14L-25 4Z",
      Snow: "M-9 2L-27-6L-29-20L-33-13L-32-8L-44-15L-48-13L-37-6L-47-4L-44 0L-31-3L-16 6Z",
      Holly: "M-4 4Q-15-5-15-16Q-26-9-31-18Q-37-13-49-18Q-40-7-47-2Q-31-3-34 8Q-22 2-20 13Z",
      Candle: "M-7 7L-24-11L-25-6L-36-20L-35-13L-48-7L-40-7L-53 1L-36 0L-45 6L-29 3L-24 11Z",
      YuleCrown: "M-5 3Q-18-16-36-20L-26-8Q-41-11-52-3Q-36 4-24 1Q-34 9-44 13Q-22 15-5 3Z",
      SolsticeClock: "M-6 2L-24-16L-20-5L-46-18L-34-4L-50 2L-32 5L-40 15L-21 8Z",
      Dragon: "M-7 4Q-52-33-34 0Q-58-6-48-23L-38-16L-44-26L-21-18Z",
      Aurora: "M-7 4C-31-40-29 20-52-8C-35 31-24-24-7 4Z",
      Lotus: "M-5 6Q-17-18-31-17Q-32-5-19 1Q-32-10-47-2Q-26 13-5 6Z",
    };
    const edge = finials[e.mark];
    const carved = edge
      ? path(edge, e.mark === "Holly" ? "#21694e" : metal, e.metal, 0.55) +
        fine(at(0, 0, 0.8, path(edge, jewel, e.metal, 0.6))) +
        at(-19, 0, 0.68, pin)
      : feathers;
    const facets = grade < 2 ? "" : path("M0-9L6-2L0 9L-6-2Z", jewel, e.metal, 1.1)
      + path("M0-7L0 4L-4-2Z", e.dye, "none")
      + path("M0-7L4-2H0Z", "#fff5ce", "none");
    const filigree = grade >= 3 ? path(
      "M-17 3Q-35 20-57 5Q-47 16-27 12Q-21 9-17 3Z", metal, ink, .55)
      + at(-38,10,.54,facets,90) : "";
    const feathersTop = grade >= 4 ? path(
      "M-15-4Q-39-20-65-11Q-48-11-40-4Q-30-6-15-4Z",metal,ink,.6)
      + fine(path("M-27-7Q-44-15-60-11","none",e.dye,.9)) : "";
    const diadem = grade >= 6 ? path("M-41-9L-52-18L-58-13L-72-16L-60-7Z",jewel,e.metal,.85)
      + at(-53,-13,.72,facets,-35) : "";
    const rays = grade >= 7 ? repeat(grade-5,i=>at(-32-i*8,0,.86,
      path("M0-4L-12-21L-11-9L-17-6Z",metal,ink,.7),i*-8)) : "";
    // Inlaid cloud scrolls and suspended jade drops, carved on a separate layer.
    const clouds = pathStep ? fine(path("M-9 13C-17 21-31 17-27 11C-21 5-17 14-23 13M-25 16Q-49 26-69 4Q-51 16-38 5", "none",e.metal,.9))
      + at(-47,12,.8,facets) + (grade>=6 ? at(-62,5,.55,facets) : "") : "";
    const wingspan = mirror(clouds + rays + diadem + feathersTop + filigree + carved);
    const rail = path("M-72 0Q-39-8 0-3Q39-8 72 0L41 1L18 5H-18L-41 1Z", jewel, e.metal, 0.6);
    const trim = mirror(at(-36, 0, 0.73, pin, 90) + at(-53, 0, 0.42, pin, 90));
    const crest = rail + trim + at(0, 0, 1.09, wingspan) + at(0, 0, 0.45, face);
    const star = repeat(royal ? 12 : high ? 9 : 6, (i) =>
      at(0, 0, 1, at(0, -37, 0.85, pin), (i * 360) / (royal ? 12 : high ? 9 : 6)),
    );
    const outer = path(
      "M0-37Q-25-38-37-18L-35 12Q-27 32 0 40Q27 32 35 12L37-18Q25-38 0-37Z",
      jewel,
      e.metal,
      2,
    );
    const petals = 4 + grade * 2;
    const coronet = grade < 2 ? "" : repeat(petals,i=>at(0,0,1,
      path(grade >= 5 ? "M-8-31L-6-39L0-47L6-39L8-31Z" : "M-6-30L0-41L6-30Z",
        i%2 ? jewel : metal,e.metal,.65),360*i/petals));
    const stones = grade >= 3 ? repeat(grade >= 6 ? 8 : 4, i=>at(0,0,1,at(0,-38,.84,facets),i*(grade>=6?45:90))) : "";
    const mandala = pathStep ? repeat(6+grade,i=>at(0,0,1,
      path("M0-46Q16-30 0-22Q-16-30 0-46Z",jewel,e.metal,.9)+at(0,-37,.65,facets),i*360/(6+grade))) : "";
    const seal = coronet + mandala + at(0, 0, 0.96, outer, n * 17) + fine(star) + stones + at(0, 0, grade>=3 ? .7 : .86, face);
    write(id("achievement_badge"), 100, 100, at(50, 50, 1.05, seal));
    if ([30, 35, 38, 39].includes(n))
      write(
        "badge-rarity-" + e.rarity + (small ? "-compact" : ""),
        100,
        100,
        at(50, 50, 1.05, seal),
      );
    write(id("profile_frame") + "-crest", 160, 44, at(80, 22, 1, crest));
    write(
      id("profile_frame") + "-side",
      28,
      128,
      at(14, 64, 0.86, rail + trim + at(0, 0, 0.74, wingspan) + at(0, 0, 0.33, face), 90),
    );
    const side =
      path("M6 8H92L55 13L29 12L12 31L13 55L8 92Z", jewel, e.metal, 0.8) +
      fine(path("M9 69L9 19Q10 10 21 9H70M12 43L17 34L34 17L43 12", "none", e.metal, 0.8));
    function mirrorCorner(level: number) {
      const branch = path("M16 16Q48 48 87 11Q55 34 34 19Z",jewel,e.metal,.8)
        + repeat(level-2,i=>at(37+i*7,18+5*Math.sin(i*.7),.49,facets,45));
      return branch + '<g transform="matrix(0 1 1 0 0 0)">'+branch+'</g>';
    }
    const corner =
      side +
      (grade >= 3 ? mirrorCorner(grade) : "") +
      at(19, 17, 0.88, carved, 198) +
      at(17, 19, 0.88, carved, -108) +
      at(18, 18, 0.39, face) +
      at(69, 9, 0.77, pin, 90) +
      at(9, 69, 0.77, pin);
    write(id("profile_frame"), 96, 96, corner);
    const fx =
      at(0, 0, 1.28, rail + trim) +
      at(0, 0, 1.02, wingspan) +
      at(0, 0, 0.46, face) +
      fine(mirror(path("M-7 7Q-41 20-88-4Q-54 10-27 4", "none", e.metal, 0.75)));
    write(id("profile_effect"), 200, 48, at(100, 24, 1, fx));
    write(id("name_style"), 96, 96, at(48, 48, 1, grade >= 4 ? seal : face));
    write(id("tag"), 126, 92, at(63, 46, .86, wingspan + at(0, 0, 0.88, face)));
    write(id("title"), 104, 64, at(52, 32, 1, at(7, 0, .87, filigree + feathersTop + feathers) + at(5, 0, 0.59, face)));
    const cap =
      path(
        "M190-26H145L132-31L113-19L98 0L113 19L132 31L145 26H190V20H148L133 25L108 0L133-25L148-20H190Z",
        metal,
      ) +
      at(144, 0, 0.68, filigree + feathersTop + carved, 180) +
      at(131, 0, 0.63, face);
    write(
      id("nameplate"),
      388,
      68,
      at(
        194,
        34,
        1,
        path("M-180-23H180L190 0L180 23H-180L-190 0Z", "#111b26", e.metal, 1.6) +
          mirror(at(0, 0, 1, '<g transform="translate(-300 0)">' + cap + "</g>")),
      ),
    );
    const ring = path("M0-38A38 38 0 1 0 .1-38ZM0-34A34 34 0 1 1-.1-34Z", jewel, e.metal, 0.72);
    const beads = fine(
      repeat(royal ? 24 : 16, (i) =>
        at(0, 0, 1, at(0, -36, 0.22, pin, 90), (i * 360) / (royal ? 24 : 16)),
      ),
    );
    const arc = path("M-35-3Q-36-25-11-34Q-33-31-41-9L-38-14L-41 6L-37 0Z", metal, ink, 0.55);
    const sweep = at(0, 0, 1, arc, n * 37) + at(0, 0, 1, arc, n * 37 + 180);
    const plume = at(0, 36, 0.62, carved, 21) + at(-25, 25, 0.43, carved, 59);
    const foot = at(0, 37, 0.25, face);
    const top = at(0, -36, high ? 0.235 : 0.15, face);
    const angle = pathStep ? 0 : n >= 30
      ? [0, 38, -32, 18, 45, -12, 0, 33, 0, -18, 28, 0, 43, -32, 6, 0, 24][n - 30]
      : [-34, 0, 35][n % 3];
    const lace = grade < 2 ? "" : repeat(grade+4,i=>at(0,0,1,
      path("M-13-36Q0-48 13-36Q0-41-13-36Z",metal,ink,.55)
        + (grade>=4 ? at(0,-42,.62,facets) : ""),360*i/(grade+4)));
    const lotusRing = pathStep ? repeat(grade+5,i=>at(0,0,1,
      path("M0-49Q10-41 0-35Q-10-41 0-49Z",jewel,e.metal,.85)+at(0,-42,.59,facets),
      i*360/(grade+5))) : "";
    const halo =
      lotusRing + lace + ring +
      beads +
      sweep +
      at(0, 0, 1, mirror(plume) + foot, angle) +
      (high ? at(0, 0, 1, mirror(plume), 180 - angle) : "") +
      top +
      (royal ? mirror(at(-36, 0, 0.22, face) + at(-36, 0, 0.53, carved, 85)) : "");
    write(id("avatar_decoration"), 100, 100, at(50, 50, 1, halo));
  }
}

const sql = (x: unknown) => (x == null ? "null" : "'" + String(x).replaceAll("'", "''") + "'");
let seed =
  "begin;\ninsert into public.cosmetic_catalog(id,slug,collection,name,description,slot,rarity,eligibility_type,required_achievement_slug,vip_min_tier,asset_svg,static_fallback_svg,animated,accent_color,secondary_color,display_label,unlock_hint,version,permanent_on_vip_end,metadata) values\n";
seed +=
  prestigeItems
    .map((i) => {
      const svg = "/cosmetics/svg/" + i.id + ".svg";
      return (
        "(" +
        [
          i.id,
          i.slug,
          i.collection,
          i.name,
          i.description,
          i.slot,
          i.rarity,
          i.eligibilityType,
          i.requiredAchievementSlug,
          i.vipMinTier,
          svg,
          svg,
          true,
          i.accentColor,
          i.secondaryColor,
          i.displayLabel,
          i.unlockHint,
          i.version,
          i.permanentOnVipEnd,
          JSON.stringify({ edition: i.edition, motion: i.motion, rank: i.rank, path: pathSteps.find(p=>p.id===i.edition)?.track }),
        ]
          .map(sql)
          .join(",") +
        ")"
      );
    })
    .join(",\n") +
  "\non conflict(id) do update set asset_svg=excluded.asset_svg,static_fallback_svg=excluded.static_fallback_svg,metadata=excluded.metadata where cosmetic_catalog.version=excluded.version;\n";
const pathRows = seed.split("\n").filter(row => row.includes('"path":'));
writeFileSync("supabase/cultivation-seed.sql", "begin;\n" + seed.split("\n").find(row=>row.startsWith("insert into public.cosmetic_catalog")) + "\n" +
  pathRows.join("\n").replace(/,$/,"") + "\non conflict(id) do nothing;\n" +
  "insert into public.cultivation_steps(edition,track,step,chapters,days,min_level) values\n" +
  pathSteps.map(p=>"("+[p.id,p.track,p.step,p.chapters,p.days,p.level].map(sql).join(",")+")").join(",\n")+
  "\non conflict(edition) do update set chapters=excluded.chapters,days=excluded.days,min_level=excluded.min_level;\ncommit;\n");
seed +=
  "insert into public.achievements(slug,name,description,category,rarity,rule_version,is_legacy,catalog_status,reward_cosmetic_ids,eligibility_rules) values\n" +
  editions
    .filter((e) => e.rule)
    .map(
      (e) =>
        "(" +
        [
          sql("quest-" + e.id),
          sql(e.name),
          sql(e.hint),
          sql(e.event ? "seasonal" : "prestige"),
          sql(e.rarity),
          e.id === "winter-wish" ? 4 : 3,
          false,
          "'active_catalog'",
          "array[" +
            prestigeItems
              .filter((i) => i.edition === e.id)
              .map((i) => sql(i.id))
              .join(",") +
            "]::text[]",
          sql(JSON.stringify({ ...e.rule, ...(e.event ? { event: e.event } : {}) })) + "::jsonb",
        ].join(",") +
        ")",
    )
    .join(",\n") +
  "\non conflict(slug) where slug is not null do nothing;\nupdate public.achievements set is_active=false where slug in ('quest-holly-gold','quest-midnight-noel','quest-christmas-sovereign','quest-first-dawn-2027') and rule_version=3;\ncommit;\n";
writeFileSync("supabase/prestige-seed.sql", seed);
writeFileSync(
  "docs/prestige/inventory.csv",
  "ID,Slot,Collection,Rarity,SVG,Motion,Eligibility,Rule\n" +
    COSMETIC_CATALOG.map((i) =>
      [
        i.id,
        i.slot,
        i.collection,
        i.rarity,
        i.assetSvg,
        i.motion || i.effectKind || "engrave",
        i.eligibilityType,
        i.unlockHint,
      ]
        .map((x) => JSON.stringify(x || ""))
        .join(","),
    ).join("\n") +
    "\n",
);
