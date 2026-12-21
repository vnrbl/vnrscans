import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoFallbackEnabled } from "@/config/template";
import { DEMO_SERIES_SLUGS, DEMO_TAGS } from "@/data/demo-catalog";

/**
 * Build-time param sources for ISR routes.
 *
 * Why this exists: Next.js only treats a dynamic route as ISR when the route
 * has `generateStaticParams`. Without it the route is rendered dynamically on
 * every request and the `revalidate` export has no effect. Returning a small
 * warm-up set at build time keeps builds fast; every other slug is generated
 * on first request and cached by ISR (dynamicParams defaults to true).
 *
 * Every function is failure-safe: if Supabase is unreachable or a column is
 * missing during a build, it returns [] and the route falls back to on-demand
 * ISR instead of failing the build.
 */

const BUILD_QUERY_TIMEOUT_MS = 8000;

export async function getPopularSeriesSlugs(limit = 50): Promise<string[]> {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled() ? DEMO_SERIES_SLUGS.slice(0, limit) : [];
  }
  try {
    const { data, error } = await supabase
      .from("series")
      .select("slug")
      .eq("is_hidden", false)
      .order("view_count", { ascending: false })
      .limit(limit)
      .abortSignal(AbortSignal.timeout(BUILD_QUERY_TIMEOUT_MS));
    if (error) return [];
    return (data ?? [])
      .map((row: any) => row?.slug)
      .filter((s: unknown): s is string => typeof s === "string" && s.length > 0);
  } catch {
    return [];
  }
}

export async function getPopularTagSlugs(limit = 100): Promise<string[]> {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled()
      ? DEMO_TAGS.map((t) => t.slug).filter(Boolean).slice(0, limit)
      : [];
  }
  try {
    const { data, error } = await supabase
      .from("tags")
      .select("slug")
      .order("usage_count", { ascending: false })
      .limit(limit)
      .abortSignal(AbortSignal.timeout(BUILD_QUERY_TIMEOUT_MS));
    if (error) return [];
    return (data ?? [])
      .map((row: any) => row?.slug)
      .filter((s: unknown): s is string => typeof s === "string" && s.length > 0);
  } catch {
    return [];
  }
}
