import { NextRequest, NextResponse } from "next/server";
import { runWithServerCache } from "@/lib/catalog-cache";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  executeServerSeriesDiscovery,
  parseDiscoveryUrlParams,
  serializeDiscoveryUrlParams,
} from "@/lib/series-discovery";

export async function GET(req: NextRequest) {
  try {
    const url = req.nextUrl;
    const state = parseDiscoveryUrlParams(url.searchParams);

    const rawExclude = url.searchParams.get("excludeIds") || "";
    const excludeSeriesIds = rawExclude
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 200);

    const isPersonalized =
      excludeSeriesIds.length > 0 || req.headers.has("authorization");

    const cacheKey = serializeDiscoveryUrlParams(state, {
      queryKeyName: "q",
      includeLimit: true,
    });

    const payload = isPersonalized
      ? await executeServerSeriesDiscovery(state, {
          excludeSeriesIds,
          signal: req.signal,
        })
      : await runWithServerCache(
          () => executeServerSeriesDiscovery(state),
          ["series-discover-v1", cacheKey],
          { revalidate: 30, tags: ["catalog", "series"] }
        );

    const headers: Record<string, string> = isPersonalized
      ? { ...NO_STORE_HEADERS }
      : {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
          Vary: "Accept-Encoding",
        };

    return NextResponse.json(payload, { status: 200, headers });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      return new NextResponse(null, { status: 499 });
    }
    return NextResponse.json(
      {
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 24,
        totalPages: 1,
        hasMore: false,
        availableGenres: [],
        error: "Failed to run series discovery query",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
