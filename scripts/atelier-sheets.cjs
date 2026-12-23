const fs = require("fs"),
  sharp = require("sharp");
const dir = "docs/cosmetics/atelier/";
async function sheet(items, cols, w, h, name) {
  const cells = [];
  for (let i = 0; i < items.length; i++) {
    const left = (i % cols) * (w + 16) + 8,
      top = Math.floor(i / cols) * (h + 46) + 8;
    const label = items[i].replace("theme-", "");
    cells.push(
      {
        input: Buffer.from(
          '<svg width="' +
            w +
            '" height="30" xmlns="http://www.w3.org/2000/svg"><text x="0" y="20" fill="#e4d4a8" font-size="17" font-family="Arial">' +
            label +
            "</text></svg>",
        ),
        left,
        top,
      },
      {
        input: await sharp(dir + items[i] + ".png")
          .resize(w, h, { fit: "contain", background: "#12141c" })
          .png()
          .toBuffer(),
        left,
        top: top + 30,
      },
    );
  }
  await sharp({
    create: {
      width: cols * (w + 16),
      height: Math.ceil(items.length / cols) * (h + 46),
      channels: 3,
      background: "#12141c",
    },
  })
    .composite(cells)
    .png()
    .toFile(dir + name + ".png");
}
Promise.all([
  sheet(["before", "desktop"], 2, 960, 752, "comparison"),
  sheet(
    fs
      .readdirSync(dir)
      .filter((i) => i.startsWith("theme-") && i.endsWith(".png"))
      .map((i) => i.slice(0, -4)),
    3,
    500,
    400,
    "themes",
  ),
]).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
