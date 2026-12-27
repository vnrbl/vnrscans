import { NextResponse } from "next/server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";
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

  const edgeUrl = (process.env.MAIL_EDGE_URL || "https://smtp-edge.vnrscans.com").replace(
    /\/+$/,
    ""
  );
  const secret = (process.env.MAIL_WORKER_SECRET || "").trim();
  if (!secret) {
    return adminJson({ error: "Mail attachment storage secret unavailable" }, 503);
  }

  const upstream = await fetch(
    `${edgeUrl}/internal/attachment?key=${encodeURIComponent(key)}`,
    {
      headers: { "X-Mail-Worker-Secret": secret },
      cache: "no-store",
    }
  );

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
