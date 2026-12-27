import { NextRequest, NextResponse } from "next/server";
import { RASTER_IMAGE_MIME_TYPES, sniffMagicMime } from "@/lib/media";
import { assertSafePublicUrl, fetchSafePublicUrl } from "@/lib/ssrf-guard";

export const dynamic = "force-dynamic";

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;
const MAX_ICON_BYTES = 256 * 1024;

export async function GET(req: NextRequest) {
  const domain = (req.nextUrl.searchParams.get("domain") || "").trim().toLowerCase();
  if (!domain || domain.length > 180 || !DOMAIN_RE.test(domain) || domain.endsWith(".local")) {
    return new NextResponse(null, { status: 400 });
  }

  // Server-proxied favicon lookup (Google S2 public icon index) so sender servers never see reader IP
  const targetUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  try {
    assertSafePublicUrl(targetUrl);
    const { response, body } = await fetchSafePublicUrl(targetUrl, {
      maxRedirects: 2,
      maxBytes: MAX_ICON_BYTES,
      timeoutMs: 4000,
      headers: {
        Accept: "image/png,image/webp,image/jpeg,image/x-icon,*/*;q=0.5",
      },
    });

    if (!response.ok || body.byteLength < 64) {
      return new NextResponse(null, {
        status: 404,
        headers: { "Cache-Control": "public, max-age=3600" },
      });
    }

    const sniffed = sniffMagicMime(body);
    if (!sniffed || !RASTER_IMAGE_MIME_TYPES.has(sniffed)) {
      return new NextResponse(null, {
        status: 404,
        headers: { "Cache-Control": "public, max-age=3600" },
      });
    }

    return new NextResponse(Buffer.from(body), {
      status: 200,
      headers: {
        "Content-Type": sniffed,
        "Cache-Control": "public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "public, max-age=1800" },
    });
  }
}
