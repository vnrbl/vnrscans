import { NextRequest, NextResponse } from "next/server";
import {
  getLatestUpdates,
  INITIAL_LATEST_UPDATES_LIMIT,
  FULL_LATEST_UPDATES_LIMIT,
} from "@/lib/home-latest";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const raw = Number(request.nextUrl.searchParams.get("limit") ?? INITIAL_LATEST_UPDATES_LIMIT);
  const limit = Math.min(
    Math.max(Number.isFinite(raw) ? Math.trunc(raw) : INITIAL_LATEST_UPDATES_LIMIT, 1),
    FULL_LATEST_UPDATES_LIMIT
  );

  try {
    const series = await getLatestUpdates(limit);
    return NextResponse.json(
      { series },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        },
      }
    );
  } catch {
    return NextResponse.json({ series: [] }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
