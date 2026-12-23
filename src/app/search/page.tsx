"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { Search as SearchIcon, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SeriesGrid } from "@/components/SeriesGrid";
import { Input } from "@/components/ui/input";
import {
  buildSeriesSearchOrFilter,
  getSearchDisplayTerm,
  prepareSearchInput,
  rankSeriesResults,
} from "@/lib/search-utils";

function SearchPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const q = searchParams.get("q") || "";
  const [value, setValue] = useState(q);
  const prepared = prepareSearchInput(q);
  const displayTerm = getSearchDisplayTerm(q);

  // Sync state if URL changes externally
  useEffect(() => {
    setValue(q);
  }, [q]);

  // Debounced search update to URL query params
  useEffect(() => {
    const t = setTimeout(() => {
      const current = new URLSearchParams(Array.from(searchParams.entries()));
      if (value.trim()) {
        current.set("q", value);
      } else {
        current.delete("q");
      }
      const search = current.toString();
      const query = search ? `?${search}` : "";
      router.replace(`${pathname}${query}`);
    }, 150);
    return () => clearTimeout(t);
  }, [value, router, pathname, searchParams]);

  const cleanUserTerm = q.replace(/^@+/, "").replace(/[,()"'\\]/g, " ").replace(/\s+/g, " ").trim();

  const userResults = useQuery({
    queryKey: ["search-users", cleanUserTerm],
    queryFn: async ({ signal }) => {
      if (!cleanUserTerm) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id,username,display_name,avatar_url,user_level,reading_streak,reader_title")
        .or(`username.ilike.%${cleanUserTerm}%,display_name.ilike.%${cleanUserTerm}%`)
        .not("username", "is", null)
        .limit(12)
        .abortSignal(signal);
      if (error) throw error;
      return data ?? [];
    },
    enabled: q.trim().startsWith("@") ? cleanUserTerm.length >= 1 : cleanUserTerm.length >= 2,
    staleTime: 1000 * 60 * 2,
  });

  const results = useQuery({
    queryKey: ["search", q],
    queryFn: async ({ signal }) => {
      if (!prepared.primaryTerm || prepared.primaryTerm.length < 2) return [];
      const searchFilter = buildSeriesSearchOrFilter(prepared.terms);
      if (!searchFilter) return [];

      const { data, error } = await supabase
        .from("series")
        .select("id,slug,title,alternative_titles,description,cover_url,type,rating_average,status,view_count,author,artist,is_trending")
        .eq("is_hidden", false)
        .or(searchFilter)
        .abortSignal(signal);
      if (error) throw error;
      return rankSeriesResults(data ?? [], prepared);
    },
    enabled: prepared.primaryTerm.length >= 2,
    staleTime: 1000 * 60 * 5,
  });

  return (
    <div className="container mx-auto min-h-[75vh] px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-8">
      <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Search</h1>
      <div className="relative my-6">
        <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Search series, authors, or users by username / display name..."
          className="pl-10 h-12 text-base"
        />
      </div>
      {(userResults.data?.length ?? 0) > 0 && (
        <div className="mb-8 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.14em] text-muted-foreground">
            <Users className="h-3.5 w-3.5 text-primary" />
            <span>Readers &amp; Users</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(userResults.data ?? []).map((u: any) => {
              const displayLabel = u.display_name?.trim() || u.username;
              return (
                <Link
                  key={u.user_id}
                  href={`/user/${encodeURIComponent(u.username)}`}
                  className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 hover:bg-[var(--surface-2)] transition-colors"
                >
                  {u.avatar_url ? (
                    <img
                      src={u.avatar_url}
                      alt={displayLabel}
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 shrink-0 rounded-full object-cover bg-[var(--surface-2)]"
                    />
                  ) : (
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-sm font-bold text-primary">
                      {(displayLabel.charAt(0) || "?").toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-foreground">
                      {displayLabel}
                    </div>
                    <div className="truncate text-xs font-mono text-muted-foreground">
                      @{u.username} • Lv. {u.user_level ?? 1}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
      {prepared.primaryTerm.length >= 2 ? (
        <SeriesGrid
          items={results.data}
          loading={results.isLoading}
          emptyMessage={`No series results for "${displayTerm}"`}
        />
      ) : (userResults.data?.length ?? 0) === 0 ? (
        <p className="text-sm text-muted-foreground">Type at least 2 characters (or @name for readers) or paste a title link.</p>
      ) : null}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="container mx-auto min-h-[75vh] px-4 py-8">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl animate-pulse">Loading Search...</h1>
      </div>
    }>
      <SearchPageContent />
    </Suspense>
  );
}
