import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { NextRequest } from "next/server";
import {
  SsrfSecurityError,
  ResponseTooLargeError,
  assertSafePublicUrl,
  fetchSafePublicUrl,
  isSafePublicUrl,
} from "../../src/lib/ssrf-guard";
import { GET as proxyImageGet } from "../../src/app/api/proxy/image/route";

describe("SSRF guard (assertSafePublicUrl / isSafePublicUrl)", () => {
  const blockedUrls = [
    "http://localhost/secret",
    "http://localhost.localdomain/",
    "http://sub.localhost/",
    "http://127.0.0.1/",
    "http://127.255.255.254/",
    "http://0.0.0.0/",
    "http://10.0.0.1/",
    "http://172.16.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://100.100.100.200/latest/meta-data/",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://metadata.azure.com/metadata/instance",
    "http://[::1]/",
    "http://[::]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:7f00:1]/",
    "http://[::ffff:169.254.169.254]/",
    "http://[::ffff:a9fe:a9fe]/",
    "http://[fe80::1]/",
    "http://[fc00::1]/",
    "http://[fd12:3456::1]/",
    "http://[64:ff9b::127.0.0.1]/",
    "http://[2001:db8::1]/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0177.0.0.1/",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "https://user:pass@example.com/image.png",
    "http://example.com:6379/",
    "http://internal.corp/admin",
    "http://printer.local/",
  ];

  for (const url of blockedUrls) {
    it(`blocks unsafe URL: ${url}`, () => {
      assert.equal(isSafePublicUrl(url), false);
      assert.throws(() => assertSafePublicUrl(url), SsrfSecurityError);
    });
  }

  const allowedUrls = [
    "https://example.com/cover.webp",
    "https://cdn.example.org:443/ch1/page-1.png",
    "http://images.example.net/a.jpg",
    "https://[2606:4700:4700::1111]/test.png",
  ];

  for (const url of allowedUrls) {
    it(`allows public URL: ${url}`, () => {
      assert.equal(isSafePublicUrl(url), true);
      assert.ok(assertSafePublicUrl(url) instanceof URL);
    });
  }
});

describe("fetchSafePublicUrl redirect and size enforcement", () => {
  it("blocks redirect chain jumping to loopback 127.0.0.1", async () => {
    const server = http.createServer((req, res) => {
      if (req.url === "/hop") {
        res.writeHead(302, { Location: "http://127.0.0.1:9999/secret" });
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      await assert.rejects(
        () =>
          fetchSafePublicUrl(`http://127.0.0.1:${port}/hop`, {
            maxRedirects: 3,
            // Only bypass initial local test server URL; redirect target uses real assertSafePublicUrl
            _validateUrl: (u) => {
              if (u === `http://127.0.0.1:${port}/hop`) return new URL(u);
              return assertSafePublicUrl(u);
            },
          }),
        SsrfSecurityError
      );
    } finally {
      server.close();
    }
  });

  it("rejects responses exceeding maxBytes", async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(Buffer.alloc(2048, 0x41));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      await assert.rejects(
        () =>
          fetchSafePublicUrl(`http://127.0.0.1:${port}/big`, {
            maxBytes: 512,
            _validateUrl: (u) => new URL(u),
          }),
        ResponseTooLargeError
      );
    } finally {
      server.close();
    }
  });
});

describe("GET /api/proxy/image", () => {
  it("returns 400 when url param is missing", async () => {
    const req = new NextRequest("http://localhost:3000/api/proxy/image");
    const res = await proxyImageGet(req);
    assert.equal(res.status, 400);
  });

  it("returns 403 for loopback, metadata, and IPv4-mapped IPv6 URLs", async () => {
    for (const target of [
      "http://127.0.0.1/test.png",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::ffff:127.0.0.1]/test.png",
      "http://[::1]/test.png",
      "file:///etc/passwd",
    ]) {
      const req = new NextRequest(
        `http://localhost:3000/api/proxy/image?url=${encodeURIComponent(target)}`
      );
      const res = await proxyImageGet(req);
      assert.equal(res.status, 403, `Expected 403 for ${target}, got ${res.status}`);
    }
  });
});
