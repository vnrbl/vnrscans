"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useNavigate } from "@/lib/router-compat";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { searchDemoSeries } from "@/data/demo-catalog";
import {
  BookOpen,
  Books,
  Buildings,
  Compass,
  Flame,
  Sparkle,
  Users,
} from "@phosphor-icons/react";
import {
  SearchModal,
  SearchTag,
  SearchResult,
} from "@/components/ui/search-modal";
import {
  buildSeriesSearchOrFilter,
  prepareSearchInput,
  rankSeriesResults,
} from "@/lib/search-utils";
import { canonicalScanlationGroup } from "@/lib/import-source-utils";

type FilterCategory = "all" | "manga" | "manhwa" | "manhua" | "novel" | "users" | "groups";

const seriesTypeLabels: Record<string, string> = {
  manga: "Manga",
  manhwa: "Manhwa",
  manhua: "Manhua",
  novel: "Novel",
};

interface NavbarSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NavbarSearch({ open, onOpenChange }: NavbarSearchProps) {
  const router = useRouter();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>("all");
  const [searching, setSearching] = useState(false);
  const [seriesResults, setSeriesResults] = useState<any[]>([]);
  const [userResults, setUserResults] = useState<any[]>([]);
  const [groupResults, setGroupResults] = useState<string[]>([]);

  // Instant route prefetching when search dialog is opened
  useEffect(() => {
    if (open) {
      router.prefetch("/browse");
      router.prefetch("/rankings");
    }
  }, [open, router]);

  // In-memory search cache for instant sub-millisecond response on backspace/repeat
  const searchCacheRef = useRef<Map<string, { series: any[]; users: any[]; groups: string[] }>>(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);

