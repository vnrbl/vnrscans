import { supabase } from "@/integrations/supabase/client";

/**
 * Cache tags for one series: its title page, followers page, and every
 * chapter page under it. Must match the tags used in src/lib/catalog-cache.ts.
 */
export function seriesCacheTags(slug: string | null | undefined): string[] {
  const clean = (slug || "").trim();
  if (!clean) return [];
  return [`series:${clean}`, `series-chapters:${clean}`];
}

/**
 * Best-effort purge of ISR pages and tagged data cache after an admin write.
 *
 * Uses the signed-in admin's Supabase access token; /api/revalidate verifies
 * the admin role server-side. In demo mode (no real session) this is a no-op
 * and pages still refresh on their normal ISR TTL.
 */
export async function revalidateCatalog(
  tags: string[],
  paths: string[] = []
): Promise<void> {
  const cleanTags = tags.filter(Boolean);
  if (cleanTags.length === 0 && paths.length === 0) return;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch("/api/revalidate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ tags: cleanTags, paths }),
      keepalive: true,
    });
  } catch {
    // Best-effort: ISR TTL still expires on its own.
  }
}
