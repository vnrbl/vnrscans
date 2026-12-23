import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectMediaMime,
  isAllowedMediaMime,
  sanitizeMediaPrefix,
  sniffMagicMime,
  validateMediaKey,
} from "../../src/lib/media";
import { sanitizeHtml } from "../../src/lib/html-sanitizer";

describe("Media magic-byte detection & key validation", () => {
  it("rejects HTML/SVG polyglot disguised with image/png header and .png name", () => {
    const htmlBytes = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
    assert.equal(detectMediaMime("evil.png", "image/png", htmlBytes), "");
    assert.equal(detectMediaMime("vector.png", "image/png", svgBytes), "");
    assert.equal(sniffMagicMime(htmlBytes), "");
    assert.equal(sniffMagicMime(svgBytes), "");
  });

  it("detects authentic raster image and video magic bytes", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const gif = new TextEncoder().encode("GIF89a\x01\x00\x01\x00\x00\x00");
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0,
      0x57, 0x45, 0x42, 0x50,
    ]);
    const avif = new Uint8Array([
      0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70,
      0x61, 0x76, 0x69, 0x66,
    ]);
    const mp4 = new Uint8Array([
      0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70,
      0x69, 0x73, 0x6f, 0x6d,
    ]);
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0, 0, 0]);

    assert.equal(detectMediaMime("x.bin", "application/octet-stream", png), "image/png");
    assert.equal(detectMediaMime("x.bin", "application/octet-stream", jpg), "image/jpeg");
    assert.equal(detectMediaMime("x.bin", "application/octet-stream", gif), "image/gif");
    assert.equal(detectMediaMime("x.bin", "application/octet-stream", webp), "image/webp");
    assert.equal(detectMediaMime("x.bin", "application/octet-stream", avif), "image/avif");
    assert.equal(detectMediaMime("x.bin", "application/octet-stream", mp4), "video/mp4");
    assert.equal(detectMediaMime("x.bin", "application/octet-stream", webm), "video/webm");
  });

  it("blocks SVG and restricts video to profile/banner/comment prefixes", () => {
    assert.equal(isAllowedMediaMime("image/svg+xml", "covers/test"), false);
    assert.equal(isAllowedMediaMime("text/html", "avatars/u1"), false);
    assert.equal(isAllowedMediaMime("video/mp4", "chapter-pages/s/c1"), false);
    assert.equal(isAllowedMediaMime("video/mp4", "avatars/u1"), true);
    assert.equal(isAllowedMediaMime("video/webm", "banners/hero"), true);
  });

  it("rejects path traversal, null bytes, backslashes, and disallowed prefixes", () => {
    assert.equal(validateMediaKey("../secret.png"), null);
    assert.equal(validateMediaKey("covers/../avatars/a.png"), null);
    assert.equal(validateMediaKey("covers/a\\b.png"), null);
    assert.equal(validateMediaKey("covers/a\0.png"), null);
    assert.equal(validateMediaKey("/covers/a.png"), null);
    assert.equal(validateMediaKey("unknown/a.png"), null);
    assert.equal(sanitizeMediaPrefix("covers/../../etc"), null);
    assert.equal(validateMediaKey("covers/solo-leveling/123.webp"), "covers/solo-leveling/123.webp");
  });
});

describe("Strict allowlist HTML sanitizer", () => {
  it("strips script, svg, iframe, style, and event-handler XSS vectors", () => {
    const vectors = [
      '<script>alert(1)</script><p>Safe</p>',
      '<svg/onload=alert(1)><p>Safe</p>',
      '<img src="x" onerror="alert(1)" />',
      '<img/src=x/onerror=alert(1)>',
      '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
      '<style>body{background:url(javascript:alert(1))}</style>',
      '<a href="javascript:alert(1)">click</a>',
      '<a href="&#106;avascript:alert(1)">entity</a>',
      '<a href="data:text/html,<script>alert(1)</script>">data</a>',
      '<p style="background:url(https://evil.test/x)">hi</p>',
      '<object data="javascript:alert(1)"></object>',
    ];

    for (const v of vectors) {
      const clean = sanitizeHtml(v);
      assert.doesNotMatch(clean, /<script/i, `script survived in: ${clean}`);
      assert.doesNotMatch(clean, /<svg/i, `svg survived in: ${clean}`);
      assert.doesNotMatch(clean, /<iframe/i, `iframe survived in: ${clean}`);
      assert.doesNotMatch(clean, /<style/i, `style survived in: ${clean}`);
      assert.doesNotMatch(clean, /<object/i, `object survived in: ${clean}`);
      assert.doesNotMatch(clean, /\bon[a-z]+\s*=/i, `event handler survived in: ${clean}`);
      assert.doesNotMatch(clean, /javascript:/i, `javascript: URI survived in: ${clean}`);
      assert.doesNotMatch(clean, /data:text\/html/i, `data:text/html survived in: ${clean}`);
      assert.doesNotMatch(clean, /url\s*\(/i, `CSS url() survived in: ${clean}`);
    }
  });

  it("preserves legitimate novel HTML formatting and safe links/images", () => {
    const input =
      '<p>Hello <strong>world</strong> &amp; <em>friends</em>.</p>' +
      '<blockquote>Quote</blockquote>' +
      '<img src="https://vnrscans.com/p1.webp" alt="Panel 1" width="800" />' +
      '<a href="https://vnrscans.com/home">Home</a>';
    const clean = sanitizeHtml(input);
    assert.match(clean, /<p>Hello <strong>world<\/strong>/);
    assert.match(clean, /<blockquote>Quote<\/blockquote>/);
    assert.match(clean, /<img src="https:\/\/vnrscans\.com\/p1\.webp" alt="Panel 1" width="800" \/>/);
    assert.match(clean, /rel="noopener noreferrer"/);
  });
});
