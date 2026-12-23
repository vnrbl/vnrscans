import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const MAX_BODY_BYTES = 4096;

const ROUTE_GROUPS = [
  "/",
  "/home",
  "/browse",
  "/novels",
  "/rankings",
  "/search",
  "/tags",
  "/vip",
  "/library",
  "/profile",
  "/admin",
  "/title/[slug]",
  "/title/[slug]/[chapter]",
  "/other",
] as const;

const RumEventSchema = z.object({
  name: z.enum(["LCP", "INP", "CLS", "TTFB", "FCP"]),
  value: z.number().finite().min(0).max(120000),
  rating: z.enum(["good", "needs-improvement", "poor"]),
  routeGroup: z.enum(ROUTE_GROUPS),
  navType: z.string().max(32).optional(),
  deviceMemoryBucket: z.enum(["unknown", "<=2", "3-4", "8+"]).optional(),
  coresBucket: z.enum(["unknown", "<=2", "3-4", "5-8", "8+"]).optional(),
  effectiveType: z.enum(["unknown", "slow-2g", "2g", "3g", "4g"]).optional(),
});

const RumPayloadSchema = z.object({
  events: z.array(RumEventSchema).min(1).max(12),
});

export async function POST(req: NextRequest) {
  const lenHeader = req.headers.get("content-length");
  if (lenHeader && Number(lenHeader) > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  let raw = "";
  try {
    raw = await req.text();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!raw || raw.length > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: raw.length > MAX_BODY_BYTES ? 413 : 400 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const parsed = RumPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return new NextResponse(null, { status: 400 });
  }

  // Emit via console.warn so next.config.ts removeConsole (which keeps error/warn)
  // preserves structured logs for Cloudflare Workers Observability.
  for (const ev of parsed.data.events) {
    console.warn(JSON.stringify({ type: "rum", ...ev }));
  }

  return new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}
