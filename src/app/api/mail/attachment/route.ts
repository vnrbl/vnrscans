import { NextResponse } from "next/server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";
import { getMailEdgeConfig } from "@/lib/mail-service";
import { NO_STORE_HEADERS } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const key = url.searchParams.get("key") || "";
  if (!key.startsWith("mail-attachments/") || key.includes("..") || key.includes("\\")) {
    return adminJson({ error: "Invalid attachment storage key" }, 400);
  }

  const { url: edgeUrl, secret } = getMailEdgeConfig();
  if (!secret) {
    return adminJson({ error: "Mail attachment storage secret unavailable" }, 503);
  }

  let upstream: Response;
  try {
    upstream = await fetch(
      `${edgeUrl}/internal/attachment?key=${encodeURIComponent(key)}`,
      {
        headers: { "X-Mail-Worker-Secret": secret },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch (err: any) {
    return adminJson(
      { error: err?.message || "Attachment storage relay unreachable" },
      502
    );
  }

  if (!upstream.ok) {
    return adminJson({ error: "Attachment not found" }, upstream.status);
  }

  const headers = new Headers(NO_STORE_HEADERS);
  headers.set(
    "Content-Type",
    upstream.headers.get("Content-Type") || "application/octet-stream"
  );
  headers.set(
    "Content-Disposition",
    upstream.headers.get("Content-Disposition") || "attachment"
  );
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  headers.set("X-Robots-Tag", "noindex, nofollow");

  return new NextResponse(upstream.body, {
    status: 200,
    headers,
  });
}