  // Debounced search with in-memory caching and abort cancellation
  useEffect(() => {
    const rawQ = searchQuery.trim();
    const startsWithAt = rawQ.startsWith("@");
    const cleanUserQ = rawQ.replace(/^@+/, "").trim();
    const minLen = startsWithAt || selectedCategory === "users" ? 1 : 2;
    if (!rawQ || (startsWithAt ? cleanUserQ.length < 1 : rawQ.length < minLen)) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setSeriesResults([]);
      setUserResults([]);
      setGroupResults([]);
      setSearching(false);
      return;
    }

    const prepared = prepareSearchInput(rawQ);
    const cacheKey = `${selectedCategory}:${rawQ.toLowerCase()}`;

    // Instant Cache Hit (0ms latency)
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setSeriesResults(cached.series);
      setUserResults(cached.users);
      setGroupResults(cached.groups);
      setSearching(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const escapeOrTerm = (val: string) =>
      val.replace(/[,()"'\\]/g, " ").replace(/\s+/g, " ").trim();

    const timer = setTimeout(async () => {
      const q = prepared.primaryTerm;
      const safeUserTerm = escapeOrTerm(cleanUserQ || rawQ);
      if (safeUserTerm.length >= 1 || q.length >= 2) {
        setSearching(true);
        try {
          if (!isSupabaseConfigured()) {
            const results = searchDemoSeries(rawQ, selectedCategory);
            if (selectedCategory === "groups") {
              setGroupResults(results as string[]);
              searchCacheRef.current.set(cacheKey, { series: [], users: [], groups: results as string[] });
            } else {
              setSeriesResults(results as any[]);
              searchCacheRef.current.set(cacheKey, { series: results as any[], users: [], groups: [] });
            }
            return;
          }
          if (selectedCategory === "users") {
            if (!safeUserTerm) {
              setUserResults([]);
              return;
            }
            const { data: usersData, error } = await supabase
              .from("profiles")
              .select("user_id,username,display_name,avatar_url,user_level,reading_streak,reader_title").eq("profile_visibility","public").eq("is_banned",false).eq("show_statistics",true)
              .or(`username.ilike.%${safeUserTerm}%,display_name.ilike.%${safeUserTerm}%`)
              .not("username", "is", null)
              .abortSignal(controller.signal)
              .limit(12);

            if (controller.signal.aborted) return;
            if (error) throw error;
            const users = usersData || [];
            setSeriesResults([]);
            setGroupResults([]);
            setUserResults(users);
            searchCacheRef.current.set(cacheKey, { series: [], users, groups: [] });
          } else if (selectedCategory === "groups") {
            const { data: groupsData, error } = await supabase
              .from("series_import_sources")
              .select("scanlation_group")
              .ilike("scanlation_group", `%${q}%`)
              .not("scanlation_group", "is", null)
              .abortSignal(controller.signal)
              .limit(10);

            if (controller.signal.aborted) return;
            if (error) throw error;
            const uniqueGroups = groupsData
              ? (Array.from(
                  new Set(groupsData.map((c: any) => canonicalScanlationGroup(c.scanlation_group)).filter(Boolean))
                ) as string[]).slice(0, 10)
              : [];
            setSeriesResults([]);
            setUserResults([]);
            setGroupResults(uniqueGroups);
            searchCacheRef.current.set(cacheKey, { series: [], users: [], groups: uniqueGroups });
          } else {
            const shouldFetchSeries = !startsWithAt && q.length >= 2;
            const shouldFetchUsers =
              selectedCategory === "all" && safeUserTerm.length >= (startsWithAt ? 1 : 2);

            const seriesPromise = shouldFetchSeries
              ? (() => {
                  const seriesFilter = buildSeriesSearchOrFilter(prepared.terms);
                  let queryBuilder = supabase
                    .from("series")
                    .select("id,slug,title,alternative_titles,description,cover_url,type,rating_average,view_count,is_trending")
                    .eq("is_hidden", false)
                    .or(seriesFilter)
                    .abortSignal(controller.signal);
                  if (selectedCategory !== "all") {
                    queryBuilder = queryBuilder.eq("type", selectedCategory);
                  }
                  return queryBuilder.limit(24);
                })()
              : Promise.resolve({ data: [], error: null } as any);

            const usersPromise = shouldFetchUsers
              ? supabase
                  .from("profiles")
                  .select("user_id,username,display_name,avatar_url,user_level,reading_streak,reader_title").eq("profile_visibility","public").eq("is_banned",false).eq("show_statistics",true)
                  .or(`username.ilike.%${safeUserTerm}%,display_name.ilike.%${safeUserTerm}%`)
                  .not("username", "is", null)
                  .abortSignal(controller.signal)
                  .limit(6)
              : Promise.resolve({ data: [], error: null } as any);

            const [seriesRes, usersRes] = await Promise.all([seriesPromise, usersPromise]);
            if (controller.signal.aborted) return;
            if (seriesRes.error) throw seriesRes.error;

            const ranked = seriesRes.data ? rankSeriesResults(seriesRes.data, prepared).slice(0, 16) : [];
            const users = usersRes.error ? [] : (usersRes.data || []);
            setSeriesResults(ranked);
            setUserResults(users);
            setGroupResults([]);
            searchCacheRef.current.set(cacheKey, { series: ranked, users, groups: [] });
          }
        } catch (err: any) {
          if (err?.name !== "AbortError" && !controller.signal.aborted) {
            console.error("Search error:", err);
          }
        } finally {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        }
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedCategory]);

  const handleClose = () => {
    onOpenChange(false);
    setSearchQuery("");
  };

  const handleNavigateSeries = (slug: string) => {
    handleClose();
    navigate({ to: "/title/$slug", params: { slug } });
  };

  const handleNavigateUser = (username: string) => {
    handleClose();
    navigate({ to: "/user/$username", params: { username } });
  };

  const handleNavigateGroup = (groupName: string) => {
    handleClose();
    navigate({ to: "/browse", search: { group: groupName } });
  };

  // Build Filter Tags ("I'm looking for...")
  const tags: SearchTag[] = useMemo(() => [
    {
      id: "all",
      label: "All",
      icon: <Sparkle className="h-3.5 w-3.5" />,
      active: selectedCategory === "all",
    },
    {
      id: "manhwa",
      label: "Manhwa",
      icon: <Flame className="h-3.5 w-3.5" />,
      active: selectedCategory === "manhwa",
    },
    {
      id: "manga",
      label: "Manga",
      icon: <BookOpen className="h-3.5 w-3.5" />,
      active: selectedCategory === "manga",
    },
    {
      id: "manhua",
      label: "Manhua",
      icon: <Compass className="h-3.5 w-3.5" />,
      active: selectedCategory === "manhua",
    },
    {
      id: "novel",
      label: "Novels",
      icon: <Books className="h-3.5 w-3.5" />,
      active: selectedCategory === "novel",
    },
    {
      id: "users",
      label: "Users",
      icon: <Users className="h-3.5 w-3.5" />,
      active: selectedCategory === "users",
    },
    {
      id: "groups",
      label: "Groups",
      icon: <Buildings className="h-3.5 w-3.5" />,
      active: selectedCategory === "groups",
    },
  ], [selectedCategory]);

  const handleTagClick = (tag: SearchTag) => {
    const tagId = (tag.id || tag.label.toLowerCase()) as FilterCategory;
    setSelectedCategory((prev) => (prev === tagId ? "all" : tagId));
  };

  // Format search results (only when actively queried)
  const results: SearchResult[] = useMemo(() => {
    const rawQ = searchQuery.trim();
    const startsWithAt = rawQ.startsWith("@");
    const minLen = startsWithAt || selectedCategory === "users" ? 1 : 2;
    const isQuerying = startsWithAt ? rawQ.replace(/^@+/, "").trim().length >= 1 : rawQ.length >= minLen;
    if (!isQuerying) {
      return [];
    }

    const formatUser = (u: any): SearchResult => {
      const displayLabel = (u.display_name || "").trim() || u.username;
      return {
        name: displayLabel,
        meta: `@${u.username} • Lv. ${u.user_level || 1} • Streak: ${u.reading_streak || 0}d`,
        avatar: u.avatar_url,
        avatarShape: "circle",
        badge: "USER",
        href: `/user/${encodeURIComponent(u.username)}`,
        actions: [
          {
            icon: <Users className="h-4 w-4" />,
            label: "View Profile",
            onClick: () => handleNavigateUser(u.username),
          },
        ],
      };
    };

    if (selectedCategory === "users") {
      return userResults.map(formatUser);
    }

    if (selectedCategory === "groups") {
      return groupResults.map((g) => ({
        name: g,
        meta: "Scanlation Group • Series Provider",
        avatarShape: "rounded",
        href: `/browse?group=${encodeURIComponent(g)}`,
        actions: [
          {
            icon: <Compass className="h-4 w-4" />,
            label: "Browse Series",
            onClick: () => handleNavigateGroup(g),
          },
        ],
      }));
    }

    const mappedSeries: SearchResult[] = seriesResults.map((series) => {
      const views = series.view_count
        ? series.view_count >= 1000
          ? `${(series.view_count / 1000).toFixed(0)}k views`
          : `${series.view_count} views`
        : "Popular";
      const rating = series.rating_average ? `★ ${Number(series.rating_average).toFixed(1)}` : "★ 4.8";
      const typeLabel = seriesTypeLabels[series.type] || series.type || "Manga";

      return {
        name: series.title,
        meta: `${typeLabel} • ${rating} • ${views}`,
        avatar: series.cover_url,
        avatarShape: "rounded",
        badge: series.is_trending ? "HOT" : undefined,
        href: `/title/${series.slug}`,
        actions: [
          {
            icon: <BookOpen className="h-4 w-4" />,
            label: "Read Series",
            onClick: () => handleNavigateSeries(series.slug),
          },
        ],
      };
    });

    if (selectedCategory === "all" && userResults.length > 0) {
      const mappedUsers = userResults.map(formatUser);
      return startsWithAt
        ? [...mappedUsers, ...mappedSeries]
        : [...mappedUsers, ...mappedSeries];
    }

    return mappedSeries;
  }, [searchQuery, selectedCategory, userResults, groupResults, seriesResults]);

  const handleSubmitQuery = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    handleClose();
    navigate({ to: "/browse", search: { search: trimmed } });
  };

  return (
    <SearchModal
      modal={true}
      open={open}
      onOpenChange={onOpenChange}
      disableClientFilter={true}
      placeholder="Search series, authors, or @users (display name or username)..."
      tags={tags}
      onTagClick={handleTagClick}
      results={results}
      resultsTitle="Search Results"
      resultsCount={results.length}
      defaultQuery={searchQuery}
      loading={searching}
      onQueryChange={setSearchQuery}
      onSubmitQuery={handleSubmitQuery}
      onSelectResult={(res) => {
        if (res.href) {
          handleClose();
          router.push(res.href);
        }
      }}
    />
  );
}

export default NavbarSearch;
