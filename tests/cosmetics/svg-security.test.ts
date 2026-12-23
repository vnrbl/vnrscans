import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const svgDir = path.resolve("public", "cosmetics", "svg");

test("Every collectible SVG asset is sanitized, valid, and has zero executable content", () => {
  const files = fs.readdirSync(svgDir).filter((f) => f.endsWith(".svg"));
  assert.ok(files.length >= 25, `Expected >=25 SVG assets, got ${files.length}`);

  for (const file of files) {
    const content = fs.readFileSync(path.join(svgDir, file), "utf8");
    assert.match(content, /<svg[^>]+viewBox="[^"]+"/, `${file} missing viewBox`);
    assert.doesNotMatch(content, /<script/i, `${file} contains <script>`);
    assert.doesNotMatch(content, /<foreignObject/i, `${file} contains <foreignObject>`);
    assert.doesNotMatch(content, /\bon[a-z]+\s*=/i, `${file} contains inline event handler`);
    assert.doesNotMatch(content, /javascript:/i, `${file} contains javascript: URI`);
    const withoutXmlns = content.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");
    assert.doesNotMatch(withoutXmlns, /https?:\/\//i, `${file} contains external URL`);
  }
});
