import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  DEVELOPER_CREDIT_HREF,
  DEVELOPER_CREDIT_NAME,
  DEVELOPER_CREDIT_PREFIX,
} from "../../src/components/footer/DeveloperCredit";
import { isAdminLayoutPath, isReaderLayoutPath } from "../../src/lib/layout";

const ROOT = process.cwd();

test("DeveloperCredit constants and markup enforce exact attribution, secure external anchor, semantic tokens, and reduced-motion", () => {
  assert.equal(DEVELOPER_CREDIT_PREFIX, "Built by");
  assert.equal(DEVELOPER_CREDIT_NAME, "Vnrbl0");
  assert.equal(DEVELOPER_CREDIT_HREF, "https://vnrblzero.monster/");

  const src = fs.readFileSync(
    path.join(ROOT, "src/components/footer/DeveloperCredit.tsx"),
    "utf8"
  );

  // Real semantic anchor with secure external target attributes and no forced navigation/tracking
  assert.match(src, /<a[\s\S]*href=\{DEVELOPER_CREDIT_HREF\}/);
  assert.match(src, /target="_blank"/);
  assert.match(src, /rel="noopener noreferrer"/);
  assert.doesNotMatch(src, /onClick=|window\.open|analytics|gtag|utm_/i);

  // Accessible keyboard focus, reduced motion, and theme-aware semantic tokens
  assert.match(src, /focus-visible:outline/);
  assert.match(src, /motion-reduce:transition-none/);
  assert.match(src, /var\(--muted-foreground\)/);
  assert.match(src, /var\(--foreground\)/);
  assert.match(src, /var\(--accent-text\)/);

  // Anti-slop guard: no loud gradients, shadows, bounce/pulse animations, or badges
  assert.doesNotMatch(src, /bg-gradient|animate-bounce|animate-pulse|shadow-xl|drop-shadow/);
});

test("Shared public footers integrate DeveloperCredit while immersive reader, admin, and mail views exclude the global footer", () => {
  const markopoloSrc = fs.readFileSync(
    path.join(ROOT, "src/components/footer/MarkopoloFooter.tsx"),
    "utf8"
  );
  const selemenSrc = fs.readFileSync(
    path.join(ROOT, "src/components/Footer.tsx"),
    "utf8"
  );
  const providersSrc = fs.readFileSync(
    path.join(ROOT, "src/components/Providers.tsx"),
    "utf8"
  );

  assert.match(markopoloSrc, /<DeveloperCredit\b/);
  assert.match(selemenSrc, /<DeveloperCredit\b/);
  // Confirm Providers gates Footer away from bare (reader) and admin/mail surfaces
  assert.match(providersSrc, /if \(isAdminSurface\)/);
  assert.match(providersSrc, /if \(bare\)/);

  // Reader, Admin, and Mail routes stay strictly excluded from Footer chrome
  assert.equal(isReaderLayoutPath("/title/solo-leveling/chapter-200"), true);
  assert.equal(isReaderLayoutPath("/read/solo-leveling/1"), true);
  assert.equal(isAdminLayoutPath("/admin"), true);
  assert.equal(isAdminLayoutPath("/admin/series"), true);
  assert.equal(isAdminLayoutPath("/mail"), true);

  // Public discovery/landing/title/legal routes retain the shared Footer
  for (const pubRoute of ["/", "/home", "/browse", "/search", "/title/solo-leveling", "/about", "/privacy"]) {
    assert.equal(isReaderLayoutPath(pubRoute), false, `${pubRoute} should not be a bare reader route`);
    assert.equal(isAdminLayoutPath(pubRoute), false, `${pubRoute} should not be an admin route`);
  }
});
