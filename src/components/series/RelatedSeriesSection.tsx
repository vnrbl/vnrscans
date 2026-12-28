"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Compass, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { DiscoverySeriesCard } from "@/components/discovery/DiscoverySeriesCard";
import type {
  DiscoverySeriesItem,
  RelatedSeriesRecommendation,
} from "@/lib/series-discovery";

export interface RelatedSeriesSectionProps {
  slug: string;
  currentSeriesId: string;
  currentSeriesTitle: string;
  currentGenres?: Array<{ name: string; slug: string }>;
  currentTags?: Array<{ name: string; slug: string }>;
  initialItems?: RelatedSeriesRecommendation[];
}

export function RelatedSeriesSection({
  slug,
  currentSeriesId,
  currentSeriesTitle,
  currentGenres = [],
  currentTags = [],
  initialItems,
}: RelatedSeriesSectionProps) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const relatedQ = useQuery<RelatedSeriesRecommendation[]>({
    queryKey: ["series-related-verified", slug],
    initialData: initialItems,
    staleTime: 1000 * 60 * 5,
    queryFn: async ({ signal }) => {
      const res = await fetch(
        `/api/series/${encodeURIComponent(slug)}/related?limit=6`,
        { signal }
      );
      if (!res.ok) return [];
      const json = (await res.json()) as { items?: RelatedSeriesRecommendation[] };
      return Array.isArray(json?.items) ? json.items : [];
    },
  });

  // Bookmark integration (works identically for signed-in users and guests)
  const [guestFavIds, setGuestFavIds] = useState<Set<string>>(new Set());
  const syncGuestBookmarks = useCallback(() => {
    try {
      const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
      setGuestFavIds(new Set(favs.map(String)));
    } catch {}
  }, []);

  useEffect(() => {
    syncGuestBookmarks();
  }, [syncGuestBookmarks]);

  const userBookmarksQ = useQuery({
    queryKey: ["explore-user-bookmarks", user?.id],
    enabled: Boolean(user?.id && isSupabaseConfigured()),
    staleTime: 30_000,
    queryFn: async () => {
      const [libRes, bmRes] = await Promise.all([
        supabase.from("user_library").select("series_id").eq("user_id", user!.id),
        supabase.from("bookmarks").select("series_id").eq("user_id", user!.id),
      ]);
      const ids = new Set<string>();
      for (const r of libRes.data || []) if (r.series_id) ids.add(String(r.series_id));
      for (const r of bmRes.data || []) if (r.series_id) ids.add(String(r.series_id));
      return Array.from(ids);
    },
  });

  const bookmarkedIds = useMemo(() => {
    const set = new Set<string>(guestFavIds);
    for (const id of userBookmarksQ.data || []) set.add(id);
    return set;
  }, [guestFavIds, userBookmarksQ.data]);

  const handleToggleBookmark = useCallback(
    async (series: DiscoverySeriesItem) => {
      const sid = String(series.id);
      const isSaved = bookmarkedIds.has(sid);

      if (!user || !isSupabaseConfigured()) {
        try {
          const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
          const next = isSaved
            ? favs.filter((id) => String(id) !== sid)
            : [...favs, sid];
          localStorage.setItem("vnr_favorites", JSON.stringify(next));
          if (series.slug) {
            if (isSaved) localStorage.removeItem(`mommyscans_bookmark_${series.slug}`);
            else localStorage.setItem(`mommyscans_bookmark_${series.slug}`, "plan_to_read");
          }
          syncGuestBookmarks();
          toast.success(
            isSaved
              ? `Removed ${series.title} from bookmarks`
              : `Saved ${series.title} to shelf`
          );
        } catch {
          toast.error("Could not update bookmark");
        }
        return;
      }

      try {
        if (isSaved) {
          await Promise.all([
            supabase.from("user_library").delete().eq("user_id", user.id).eq("series_id", sid),
            supabase.from("bookmarks").delete().eq("user_id", user.id).eq("series_id", sid),
          ]);
          toast.success(`Removed ${series.title} from library`);
        } else {
          await supabase.from("user_library").upsert(
            {
              user_id: user.id,
              series_id: sid,
              reading_status: "plan_to_read",
            },
            { onConflict: "user_id,series_id" } as any
          );
          toast.success(`Saved ${series.title} to Plan to Read`);
        }
        void qc.invalidateQueries({ queryKey: ["explore-user-bookmarks", user.id] });
        void qc.invalidateQueries({ queryKey: ["library"] });
      } catch (err: any) {
        toast.error(err?.message || "Failed to update library");
      }
    },
    [bookmarkedIds, qc, syncGuestBookmarks, user]
  );

  // Strict client-side guard: never display the current title or duplicate IDs
  const items = useMemo(() => {
    const seen = new Set<string>([String(currentSeriesId), slug.toLowerCase()]);
    const list: RelatedSeriesRecommendation[] = [];
    for (const item of relatedQ.data || []) {
      if (!item?.id || !item?.slug) continue;
      if (seen.has(String(item.id)) || seen.has(item.slug.toLowerCase())) continue;
      seen.add(String(item.id));
      seen.add(item.slug.toLowerCase());
      list.push(item);
    }
    return list;
  }, [currentSeriesId, relatedQ.data, slug]);

  // Build shareable deep-link into /browse pre-seeded with this title's top genres & tags
  const discoverMoreHref = useMemo(() => {
    const params = new URLSearchParams();
    const gSlugs = currentGenres.slice(0, 2).map((g) => g.slug).filter(Boolean);
    const tSlugs = currentTags.slice(0, 2).map((t) => t.slug).filter(Boolean);
    if (gSlugs.length > 0) params.set("genres", gSlugs.join("."));
    else if (tSlugs.length > 0) params.set("tags", tSlugs.join("."));
    const qs = params.toString();
    return qs ? `/browse?${qs}` : "/browse";
  }, [currentGenres, currentTags]);

  if (!relatedQ.isLoading && items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={`Related series to ${currentSeriesTitle}`}
      data-testid="title-related-series-section"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary shrink-0" />
            <h2 className="type-section text-foreground">Related Series</h2>
          </div>
          <p className="mt-0.5 type-meta text-[var(--muted-foreground)]">
            Matched from verified genre, tag, creator, and universe overlap with{" "}
            <span className="font-medium text-foreground">{currentSeriesTitle}</span>.
          </p>
        </div>

        <Link
          href={discoverMoreHref}
          data-testid="related-discover-more-link"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
        >
          <Compass className="h-3.5 w-3.5 text-primary" />
          <span>Discover similar in catalog →</span>
        </Link>
      </div>

      {relatedQ.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[2/3] rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shimmer-dark"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <DiscoverySeriesCard
              key={item.id}
              series={item}
              isBookmarked={bookmarkedIds.has(String(item.id))}
              onToggleBookmark={handleToggleBookmark}
              reasonChips={item.reasonChips}
              explanation={item.explanation}
            />
          ))}
        </div>
      )}
    </section>
  );
}
