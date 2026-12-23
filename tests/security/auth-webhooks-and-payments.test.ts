import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  getAllowedSiteOrigin,
  isSafeInternalRedirect,
  safeJsonLd,
  sanitizeHeaderValue,
  timingSafeEqualStr,
} from "../../src/lib/security";
import { POST as webhookNewUserPost } from "../../src/app/api/webhooks/new-user/route";
import { POST as notifySignupPost } from "../../src/app/api/notify-signup/route";
import { POST as fandomImportPost } from "../../src/app/api/series/[slug]/characters/fandom-import/route";
import * as autoUnlockRoute from "../../src/app/api/chapters/auto-unlock/route";
import { GET as templateStatusGet } from "../../src/app/api/template/status/route";
import {
  hmacSha256Base64,
  verifyEsewaResponse,
  verifyKhaltiPayment,
} from "../../src/lib/payment-server";

describe("Origin, redirect, header, and JSON-LD helpers", () => {
  it("blocks spoofed external Origins and returns configured site origin", () => {
    const req = new Request("https://vnrscans.com/api/vip/checkout", {
      headers: { origin: "https://evil.example" },
    });
    assert.equal(getAllowedSiteOrigin(req), "https://vnrscans.com");
  });

  it("allows only strict same-origin relative redirects", () => {
    assert.equal(isSafeInternalRedirect("/home"), "/home");
    assert.equal(isSafeInternalRedirect("/title/solo-leveling?ch=1#comments"), "/title/solo-leveling?ch=1#comments");
    assert.equal(isSafeInternalRedirect("//evil.com"), null);
    assert.equal(isSafeInternalRedirect("/\\evil.com"), null);
    assert.equal(isSafeInternalRedirect("https://evil.com/home"), null);
    assert.equal(isSafeInternalRedirect("javascript:alert(1)"), null);
    assert.equal(isSafeInternalRedirect("/home\r\nSet-Cookie: evil=1"), null);
  });

  it("escapes </script> breakouts in JSON-LD", () => {
    const out = safeJsonLd({ name: '</script><script>alert(1)</script>' });
    assert.doesNotMatch(out, /<\/script>/i);
    assert.match(out, /\\u003c\/script\\u003e/);
  });

  it("strips CRLF injection characters from email headers", () => {
    assert.equal(sanitizeHeaderValue("Hello\r\nBcc: attacker@evil.test"), "Hello Bcc: attacker@evil.test");
  });

  it("performs constant-time equality accurately", () => {
    assert.equal(timingSafeEqualStr("secret123", "secret123"), true);
    assert.equal(timingSafeEqualStr("secret123", "secret124"), false);
    assert.equal(timingSafeEqualStr("short", "longer"), false);
  });
});

describe("Webhook, signup notify, fandom-import, auto-unlock, and template status auth", () => {
  it("fails closed on /api/webhooks/new-user when secret is unset", async () => {
    const prevW = process.env.WEBHOOK_SECRET;
    const prevS = process.env.SUPABASE_WEBHOOK_SECRET;
    delete process.env.WEBHOOK_SECRET;
    delete process.env.SUPABASE_WEBHOOK_SECRET;
    try {
      const req = new NextRequest("http://localhost:3000/api/webhooks/new-user", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "test@example.com", user_id: "00000000-0000-0000-0000-000000000001" }),
      });
      const res = await webhookNewUserPost(req);
      assert.equal(res.status, 503);
      assert.equal(res.headers.get("cache-control"), "no-store, private");
    } finally {
      if (prevW !== undefined) process.env.WEBHOOK_SECRET = prevW;
      if (prevS !== undefined) process.env.SUPABASE_WEBHOOK_SECRET = prevS;
    }
  });

  it("rejects /api/webhooks/new-user with wrong secret (401)", async () => {
    const prevW = process.env.WEBHOOK_SECRET;
    process.env.WEBHOOK_SECRET = "super-secret-value-at-least-16-chars";
    try {
      const req = new NextRequest("http://localhost:3000/api/webhooks/new-user", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-webhook-secret": "wrong-secret",
        },
        body: JSON.stringify({ email: "test@example.com", user_id: "00000000-0000-0000-0000-000000000001" }),
      });
      const res = await webhookNewUserPost(req);
      assert.equal(res.status, 401);
    } finally {
      if (prevW !== undefined) process.env.WEBHOOK_SECRET = prevW;
      else delete process.env.WEBHOOK_SECRET;
    }
  });

  it("rejects unauthenticated /api/notify-signup", async () => {
    const req = new NextRequest("http://localhost:3000/api/notify-signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "victim@example.com" }),
    });
    const res = await notifySignupPost(req);
    assert.ok(res.status === 401 || res.status === 503, `Expected 401/503, got ${res.status}`);
    assert.equal(res.headers.get("cache-control"), "no-store, private");
  });

  it("rejects unauthenticated /api/series/[slug]/characters/fandom-import", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/series/solo-leveling/characters/fandom-import",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fandomUrl: "https://solo-leveling.fandom.com" }),
      }
    );
    const res = await fandomImportPost(req, {
      params: Promise.resolve({ slug: "solo-leveling" }),
    });
    assert.ok(res.status === 401 || res.status === 503, `Expected 401/503, got ${res.status}`);
  });

  it("does not export GET on /api/chapters/auto-unlock and rejects cross-origin POST", async () => {
    assert.equal("GET" in autoUnlockRoute, false);
    const req = new NextRequest("https://vnrscans.com/api/chapters/auto-unlock", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const res = await autoUnlockRoute.POST(req);
    assert.equal(res.status, 401);
  });

  it("omits internal env checks from anonymous GET /api/template/status", async () => {
    const req = new NextRequest("https://vnrscans.com/api/template/status");
    const res = await templateStatusGet(req);
    assert.equal(res.status, 200);
    const data = (await res.json()) as Record<string, unknown>;
    assert.equal("checks" in data, false);
  });
});

