"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { ARTICLE_CATEGORIES, type Article } from "@/lib/articles";

const ARTICLES_PER_PAGE = 8;

interface ArticlesDirectoryProps {
  articles: Article[];
}

function getArticleCovers(article: Article): Array<{ slug: string; title: string; coverUrl: string }> {
  const seen = new Set<string>();
  const out: Array<{ slug: string; title: string; coverUrl: string }> = [];
  for (const sec of article.sections) {
    for (const item of sec.seriesList ?? []) {
      if (!seen.has(item.slug) && item.coverUrl) {
        seen.add(item.slug);
        out.push({ slug: item.slug, title: item.title, coverUrl: item.coverUrl });
      }
    }
  }
  return out;
}

export default function ArticlesDirectory({ articles }: ArticlesDirectoryProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: articles.length };
    articles.forEach((a) => {
      counts[a.category] = (counts[a.category] || 0) + 1;
    });
    return counts;
  }, [articles]);

  const filteredArticles = useMemo(() => {
    return articles.filter((article) => {
      if (selectedCategory !== "All" && article.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = article.title.toLowerCase().includes(q);
        const matchesExcerpt = article.excerpt.toLowerCase().includes(q);
        const matchesTag = article.tags.some((t) => t.toLowerCase().includes(q));
        const matchesSeries = article.sections.some((sec) =>
          (sec.seriesList ?? []).some((s) => s.title.toLowerCase().includes(q))
        );
        if (!matchesTitle && !matchesExcerpt && !matchesTag && !matchesSeries) {
          return false;
        }
      }
      return true;
    });
  }, [articles, selectedCategory, searchQuery]);

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    setCurrentPage(1);
  };

  const showLeadFeature =
    selectedCategory === "All" && !searchQuery.trim() && currentPage === 1 && filteredArticles.length > 0;

  const leadArticle = showLeadFeature ? filteredArticles[0] : null;
  const leadCovers = leadArticle ? getArticleCovers(leadArticle).slice(0, 3) : [];
  const directoryList = showLeadFeature ? filteredArticles.slice(1) : filteredArticles;

  const totalArticles = directoryList.length;
  const totalPages = Math.max(1, Math.ceil(totalArticles / ARTICLES_PER_PAGE));
  const activePage = Math.min(currentPage, totalPages);

  const startIndex = (activePage - 1) * ARTICLES_PER_PAGE;
  const endIndex = Math.min(startIndex + ARTICLES_PER_PAGE, totalArticles);
  const paginatedArticles = directoryList.slice(startIndex, endIndex);

  return (
    <div className="mt-7 space-y-8">
      {/* Toolbar: Search Input & Category Filter Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCategoryChange("All")}
            className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              selectedCategory === "All"
                ? "bg-primary text-primary-foreground"
                : "border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
            }`}
          >
            All ({categoryCounts["All"] || 0})
          </button>
          {ARTICLE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategoryChange(cat)}
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                selectedCategory === cat
                  ? "bg-primary text-primary-foreground"
                  : "border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
              }`}
            >
              {cat} ({categoryCounts[cat] || 0})
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Filter by title, series, or topic…"
            aria-label="Filter articles"
            className="w-full min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-1)] py-2 pl-10 pr-9 text-xs sm:text-sm text-foreground placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Lead Editorial Spread */}
      {leadArticle && (
        <Link
          href={`/articles/${leadArticle.slug}`}
          className="editorial-card group grid grid-cols-1 lg:grid-cols-12 gap-6 items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 sm:p-7 hover:bg-[var(--surface-2)] transition-colors"
        >
          <div className="lg:col-span-7 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)]">
                Featured Dispatch · {leadArticle.category}
              </span>
              <span className="font-mono text-[var(--muted-foreground)]">
                {leadArticle.readingMinutes} min read
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-foreground group-hover:text-[var(--accent-text)] transition-colors leading-tight">
              {leadArticle.title}
            </h2>

            <p
              className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed"
              style={{ textWrap: "pretty" }}
            >
              {leadArticle.excerpt}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)]">
                <span>Read Featured Guide</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </span>
              <span className="font-mono text-[var(--muted-foreground)]">
                Updated {leadArticle.dateModified || leadArticle.datePublished}
              </span>
            </div>
          </div>

          {/* 3-Cover Curated Spine Spread */}
          <div className="lg:col-span-5">
            {leadCovers.length > 0 ? (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {leadCovers.map((c) => (
                  <div
                    key={c.slug}
                    className="relative aspect-[2/3] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]"
                  >
                    <img
                      src={c.coverUrl}
                      alt={c.title}
                      width={180}
                      height={270}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </Link>
      )}

      {/* Directory Grid */}
      {filteredArticles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-10 text-center space-y-3">
          <p className="text-sm sm:text-base text-foreground font-semibold">
            No guides match &ldquo;{searchQuery || selectedCategory}&rdquo;
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            Clear your search filter or switch back to All categories to browse every reading guide.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory("All");
              setSearchQuery("");
              setCurrentPage(1);
            }}
            className="mt-2 inline-flex min-h-[38px] items-center justify-center rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer hover:opacity-95 transition-opacity"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)] border-b border-[var(--border)] pb-2.5 font-mono">
            <span>
              {filteredArticles.length} {filteredArticles.length === 1 ? "guide" : "guides"} in directory
            </span>
            {totalPages > 1 && (
              <span>
                Page {activePage} of {totalPages}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedArticles.map((article) => {
              const covers = getArticleCovers(article);
              return (
                <Link
                  key={article.slug}
                  href={`/articles/${article.slug}`}
                  className="editorial-card group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 hover:bg-[var(--surface-2)] transition-colors space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                        {article.category}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--muted-foreground)]">
                        <Clock className="h-3 w-3" />
                        <span>{article.readingMinutes} min</span>
                      </span>
                    </div>

                    <h2 className="text-lg sm:text-xl font-bold text-foreground group-hover:text-[var(--accent-text)] transition-colors leading-snug">
                      {article.title}
                    </h2>

                    <p
                      className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-3"
                      style={{ textWrap: "pretty" }}
                    >
                      {article.excerpt}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--divider)] flex items-center justify-between gap-3">
                    {covers.length > 0 ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex -space-x-2 shrink-0">
                          {covers.slice(0, 4).map((c) => (
                            <img
                              key={c.slug}
                              src={c.coverUrl}
                              alt={c.title}
                              width={32}
                              height={44}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-10 w-7 rounded-md object-cover ring-2 ring-[var(--surface-1)] bg-[var(--surface-2)]"
                            />
                          ))}
                        </div>
                        <span className="truncate text-[11px] font-mono text-[var(--muted-foreground)]">
                          {covers.length} {covers.length === 1 ? "series" : "series"} linked
                        </span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--muted-foreground)]">
                        <BookOpen className="h-3 w-3" />
                        <span>{article.dateModified || article.datePublished}</span>
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] shrink-0">
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-4 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={activePage === 1}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>

          <div className="flex items-center gap-1">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={`min-h-[36px] min-w-[36px] rounded-xl px-2.5 text-xs font-bold cursor-pointer transition-colors ${
                  activePage === pageNum
                    ? "bg-primary text-primary-foreground"
                    : "border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {pageNum}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={activePage === totalPages}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
