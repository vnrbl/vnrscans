import { NextRequest, NextResponse } from "next/server";
import {
  ResponseTooLargeError,
  SsrfSecurityError,
  assertSafePublicUrl,
  fetchSafePublicUrl,
} from "@/lib/ssrf-guard";
import {
  RASTER_IMAGE_MIME_TYPES,
  getMediaCacheControl,
  sniffMagicMime,
} from "@/lib/media";

export const dynamic = "force-dynamic";

const MAX_PROXY_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function matchesHost(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export async function GET(req: NextRequest) {
  try {
    const rawUrl = req.nextUrl.searchParams.get("url");
    if (!rawUrl) {
      return new NextResponse("Missing url parameter", { status: 400 });
    }

    // Strict SSRF check before opening any connection
    let parsedUrl: URL;
    try {
      parsedUrl = assertSafePublicUrl(rawUrl);
    } catch {
      return new NextResponse("Invalid or restricted URL", { status: 403 });
    }

    const host = parsedUrl.hostname.toLowerCase();
    const headers: Record<string, string> = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.1",
    };

    if (
      matchesHost(host, "wowpic1.store") ||
      matchesHost(host, "wowpic.store") ||
      matchesHost(host, "comix.to")
    ) {
      headers["Referer"] = "https://comix.to/";
    } else if (matchesHost(host, "pinimg.com") || matchesHost(host, "pinterest.com")) {
      headers["Referer"] = "https://www.pinterest.com/";
    } else {
      headers["Referer"] = `${parsedUrl.origin}/`;
    }

    const { response: upstreamRes, body } = await fetchSafePublicUrl(parsedUrl.toString(), {
      headers,
      maxRedirects: 3,
      maxBytes: MAX_PROXY_IMAGE_BYTES,
      timeoutMs: 15_000,
    });

    if (!upstreamRes.ok) {
      return new NextResponse(`Upstream returned ${upstreamRes.status}`, {
        status: upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502,
      });
    }

    // Explicitly reject active/non-raster upstream content types (HTML, SVG, JS, XML)
    const rawContentType = (upstreamRes.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (
      rawContentType &&
      rawContentType !== "application/octet-stream" &&
      !RASTER_IMAGE_MIME_TYPES.has(rawContentType) &&
      rawContentType !== "image/jpg" &&
      rawContentType !== "image/pjpeg" &&
      rawContentType !== "image/jfif" &&
      rawContentType !== "image/x-png"
    ) {
      return new NextResponse("Unsupported upstream media type", {
        status: 415,
        headers: { "X-Content-Type-Options": "nosniff" },
      });
    }

    // Verify magic bytes strictly — never reflect upstream Content-Type blindly
    const sniffedMime = sniffMagicMime(body);
    if (!sniffedMime || !RASTER_IMAGE_MIME_TYPES.has(sniffedMime)) {
      return new NextResponse("Upstream content is not a valid raster image", {
        status: 415,
        headers: { "X-Content-Type-Options": "nosniff" },
      });
    }

    return new NextResponse(Buffer.from(body), {
      status: 200,
      headers: {
        "Content-Type": sniffedMime,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "cross-origin",
        "Cache-Control": getMediaCacheControl(parsedUrl.toString()),
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    if (err instanceof SsrfSecurityError) {
      return new NextResponse("Invalid or restricted URL", { status: 403 });
    }
    if (err instanceof ResponseTooLargeError) {
      return new NextResponse("Image exceeds size limit", { status: 413 });
    }
    console.error("[ImageProxy] Error proxying image:", err instanceof Error ? err.message : "unknown");
    return new NextResponse("Failed to fetch image", { status: 502 });
  }
}
