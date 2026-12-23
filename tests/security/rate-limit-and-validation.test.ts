import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  createRateLimiter,
  getClientIp,
  isSafeObjectKey,
} from "../../src/lib/security";
import { POST as rumPost } from "../../src/app/api/rum/route";

describe("Rate limiter & client IP extraction", () => {
  it("enforces max requests and stays bounded under churn", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 3, maxEntries: 5 });
    assert.equal(limiter.check("ip-1").allowed, true);
    assert.equal(limiter.check("ip-1").allowed, true);
    assert.equal(limiter.check("ip-1").allowed, true);
    assert.equal(limiter.check("ip-1").allowed, false);

    for (let i = 0; i < 20; i++) {
      limiter.check(`churn-${i}`);
    }
    assert.ok(limiter.size() <= 5, `Limiter grew beyond maxEntries: ${limiter.size()}`);
  });

  it("prefers cf-connecting-ip over spoofable x-forwarded-for", () => {
    const req = new Request("https://vnrscans.com/api/contact", {
      headers: {
        "cf-connecting-ip": "203.0.113.10",
        "x-forwarded-for": "1.2.3.4, 5.6.7.8",
      },
    });
    assert.equal(getClientIp(req), "203.0.113.10");
  });

  it("blocks prototype pollution keys", () => {
    assert.equal(isSafeObjectKey("__proto__"), false);
    assert.equal(isSafeObjectKey("constructor"), false);
    assert.equal(isSafeObjectKey("prototype"), false);
    assert.equal(isSafeObjectKey("siteName"), true);
  });
});

describe("Input boundary handling on /api/rum", () => {
  it("rejects empty, malformed, and oversized payloads cleanly", async () => {
    const emptyReq = new NextRequest("http://localhost:3000/api/rum", {
      method: "POST",
      body: "",
    });
    assert.equal((await rumPost(emptyReq)).status, 400);

    const badJsonReq = new NextRequest("http://localhost:3000/api/rum", {
      method: "POST",
      body: "{not-json",
    });
    assert.equal((await rumPost(badJsonReq)).status, 400);

    const bigReq = new NextRequest("http://localhost:3000/api/rum", {
      method: "POST",
      body: JSON.stringify({ pad: "x".repeat(5000) }),
    });
    assert.equal((await rumPost(bigReq)).status, 413);
  });
});