describe("Payment verification forgery guards", () => {
  it("rejects forged/unsigned Khalti purchaseOrderId", async () => {
    const prev = process.env.KHALTI_SECRET_KEY;
    process.env.KHALTI_SECRET_KEY = "test_khalti_secret";
    try {
      await assert.rejects(
        () =>
          verifyKhaltiPayment(
            "pidx_123",
            "vip_00000000-0000-0000-0000-000000000001_founder_yearly_1700000000000_deadbeefdeadbeefdeadbeef",
            "00000000-0000-0000-0000-000000000001"
          ),
        /signature|format/i
      );
    } finally {
      if (prev !== undefined) process.env.KHALTI_SECRET_KEY = prev;
      else delete process.env.KHALTI_SECRET_KEY;
    }
  });

  it("rejects eSewa payload missing required signed_field_names or wrong product_code", async () => {
    const prevCode = process.env.ESEWA_PRODUCT_CODE;
    const prevSecret = process.env.ESEWA_SECRET_KEY;
    process.env.ESEWA_PRODUCT_CODE = "EPAYTEST";
    process.env.ESEWA_SECRET_KEY = "esewa_test_secret";
    try {
      const incompletePayload = {
        status: "COMPLETE",
        total_amount: "100",
        transaction_uuid: "vip-00000000-0000-0000-0000-000000000001-supporter-monthly-1700000000000",
        product_code: "EPAYTEST",
        signed_field_names: "total_amount,transaction_uuid,product_code",
        signature: await hmacSha256Base64(
          "total_amount=100,transaction_uuid=vip-00000000-0000-0000-0000-000000000001-supporter-monthly-1700000000000,product_code=EPAYTEST",
          "esewa_test_secret"
        ),
      };
      await assert.rejects(
        () =>
          verifyEsewaResponse(
            Buffer.from(JSON.stringify(incompletePayload)).toString("base64"),
            "00000000-0000-0000-0000-000000000001"
          ),
        /signed_field_names/i
      );

      const wrongProductPayload = {
        transaction_code: "TX123",
        status: "COMPLETE",
        total_amount: "100",
        transaction_uuid: "vip-00000000-0000-0000-0000-000000000001-supporter-monthly-1700000000000",
        product_code: "WRONG_MERCHANT",
        signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code",
      };
      const msg =
        "transaction_code=TX123,status=COMPLETE,total_amount=100,transaction_uuid=vip-00000000-0000-0000-0000-000000000001-supporter-monthly-1700000000000,product_code=WRONG_MERCHANT";
      const signedWrongProduct = {
        ...wrongProductPayload,
        signature: await hmacSha256Base64(msg, "esewa_test_secret"),
      };
      await assert.rejects(
        () =>
          verifyEsewaResponse(
            Buffer.from(JSON.stringify(signedWrongProduct)).toString("base64"),
            "00000000-0000-0000-0000-000000000001"
          ),
        /product code mismatch/i
      );
    } finally {
      if (prevCode !== undefined) process.env.ESEWA_PRODUCT_CODE = prevCode;
      else delete process.env.ESEWA_PRODUCT_CODE;
      if (prevSecret !== undefined) process.env.ESEWA_SECRET_KEY = prevSecret;
      else delete process.env.ESEWA_SECRET_KEY;
    }
  });
});
