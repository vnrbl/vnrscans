import sharp from "sharp";
import { readFileSync, mkdirSync } from "node:fs";
import { COSMETIC_CATALOG as items } from "../src/lib/cosmetics/catalog";
import { editions } from "../src/lib/cosmetics/prestige";
const out = "docs/prestige/sheets/";
mkdirSync(out, { recursive: true });
const text = (t: string, w: number, h = 28) =>
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '"><text x="4" y="19" font-family="Georgia" font-size="16" fill="#f2d7a7">' +
      t.replaceAll("&", "&amp;") +
      "</text></svg>",
  );
const slots = [
  "avatar_decoration",
  "profile_frame",
  "nameplate",
  "name_style",
  "tag",
  "title",
  "achievement_badge",
  "profile_effect",
];
const groups = [...new Set(items.filter((i) => i.assetSvg).map((i) => i.collection))];
async function draw() {
  for (let n = 0; n < groups.length; n += 9) {
    const batch = groups.slice(n, n + 9),
      layers: sharp.OverlayOptions[] = [];
    for (const [r, name] of batch.entries()) {
      const y = 36 + r * 154;
      const e = editions.find((i) => i.name === name);
      layers.push(
        { input: text(name, 290), left: 12, top: y + 32 },
        { input: text(e?.rarity || "Archive", 240), left: 12, top: y + 63 },
      );
      for (const [j, s] of slots.entries()) {
        const x = 300 + j * 158;
        if (!r) layers.push({ input: text(s.replace("_", " "), 156), left: x, top: 4 });
        const records = items.filter((i) => i.collection === name && i.slot === s && i.assetSvg);
        for (const [k, m] of records.entries()) {
          const src = "public" + m.assetSvg!;
          if (/<(script|foreignObject)|onload=|href="https?:/i.test(readFileSync(src, "utf8")))
            throw Error(src);
          const img = await sharp(src, { density: 190 })
            .resize(145, Math.floor(106 / records.length), {
              fit: "contain",
              background: "#00000000",
            })
            .png()
            .toBuffer();
          layers.push({ input: img, left: x, top: y + k * Math.floor(106 / records.length) });
          for (const [p, part] of (s === "profile_frame"
            ? ["-compact", "-crest", "-side"]
            : ["-compact"]
          ).entries()) {
            const compact = await sharp(src.replace(".svg", part + ".svg"), { density: 110 })
              .resize(46, 34, { fit: "contain", background: "#00000000" })
              .png()
              .toBuffer();
            layers.push({ input: compact, left: x + 48 * p + 36 * k, top: y + 110 });
          }
        }
      }
    }
    await sharp({
      create: { width: 1570, height: 45 + batch.length * 154, channels: 3, background: "#101921" },
    })
      .composite(layers)
      .webp({ quality: 94 })
      .toFile(out + "inventory-" + n + ".webp");
  }
  for (const [k, rows] of [editions.slice(0, 23), editions.slice(23)].entries()) {
    const layers: sharp.OverlayOptions[] = [];
    for (const [i, e] of rows.entries()) {
      const y = i * 244;
      let x = 260;
      layers.push({ input: text(e.name, 260), left: 5, top: y + 64 });
      for (const dim of [32, 48, 80, 128, 160]) {
        const width = Math.round(dim * 1.48);
        const face = await sharp("public/cosmetics/fox.svg").resize(dim, dim).png().toBuffer();
        const deco = await sharp(
          "public/cosmetics/svg/p-" +
            e.id +
            "-avatar_decoration" +
            (dim <= 48 ? "-compact" : "") +
            ".svg",
          { density: 180 },
        )
          .resize(width, width)
          .png()
          .toBuffer();
        layers.push(
          {
            input: face,
            left: x + Math.floor((width - dim) / 2),
            top: y + 120 - Math.floor(dim / 2),
          },
          { input: deco, left: x, top: y + 120 - Math.floor(width / 2) },
        );
        x += width + 12;
      }
    }
    await sharp({
      create: { width: 1000, height: rows.length * 244 + 64, channels: 3, background: "#101921" },
    })
      .composite(layers)
      .webp({ quality: 94 })
      .toFile(out + "sizes-" + k + ".webp");
  }
}
draw().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
