import { writeFileSync } from "node:fs";
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const needle = repeat(
  15,
  (i) =>
    '<path d="M' +
    i * 3 +
    " 0l-13 -" +
    (7 + (i % 4)) +
    " M" +
    i * 3 +
    ' 0l-10 8" stroke="' +
    ["#35725a", "#165444", "#689679"][i % 3] +
    '" stroke-width="1.7"/>',
);
const sprig = '<path d="M0 0h46" stroke="#6d5630" stroke-width="2"/>' + needle;
const holly =
  '<path d="M0 0Q-8-13-20-8Q-18-17-34-19Q-22-25-20-31Q-15-24-4-26Q-10-16 2-14Z" fill="#09523c" stroke="#7cac82"/><path d="M0 0L-29-19" stroke="#dbbf72"/>';
const berries = repeat(
  3,
  (i) =>
    '<circle cx="' +
    (i * 7 - 7) +
    '" cy="' +
    (i % 2) * 6 +
    '" r="5" fill="#ad2040" stroke="#61102c"/><circle cx="' +
    (i * 7 - 9) +
    '" cy="' +
    ((i % 2) * 6 - 2) +
    '" r="1.5" fill="#fb9984"/>',
);
const tree = repeat(
  18,
  (i) =>
    '<g transform="translate(' +
    i * 36 +
    " " +
    (10 + 7 * Math.sin(i * 0.7)).toFixed(1) +
    ") rotate(" +
    (i % 2 ? 12 : -15) +
    ')">' +
    sprig +
    "</g>",
);
const lights = repeat(
  12,
  (i) =>
    '<g transform="translate(' +
    (i * 54 + 18) +
    " " +
    (18 + 6 * Math.sin(i * 0.85)).toFixed(1) +
    ')"><path d="M0-10V2" stroke="#daa863"/><path d="M0 0Q7 6 0 12Q-7 6 0 0Z" fill="#fff1bc" stroke="#e5a750"/></g>',
);
const ornaments = repeat(
  3,
  (i) =>
    '<g transform="translate(' +
    (i * 216 + 54) +
    ' 17)">' +
    holly +
    '<g transform="scale(-1 1)">' +
    holly +
    "</g>" +
    berries +
    '<path d="M0 10V22" stroke="#cda761"/><path d="M0 19C-19 30-6 42 0 47C6 42 19 30 0 19Z" fill="' +
    (i === 1 ? "#a0253f" : "#0e513e") +
    '" stroke="#efcc82"/><path d="M-8 29L0 35L8 29M0 20Q-7 31 0 45Q7 31 0 20" fill="none" stroke="#efcc82"/></g>',
);
writeFileSync(
  "public/cosmetics/garland.svg",
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 648 68" width="648" height="68">' +
    tree +
    lights +
    ornaments +
    "</svg>",
);
