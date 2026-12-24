import { writeFileSync } from "node:fs";
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
for (const winter of [false, true]) {
  const background =
    '<defs><linearGradient id="air" x2="0" y2="1"><stop stop-color="' +
    (winter ? "#11263f" : "#040b08") +
    '"/><stop offset="0.55" stop-color="' +
    (winter ? "#1f3e5a" : "#092819") +
    '"/><stop offset="1" stop-color="' +
    (winter ? "#efaf83" : "#156e3f") +
    '"/></linearGradient></defs><rect width="900" height="340" fill="url(#air)"/>' +
    (winter
      ? ""
      : '<path d="M190 0L168 62L196 74L154 152L186 84L158 70ZM710 0L682 58L712 69L668 146L701 77L673 66Z" fill="#2ef284" opacity="0.45"/>');
  const stars = repeat(
    63,
    (i) =>
      '<path d="M' +
      ((i * 3019) % 900) +
      " " +
      ((i * 257) % 175) +
      'l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="#fff3c5" opacity="' +
      ((i % 5) + 2) / 7 +
      '"/>',
  );
  const mountains =
    '<path fill="#20394a" d="M0 191L140 82L175 97L218 70L365 180L494 116L538 160L751 75L900 174V340H0Z"/><path fill="' +
    (winter ? "#a1bacc" : "#23645c") +
    '" d="M62 143L140 82L175 97L218 70L330 160L230 103L260 134L210 104L127 151L162 108L133 117L145 100ZM570 153L751 75L853 143L756 97L771 121L727 107Z"/>';
  const tower = (x, y, s) =>
    '<g transform="translate(' +
    x +
    " " +
    y +
    ") scale(" +
    s +
    ')"><path fill="#101f2a" d="M-27 205V4H-40L0-72L40 4H27V205Z"/><path fill="' +
    (winter ? "#e8dbcd" : "#497d67") +
    '" d="M-40 4L0-72L40 4L0-49L-27 6Z"/>' +
    repeat(
      5,
      (i) =>
        '<path fill="' +
        (winter ? "#ffcd83" : "#90e7bd") +
        '" d="M-16 ' +
        (i * 30 + 20) +
        "v15h6v-15l-3-5ZM8 " +
        (i * 30 + 20) +
        'v15h6v-15l-3-5Z"/>',
    ) +
    "</g>";
  const court =
    repeat(9, (i) => tower(480 + i * 34, 178 - (i % 3) * 17, 0.62 + (i % 3) * 0.18)) +
    tower(609, 103, 1.26) +
    tower(680, 148, 0.92);
  const wood = repeat(
    29,
    (i) =>
      '<g transform="translate(' +
      i * 33 +
      " " +
      (172 + Math.sin(i * 0.33) * 21 + (i % 4) * 10) +
      ") scale(" +
      (1 + (i % 6) * 0.12) +
      ')"><path fill="#092827" d="M0-40L-17 3H-9L-24 30H-15L-34 68H-10V155H10V68H34L15 30H24L9 3H17Z"/><path fill="' +
      (winter ? "#91aeb1" : "#175246") +
      '" d="M0-40L-17 3L0-11L17 3ZM-9 3L-24 30L-3 13L15 23Z"/></g>',
  );
  const ground =
    '<path d="M0 211Q330 320 900 195V340H0Z" fill="' + (winter ? "#9db4be" : "#0a292b") + '"/>';
  const moon = '<circle cx="290" cy="92" r="53" fill="' + (winter ? "#fff1d0" : "#a8dabe") + '"/>';
  writeFileSync(
    "public/cosmetics/" + (winter ? "noel" : "keep") + ".svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 340">' +
      background +
      stars +
      moon +
      mountains +
      court +
      wood +
      ground +
      "</svg>",
  );
}
