"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Loader2, RotateCcw, Search as SearchIcon, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { SectionPagination } from "@/components/SectionPagination";
import { Button } from "@/components/ui/button";
import { DiscoverNextReadPanel } from "@/components/discovery/DiscoverNextReadPanel";
import { DiscoverySeriesCard } from "@/components/discovery/DiscoverySeriesCard";
import {
  DEFAULT_DISCOVERY_PAGE_SIZE,
  countActiveDiscoveryFilters,
  parseDiscoveryUrlParams,
  serializeDiscoveryUrlParams,
  type DiscoveryQueryState,
  type DiscoverySeriesItem,
  type PaginatedDiscoveryResponse,
} from "@/lib/series-discovery";

function SearchUrlObserver({
  onExternalUrlChange,
}: {
  onExternalUrlChange: (qs: string, sp: URLSearchParams) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    onExternalUrlChange(searchParams.toString(), new URLSearchParams(searchParams.toString()));
  }, [onExternalUrlChange, searchParams]);
  return null;
}

function SearchPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { user } = useAuth();
  const searchParams = useSearchParams();

  const [state, setState] = useState<DiscoveryQueryState>(() => {
    if (typeof window !== "undefined") {
      return parseDiscoveryUrlParams(new URLSearchParams(window.location.search));
    }
    return parseDiscoveryUrlParams(new URLSearchParams(searchParams.toString()));
  });
  const stateRef = useRef<DiscoveryQueryState>(state);
  stateRef.current = state;

  const [searchInput, setSearchInput] = useState(state.q);
  const [activeResultIdx, setActiveResultIdx] = useState<number>(-1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCommittedQsRef = useRef<Set<string>>(new Set());
  const restoredScrollKeyRef = useRef<string | null>(null);
  const requestSeqRef = useRef<number>(0);

  // Persist scroll offset per discovery URL so Browser Back restores exact position
  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf = 0;
    const persist = () => {
      try {
        const key = `vnr_search_scroll:${window.location.pathname}${window.location.search}`;
        sessionStorage.setItem(key, JSON.stringify({ scrollY: Math.round(window.scrollY), ts: Date.now() }));
      } catch {
        // Ignore storage quota / privacy-mode errors
      }
    };
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        persist();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Focus "/" shortcut when not typing in an input
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "/" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || active?.isContentEditable) {
        return;
      }
      ev.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Immediate Browser Back / Forward sync via popstate
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      pendingCommittedQsRef.current.clear();
      const parsed = parseDiscoveryUrlParams(new URLSearchParams(window.location.search));
      stateRef.current = parsed;
      setState(parsed);
      setSearchInput(parsed.q);
      setActiveResultIdx(-1);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Sync incoming external Next.js URL changes while ignoring stale async transition echoes
  const handleExternalUrlChange = useCallback((incomingQs: string, sp: URLSearchParams) => {
    if (pendingCommittedQsRef.current.has(incomingQs)) {
      pendingCommittedQsRef.current.delete(incomingQs);
      return;
    }
    if (typeof window !== "undefined") {
      const actualBrowserQs = window.location.search.replace(/^\?/, "");
      if (incomingQs !== actualBrowserQs) {
        return;
      }
    }
    const parsed = parseDiscoveryUrlParams(sp);
    stateRef.current = parsed;
    setState(parsed);
    setSearchInput(parsed.q);
    setActiveResultIdx(-1);
  }, []);

  const commitUrl = useCallback(
    (next: DiscoveryQueryState, historyMode: "push" | "replace") => {
      const qs = serializeDiscoveryUrlParams(next, { queryKeyName: "q" });
      const curQs =
        typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : "";
      if (qs === curQs) return;

      pendingCommittedQsRef.current.add(qs);
      const target = qs ? `${pathname}?${qs}` : pathname;
      if (typeof window !== "undefined") {
        if (historyMode === "replace") {
          window.history.replaceState(window.history.state, "", target);
        } else {
          window.history.pushState(window.history.state, "", target);
        }
      } else if (historyMode === "replace") {
        router.replace(target, { scroll: false });
      } else {
        router.push(target, { scroll: false });
      }
    },
    [pathname, router]
  );

  const updateDiscoveryState = useCallback(
    (
      updater: (prev: DiscoveryQueryState) => DiscoveryQueryState,
      historyMode: "push" | "replace" = "push"
    ) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      setActiveResultIdx(-1);
      commitUrl(next, historyMode);
    },
    [commitUrl]
  );

  // Debounce search text (200ms) -> URL replace so Back doesn't step letter-by-letter
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === state.q.trim()) return;
    const timer = setTimeout(() => {
      updateDiscoveryState((prev) => ({ ...prev, q: trimmed, page: 1 }), "replace");
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput, state.q, updateDiscoveryState]);

  const handleResetAll = useCallback(() => {
    setSearchInput("");
    const reset = parseDiscoveryUrlParams("");
    stateRef.current = reset;
    setState(reset);
    setActiveResultIdx(-1);
    commitUrl(reset, "push");
  }, [commitUrl]);

  // Bookmark integration (signed-in + guest)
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
    const s = new Set<string>(guestFavIds);
    for (const id of userBookmarksQ.data || []) s.add(id);
    return s;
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

  // Paginated server-side discovery query with AbortController + monotonic sequence guard
  const excludeIdsKey = state.hideBookmarked
    ? Array.from(bookmarkedIds).sort().join(",")
    : "";
  const serializedKey = serializeDiscoveryUrlParams(state, {
    queryKeyName: "q",
    includeLimit: true,
  });

  const discoveryQ = useQuery<PaginatedDiscoveryResponse>({
    queryKey: ["paginated-series-discovery", serializedKey, excludeIdsKey],
    staleTime: 30_000,
    placeholderData: (prev) => prev,
    queryFn: async ({ signal }) => {
      const seq = ++requestSeqRef.current;
      const params = new URLSearchParams(serializedKey);
      params.set("limit", String(state.limit || DEFAULT_DISCOVERY_PAGE_SIZE));
      if (state.hideBookmarked && excludeIdsKey) {
        params.set("excludeIds", excludeIdsKey);
      }
      const res = await fetch(`/api/series/discover?${params.toString()}`, { signal });
      if (!res.ok) throw new Error("Failed to fetch discovery results");
      const data = (await res.json()) as PaginatedDiscoveryResponse;
      if (signal.aborted || seq < requestSeqRef.current) {
        // Stale response superseded by a newer query
        throw new DOMException("Stale request superseded", "AbortError");
      }
      return data;
    },
  });

  // Public @reader search when a text query is entered
  const cleanUserTerm = state.q
    .replace(/^@+/, "")
    .replace(/[%_,()"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const isExplicitReaderLookup = state.q.trim().startsWith("@");

  const userResultsQ = useQuery({
    queryKey: ["search-users", cleanUserTerm],
    enabled:
      isSupabaseConfigured() &&
      (isExplicitReaderLookup ? cleanUserTerm.length >= 1 : cleanUserTerm.length >= 2),
    staleTime: 1000 * 60 * 2,
    queryFn: async ({ signal }) => {
      if (!cleanUserTerm) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id,username,display_name,avatar_url,user_level,reading_streak,reader_title")
        .eq("profile_visibility", "public")
        .eq("is_banned", false)
        .or(`username.ilike.%${cleanUserTerm}%,display_name.ilike.%${cleanUserTerm}%`)
        .not("username", "is", null)
        .limit(8)
        .abortSignal(signal);
      if (error) return [];
      return data ?? [];
    },
  });

  const seriesItems = discoveryQ.data?.items ?? [];
  const totalCount = discoveryQ.data?.totalCount ?? 0;
  const activePage = discoveryQ.data?.page ?? state.page;
  const pageSize = discoveryQ.data?.pageSize ?? DEFAULT_DISCOVERY_PAGE_SIZE;
  const activeFilterCount = countActiveDiscoveryFilters(state);

  // If the server clamped an out-of-range `?page=99` deep link down to the last valid page, sync URL cleanly
  useEffect(() => {
    if (
      discoveryQ.data &&
      !discoveryQ.isPlaceholderData &&
      discoveryQ.data.page !== state.page
    ) {
      updateDiscoveryState((prev) => ({ ...prev, page: discoveryQ.data!.page }), "replace");
    }
  }, [discoveryQ.data, discoveryQ.isPlaceholderData, state.page, updateDiscoveryState]);

  // Restore saved scroll offset once discovery results for this URL are ready
  useEffect(() => {
    if (typeof window === "undefined" || discoveryQ.isLoading || discoveryQ.isPlaceholderData) return;
    const key = `vnr_search_scroll:${window.location.pathname}${window.location.search}`;
    if (restoredScrollKeyRef.current === key) return;
    restoredScrollKeyRef.current = key;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const targetY = Number(parsed?.scrollY || 0);
      if (targetY > 40 && Date.now() - Number(parsed?.ts || 0) < 1000 * 60 * 30) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, behavior: "auto" });
        });
      }
    } catch {}
  }, [discoveryQ.isLoading, discoveryQ.isPlaceholderData, serializedKey]);

  const genreCountsMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of discoveryQ.data?.availableGenres || []) {
      m.set(g.slug, g.count);
    }
    return m;
  }, [discoveryQ.data?.availableGenres]);

  useEffect(() => {
    if (activeResultIdx < 0) return;
    const card = document.getElementById(`discover-card-${activeResultIdx}`);
    card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeResultIdx]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && seriesItems.length > 0) {
      e.preventDefault();
      setActiveResultIdx((prev) => (prev + 1) % seriesItems.length);
      return;
    }
    if (e.key === "ArrowUp" && seriesItems.length > 0) {
      e.preventDefault();
      setActiveResultIdx((prev) =>
        prev <= 0 ? seriesItems.length - 1 : prev - 1
      );
      return;
    }
    if (e.key === "Escape") {
      if (activeResultIdx >= 0) {
        e.preventDefault();
        setActiveResultIdx(-1);
      } else if (searchInput) {
        e.preventDefault();
        setSearchInput("");
        updateDiscoveryState((prev) => ({ ...prev, q: "", page: 1 }), "push");
      }
      return;
    }
    if (e.key === "Enter" && activeResultIdx >= 0 && activeResultIdx < seriesItems.length) {
      e.preventDefault();
      const target = seriesItems[activeResultIdx];
      if (target?.slug) {
        router.push(`/title/${target.slug}`);
      }
    }
  };

  return (
    <div className="container mx-auto min-h-[75vh] px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-6 sm:py-8 space-y-6">
      <SearchUrlObserver onExternalUrlChange={handleExternalUrlChange} />

      <DiscoverNextReadPanel
        state={state}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onClearSearch={() => {
          setSearchInput("");
          updateDiscoveryState((prev) => ({ ...prev, q: "", page: 1 }), "push");
        }}
        onUpdateState={(updater) => updateDiscoveryState(updater, "push")}
        onResetAll={handleResetAll}
        genreCounts={genreCountsMap}
        totalResults={totalCount}
        isLoading={discoveryQ.isLoading}
        searchInputRef={searchInputRef}
        onSearchKeyDown={handleSearchKeyDown}
        activeOptionId={
          activeResultIdx >= 0 && activeResultIdx < seriesItems.length
            ? `discover-card-${activeResultIdx}`
            : undefined
        }
      />

      {/* Matching Public Readers (when searching by @username or matching handle) */}
      {(userResultsQ.data?.length ?? 0) > 0 && (
        <section aria-label="Matching readers" className="space-y-2.5">
          <div className="flex items-center gap-2 type-meta font-semibold text-[var(--muted-foreground)]">
            <Users className="h-3.5 w-3.5 text-primary" />
            <span>Readers &amp; Members</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(userResultsQ.data ?? []).map((u: any) => {
              const displayLabel = u.display_name?.trim() || u.username;
              return (
                <Link
                  key={u.user_id}
                  href={`/user/${encodeURIComponent(u.username)}`}
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 hover:bg-[var(--surface-2)] transition-colors"
                >
                  {u.avatar_url ? (
                    <img
                      src={u.avatar_url}
                      alt={displayLabel}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-full object-cover bg-[var(--surface-2)]"
                    />
                  ) : (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] type-control font-bold text-primary">
                      {(displayLabel.charAt(0) || "?").toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate type-card-title font-semibold text-foreground">
                      {displayLabel}
                    </div>
                    <div className="truncate type-meta font-mono tabular-nums text-[var(--muted-foreground)]">
                      @{u.username} · Lv. {u.user_level ?? 1}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Series Discovery Results */}
      {!isExplicitReaderLookup && (
        <section
          aria-label="Series discovery results"
          data-testid="discover-results-section"
          data-fetching={discoveryQ.isFetching ? "true" : "false"}
          className={`space-y-6 transition-opacity duration-150 ${
            discoveryQ.isPlaceholderData && discoveryQ.isFetching ? "opacity-70" : "opacity-100"
          }`}
        >
          {discoveryQ.isLoading ? (
            <div className="grid gap-3 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,142px),1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(168px,1fr))]">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[2/3] rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shimmer-dark"
                />
              ))}
            </div>
          ) : discoveryQ.isError ? (
            <div
              role="alert"
              className="mx-auto max-w-md rounded-2xl border border-destructive/35 bg-[var(--surface-1)] p-8 text-center space-y-3"
            >
              <p className="type-card-title font-semibold text-foreground">
                Could not load discovery results
              </p>
              <p className="type-meta text-[var(--muted-foreground)]">
                Check your connection and retry.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => void discoveryQ.refetch()}
                className="cursor-pointer"
              >
                Retry
              </Button>
            </div>
          ) : seriesItems.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="discover-zero-results"
              className="mx-auto max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-8 sm:p-10 text-center space-y-3"
            >
              <BookOpen className="mx-auto h-8 w-8 text-[var(--muted-foreground)]" />
              <h2 className="type-subheading font-semibold text-foreground">
                {state.verifiedOnly
                  ? "No series match with verified full chapters yet"
                  : state.q.trim()
                    ? `No series found matching "${state.q.trim()}"`
                    : "No series match your active filters"}
              </h2>
              <p className="type-meta text-[var(--text-secondary)]">
                {state.verifiedOnly
                  ? "Incomplete and sample-preview chapters are excluded when 'Verified readable chapters only' is enabled. Turn off that preference or reset filters to view preview entries."
                  : "Try removing an excluded genre, broadening your format or chapter length preferences, or resetting all filters."}
              </p>
              {activeFilterCount > 0 && (
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                  {state.verifiedOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateDiscoveryState(
                          (prev) => ({ ...prev, verifiedOnly: false, page: 1 }),
                          "push"
                        )
                      }
                      className="cursor-pointer"
                    >
                      Include preview entries
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    data-testid="discover-zero-reset-btn"
                    onClick={handleResetAll}
                    className="gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset all filters</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                id="discover-results-grid"
                data-testid="discover-results-grid"
                className="grid gap-3 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,142px),1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(168px,1fr))]"
              >
                {seriesItems.map((item, idx) => (
                  <DiscoverySeriesCard
                    key={item.id}
                    id={`discover-card-${idx}`}
                    series={item}
                    isBookmarked={bookmarkedIds.has(String(item.id))}
                    onToggleBookmark={handleToggleBookmark}
                    isKeyboardActive={idx === activeResultIdx}
                  />
                ))}
              </div>

              {totalCount > pageSize && (
                <SectionPagination
                  currentPage={activePage}
                  totalItems={totalCount}
                  pageSize={pageSize}
                  onPageChange={(nextPage) => {
                    updateDiscoveryState(
                      (prev) => ({ ...prev, page: nextPage }),
                      "push"
                    );
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  itemLabel="series"
                />
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto min-h-[75vh] px-4 py-8 flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Loading Discovery…</span>
        </div>
      }
    >
      <SearchPageContent />
    </Suspense>
  );
}
