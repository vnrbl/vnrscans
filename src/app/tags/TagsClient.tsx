"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Search, Tag as TagIcon, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { parseCategoryFromTagDescription } from "@/lib/atsu-explore-taxonomy";

export type TagItem = {
  id: string;
  name: string;
  slug: string;
  color?: string | null;
  icon?: string | null;
  description?: string | null;
  usage_count?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type TagsInitialData = {
  tags?: TagItem[];
};

const INITIAL_VISIBLE_TAGS = 72;
const LOAD_MORE_STEP = 96;

export function TagsClient({ initialData }: { initialData: TagsInitialData }) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [visibleLimit, setVisibleLimit] = useState<number>(INITIAL_VISIBLE_TAGS);

  const tags = useQuery({
    queryKey: ["tags-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tags")
        .select("*")
        .order("usage_count", { ascending: false });
      if (error) throw error;
      return (data || []) as TagItem[];
    },
    initialData: initialData.tags,
  });

  const allTags = tags.data ?? [];

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of allTags) {
      const cat = parseCategoryFromTagDescription(t.description) || "General";
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
    return [{ name: "All", count: allTags.length }, ...sorted];
  }, [allTags]);

  const filteredTags = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allTags.filter((t) => {
      if (activeCategory !== "All") {
        const cat = parseCategoryFromTagDescription(t.description) || "General";
        if (cat !== activeCategory) return false;
      }
      if (!needle) return true;
      return (
        t.name.toLowerCase().includes(needle) ||
        t.slug.toLowerCase().includes(needle)
      );
    });
  }, [allTags, activeCategory, query]);

  const visibleTags = useMemo(
    () => filteredTags.slice(0, visibleLimit),
    [filteredTags, visibleLimit]
  );

  const remainingCount = Math.max(0, filteredTags.length - visibleTags.length);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 py-8 space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div className="space-y-1.5">
            <p className="type-meta font-mono uppercase tracking-[0.08em] text-[var(--accent-text)]">
              Taxonomy Directory
            </p>
            <h1 className="type-page-title text-foreground flex items-center gap-2.5">
              <TagIcon className="h-6 w-6 text-primary shrink-0" />
              <span>Browse by Tags</span>
            </h1>
            <p className="type-body text-[var(--text-secondary)] max-w-2xl">
              Filter {allTags.length.toLocaleString()} indexed themes, tropes, settings, and formats to jump straight into matching catalog series.
            </p>
          </div>

          <Link
            href="/browse"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 type-control font-medium text-foreground hover:bg-[var(--surface-2)] transition-colors"
          >
            Open Multi-Tag Filter →
          </Link>
        </header>

        {/* Search & Category Strip */}
        <div className="space-y-3">
          <search className="relative max-w-md">
            <label htmlFor="tags-directory-search" className="sr-only">
              Filter tags by keyword
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              id="tags-directory-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(INITIAL_VISIBLE_TAGS);
              }}
              placeholder={`Search ${allTags.length.toLocaleString()} tags...`}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] pl-10 pr-10 text-sm text-foreground placeholder:text-[var(--muted-foreground)] focus:border-primary focus:outline-none transition-colors [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear tag filter"
                onClick={() => {
                  setQuery("");
                  setVisibleLimit(INITIAL_VISIBLE_TAGS);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </search>

          {categories.length > 2 ? (
            <div
              role="tablist"
              aria-label="Tag categories"
              className="flex flex-wrap items-center gap-1.5"
            >
              {categories.map((cat) => {
                const selected = activeCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveCategory(cat.name);
                      setVisibleLimit(INITIAL_VISIBLE_TAGS);
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        selected ? "opacity-90" : "text-[var(--muted-foreground)]"
                      }`}
                    >
                      {cat.count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Tag Directory Grid (Progressively Windowed for < 1,000 DOM Nodes) */}
        <section aria-label="Indexed tags" className="space-y-5">
          {tags.isLoading ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 24 }).map((_, i) => (
                <div
                  key={i}
                  className="h-11 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-1)]"
                />
              ))}
            </div>
          ) : filteredTags.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center space-y-2">
              <p className="type-subheading font-semibold text-foreground">
                No tags match &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="type-control text-[var(--text-secondary)]">
                Clear the search filter or switch to All categories to browse the full taxonomy.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)] font-mono tabular-nums">
                <span>
                  Showing {visibleTags.length.toLocaleString()} of{" "}
                  {filteredTags.length.toLocaleString()} tags
                </span>
                {activeCategory !== "All" ? (
                  <span>Category: {activeCategory}</span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {visibleTags.map((tag) => {
                  const count = Number(tag.usage_count ?? 0);
                  return (
                    <Link
                      key={tag.id}
                      href={`/browse?tags=${encodeURIComponent(tag.slug)}`}
                      className="group flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
                    >
                      <span className="truncate text-xs sm:text-[13px] font-medium text-foreground group-hover:text-[var(--accent-text)] transition-colors">
                        {tag.name}
                      </span>
                      {count > 0 ? (
                        <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                          {count.toLocaleString()}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>

              {remainingCount > 0 ? (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleLimit((prev) => prev + LOAD_MORE_STEP)
                    }
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-1)] px-5 py-2.5 type-control font-semibold text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer tabular-nums"
                  >
                    Show more tags ({remainingCount.toLocaleString()} remaining)
                  </button>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
