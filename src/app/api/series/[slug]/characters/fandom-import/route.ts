import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { importCharactersFromCustomFandomUrl } from "@/lib/character-fetcher";
import { NO_STORE_HEADERS, verifySupabaseStaffRequest } from "@/lib/security";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,120}$/;
const FANDOM_HOST_RE = /^[a-z0-9][a-z0-9-]{0,62}\.fandom\.com$/i;

const BodySchema = z.object({
  fandomUrl: z.string().trim().min(10).max(300),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    // Only authenticated staff may trigger remote Fandom scraping & cache writes
    const auth = await verifySupabaseStaffRequest(req, ["admin", "moderator", "uploader"]);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    const { slug } = await context.params;
    const normalizedSlug = (slug || "").trim().toLowerCase();
    if (!SLUG_RE.test(normalizedSlug)) {
      return NextResponse.json(
        { error: "Invalid series slug" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = BodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "fandomUrl is required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let fandomUrlObj: URL;
    try {
      fandomUrlObj = new URL(parsed.data.fandomUrl);
    } catch {
      return NextResponse.json(
        { error: "Invalid Fandom URL format" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (
      fandomUrlObj.protocol !== "https:" ||
      fandomUrlObj.username ||
      fandomUrlObj.password ||
      !FANDOM_HOST_RE.test(fandomUrlObj.hostname)
    ) {
      return NextResponse.json(
        { error: "Only https://<wiki>.fandom.com URLs are allowed" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const characters = await importCharactersFromCustomFandomUrl(
      normalizedSlug,
      fandomUrlObj.toString()
    );

    return NextResponse.json(
      {
        success: true,
        count: characters.length,
        characters,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[fandom-import] Error importing from Fandom URL:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to import characters from Fandom" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
