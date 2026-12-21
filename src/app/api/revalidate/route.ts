import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

/**
 * On-demand ISR / data-cache invalidation.
 *
 * Called by:
 *  - admin UI after publishing/editing/deleting a series or chapter
 *    (Authorization: Bearer <supabase access token>, admin role required)
 *  - server-side jobs/webhooks with x-revalidate-secret header
 *
 * Body: { tags?: string[], paths?: string[] }
 */

const MAX_TAGS = 50;
const MAX_PATHS = 20;

// Only catalog tags may be purged from this endpoint.
const ALLOWED_TAG =
  /^(?:series|series-chapters|chapters|chapter|tags|tag|catalog|home|sitemaps)(?::[A-Za-z0-9._\-\/]{1,250})?$/;

function getSupabaseConfig() {
  return {
    url:
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL,
    anonKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

async function verifyAdminToken(token: string): Promise<boolean> {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  if (!url || !anonKey || !serviceKey) return false;
  try {
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error,
    } = await userClient.auth.getUser(token);
    if (error || !user) return false;

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: roles } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);
    return (roles ?? []).some((r: any) => r.role === "admin");
  } catch {
    return false;
  }
}

function hasValidSecret(req: NextRequest): boolean {
  const expected = process.env.REVALIDATE_SECRET || process.env.WEBHOOK_SECRET;
  const provided = req.headers.get("x-revalidate-secret");
  if (!expected || !provided || expected.length !== provided.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

export async function POST(req: NextRequest) {
  try {
    if (!hasValidSecret(req)) {
      const auth = req.headers.get("authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
      if (!token || !(await verifyAdminToken(token))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const body = (await req.json().catch(() => null)) as {
      tags?: unknown;
      paths?: unknown;
    } | null;
    const rawTags: unknown[] = Array.isArray(body?.tags) ? body.tags : [];
    const rawPaths: unknown[] = Array.isArray(body?.paths) ? body.paths : [];

    const tags = Array.from(
      new Set(
        rawTags.filter(
          (t): t is string => typeof t === "string" && ALLOWED_TAG.test(t)
        )
      )
    ).slice(0, MAX_TAGS);

    const paths = Array.from(
      new Set(
        rawPaths.filter(
          (p): p is string =>
            typeof p === "string" &&
            p.startsWith("/") &&
            !p.includes("..") &&
            p.length <= 200
        )
      )
    ).slice(0, MAX_PATHS);

    if (tags.length === 0 && paths.length === 0) {
      return NextResponse.json(
        { error: "No valid tags or paths provided" },
        { status: 400 }
      );
    }

    for (const tag of tags) revalidateTag(tag);
    for (const path of paths) revalidatePath(path);

    return NextResponse.json({ revalidated: true, tags, paths });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Revalidation failed" },
      { status: 500 }
    );
  }
}
