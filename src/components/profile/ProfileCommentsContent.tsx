"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { DEMO_SERIES } from "@/data/demo-catalog";
import {
  fetchMomentsByIds,
  getDemoSeedMoments,
  type MomentRecord,
} from "@/lib/moments";
import { MomentChip } from "@/components/moments/MomentsGrid";

type CommentSource = "comics" | "novels" | "community";
type CommentKind = "comment" | "reply";
type CommentSort = "latest" | "oldest" | "top" | "worst";

interface MyCommentItem {
  id: string;
  content: string;
  created_at: string;
  parent_id: string | null;
  parent_snippet?: string | null;
  parent_username?: string | null;
  series_id: string | null;
  series_title: string | null;
  series_slug: string | null;
  series_type: string | null;
  chapter_id: string | null;
  chapter_number: number | null;
  source: CommentSource;
  kind: CommentKind;
  moment_id?: string | null;
  moment?: MomentRecord | null;
  upvotes: number;
  downvotes: number;
  replies_received: number;
}

interface MyCommentsPayload {
  items: MyCommentItem[];
  demo: boolean;
}

function titleCase(value: string): string {
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function buildDemoComments(): MyCommentItem[] {
  const contents = [
    "That panel reveal was unreal — the wait was absolutely worth it.",
    "The art in this chapter hit a whole new level. Every double spread is wallpaper material.",
    "Honestly the pacing here is so much better than the previous arc.",
    "Wait, did anyone else catch the foreshadowing on page 7?",
    "Chapter ended on the worst cliffhanger and I respect it completely.",
    "The translation notes really helped this scene land.",
    "I need the next chapter yesterday. This is peak fiction.",
    "Reading this in one sitting was a mistake because now I have to wait.",
    "The character writing keeps getting sharper every arc.",
    "That callback to chapter one was such a clean payoff.",
    "Novel readers, please stop spoiling the comments!",
    "Adding this to my favorites immediately.",
    "The fight choreography flowed so well in this one.",
    "Who else reread the whole series after that reveal?",
    "Genuinely one of the best chapters this year.",
    "The quiet moments between the action are what make this series special.",
  ];
  const sources: CommentSource[] = ["comics", "novels", "community"];
  const baseMs = Date.UTC(2026, 11, 18, 16, 0, 0);

  return contents.map((content, idx) => {
    const series = DEMO_SERIES[idx % DEMO_SERIES.length];
    const source = sources[idx % sources.length];
    const isReply = idx % 4 === 1;
    const chapter = series.chapters?.[0];
    return {
      id: `demo-comment-${idx + 1}`,
      content,
      created_at: new Date(baseMs - idx * 6100 * 1000 * 7).toISOString(),
      parent_id: isReply ? `demo-parent-${idx}` : null,
      parent_snippet: isReply ? "The foreshadowing in this series is always intentional." : null,
      parent_username: isReply ? ["kayns", "mirai", "tsuki"][idx % 3] : null,
      series_id: source === "community" && idx % 2 === 0 ? null : series.id,
      series_title:
        source === "community" && idx % 2 === 0 ? null : series.title,
      series_slug: source === "community" && idx % 2 === 0 ? null : series.slug,
      series_type:
        source === "novels"
          ? "novel"
          : source === "community"
            ? null
            : "manhwa",
      chapter_id: source === "community" ? null : `${series.id}-ch-1`,
      chapter_number: source === "community" ? null : chapter?.chapter_number || 1,
      source,
      kind: isReply ? "reply" : "comment",
      upvotes: (idx * 11 + 5) % 67,
      downvotes: idx % 7 === 3 ? (idx % 4) + 1 : idx % 3,
      replies_received: isReply ? 0 : (idx * 5 + 2) % 13,
    };
  });
}

async function fetchMyComments(userId: string): Promise<MyCommentsPayload> {
  if (!isSupabaseConfigured() || userId.startsWith("demo-")) {
    const seeds = getDemoSeedMoments();
    const items = buildDemoComments().map((item, idx) =>
      idx < 2 && seeds[idx]
        ? { ...item, moment_id: seeds[idx].id, moment: seeds[idx] }
        : item
    );
    return { items, demo: true };
  }

  const { data: myRows, error: myErr } = await (supabase.from("comments") as any)
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (myErr) throw new Error(myErr.message || "Couldn't load your comments");
  const mine = (myRows || []) as any[];
  if (mine.length === 0) return { items: [], demo: false };

  const myIds = mine.map((c) => c.id);
  const parentIds = Array.from(
    new Set(mine.map((c) => c.parent_id).filter(Boolean) as string[])
  );
  const chapterIds = Array.from(
    new Set(mine.map((c) => c.chapter_id).filter(Boolean) as string[])
  );

  const [reactionsRes, repliesRes, parentsRes] = await Promise.all([
    (supabase.from("comment_reactions") as any)
      .select("comment_id,reaction_type")
      .in("comment_id", myIds),
    (supabase.from("comments") as any)
      .select("id,parent_id")
      .in("parent_id", myIds),
    parentIds.length > 0
      ? (supabase.from("comments") as any)
          .select("id,content,user_id")
          .in("id", parentIds)
      : Promise.resolve({ data: [], error: null } as any),
  ]);
  if (reactionsRes.error) throw new Error(reactionsRes.error.message || "Couldn't load your comments");
  if (repliesRes.error) throw new Error(repliesRes.error.message || "Couldn't load your comments");
  if (parentsRes.error) throw new Error(parentsRes.error.message || "Couldn't load your comments");

  const parents = (parentsRes.data || []) as Array<{
    id: string;
    content: string;
    user_id: string;
  }>;
  const parentById = new Map(parents.map((p) => [p.id, p]));
  const parentUserIds = Array.from(new Set(parents.map((p) => p.user_id).filter(Boolean)));

  const [chaptersRes, parentProfilesRes] = await Promise.all([
    chapterIds.length > 0
      ? (supabase.from("chapters") as any)
          .select("id,chapter_number,series_id")
          .in("id", chapterIds)
      : Promise.resolve({ data: [], error: null } as any),
    parentUserIds.length > 0
      ? (supabase.from("profiles") as any)
          .select("user_id,username")
          .in("user_id", parentUserIds)
      : Promise.resolve({ data: [], error: null } as any),
  ]);
  if (chaptersRes.error) throw new Error(chaptersRes.error.message || "Couldn't load your comments");

  const chapters = (chaptersRes.data || []) as Array<{
    id: string;
    chapter_number: number;
    series_id: string;
  }>;
  const chapterById = new Map(chapters.map((ch) => [ch.id, ch]));
  const parentUsernameById = new Map<string, string>(
    ((parentProfilesRes.data || []) as any[]).map((p) => [p.user_id, p.username])
  );

  const seriesIds = Array.from(
    new Set(
      [
        ...mine.map((c) => c.series_id),
        ...chapters.map((ch) => ch.series_id),
      ].filter(Boolean) as string[]
    )
  );

  const { data: seriesRows, error: seriesErr } =
    seriesIds.length > 0
      ? await (supabase.from("series") as any)
          .select("id,title,slug,type")
          .in("id", seriesIds)
      : { data: [], error: null };
  if (seriesErr) throw new Error(seriesErr.message || "Couldn't load your comments");
  const seriesById = new Map<string, { id: string; title: string; slug: string; type: string }>(
    ((seriesRows || []) as any[]).map((s) => [s.id, s])
  );

  const reactions = (reactionsRes.data || []) as Array<{
    comment_id: string;
    reaction_type: string;
  }>;
  const upvotesById = new Map<string, number>();
  const downvotesById = new Map<string, number>();
  for (const r of reactions) {
    if (r.reaction_type === "like") {
      upvotesById.set(r.comment_id, (upvotesById.get(r.comment_id) || 0) + 1);
    } else if (r.reaction_type === "angry" || r.reaction_type === "sad") {
      downvotesById.set(r.comment_id, (downvotesById.get(r.comment_id) || 0) + 1);
    }
  }
  const repliesById = new Map<string, number>();
  for (const reply of (repliesRes.data || []) as Array<{ parent_id: string }>) {
    repliesById.set(reply.parent_id, (repliesById.get(reply.parent_id) || 0) + 1);
  }

  const items: MyCommentItem[] = mine.map((c) => {
    const chapter = c.chapter_id ? chapterById.get(c.chapter_id) : null;
    const seriesId = c.series_id || chapter?.series_id || null;
    const series = seriesId ? seriesById.get(seriesId) : null;
    const parent = c.parent_id ? parentById.get(c.parent_id) : null;
    const source: CommentSource = !c.chapter_id
      ? "community"
      : series?.type === "novel"
        ? "novels"
        : "comics";
    return {
      id: c.id,
      content: String(c.content || ""),
      created_at: String(c.created_at || new Date().toISOString()),
      parent_id: c.parent_id || null,
      parent_snippet: parent?.content ? String(parent.content).slice(0, 140) : null,
      parent_username: parent ? parentUsernameById.get(parent.user_id) || null : null,
      series_id: seriesId,
      series_title: series?.title || null,
      series_slug: series?.slug || null,
      series_type: series?.type || null,
      chapter_id: c.chapter_id || null,
      chapter_number: chapter ? Number(chapter.chapter_number) : null,
      source,
      kind: c.parent_id ? "reply" : "comment",
      upvotes: upvotesById.get(c.id) || 0,
      downvotes: downvotesById.get(c.id) || 0,
      replies_received: repliesById.get(c.id) || 0,
    };
  });

  const momentMap = await fetchMomentsByIds(mine.map((c) => c.moment_id));
  const itemsWithMoments = items.map((item, idx) => {
    const raw = mine[idx];
    const momentId = raw?.moment_id ? String(raw.moment_id) : null;
    return {
      ...item,
      moment_id: momentId,
      moment: momentId ? momentMap.get(momentId) || null : null,
    };
  });

  return { items: itemsWithMoments, demo: false };
}

const SOURCE_META: Record<CommentSource, { label: string; className: string }> = {
  comics: {
    label: "Comics",
    className: "border-purple-400/35 bg-purple-500/15 text-purple-200",
  },
  novels: {
    label: "Novels",
    className: "border-sky-400/35 bg-sky-500/15 text-sky-200",
  },
  community: {
    label: "Community",
    className: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
  },
};

function commentDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ProfileCommentsContent() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [sourceFilter, setSourceFilter] = useState<"all" | CommentSource>("all");
  const [kindFilter, setKindFilter] = useState<"all" | CommentKind>("all");
  const [sort, setSort] = useState<CommentSort>("latest");
  const [page, setPage] = useState(1);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [demoRemoved, setDemoRemoved] = useState<Set<string>>(new Set());

  const commentsQ = useQuery({
    queryKey: ["profile-comments", user?.id],
    queryFn: async () => {
      if (!user?.id) throw new Error("Couldn't load your comments");
      return fetchMyComments(user.id);
    },
    enabled: true,
    staleTime: 30_000,
    retry: false,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sourceFilter, kindFilter, sort]);

  const allItems = useMemo(() => {
    const items = commentsQ.data?.items || [];
    return items.filter((item) => !deletedIds.has(item.id) && !demoRemoved.has(item.id));
  }, [commentsQ.data, deletedIds, demoRemoved]);

  const kpis = useMemo(() => {
    let upvotes = 0;
    let downvotes = 0;
    let replies = 0;
    for (const item of allItems) {
      upvotes += item.upvotes;
      downvotes += item.downvotes;
      replies += item.replies_received;
    }
    return { total: allItems.length, upvotes, downvotes, replies };
  }, [allItems]);

  const filteredSorted = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (sourceFilter !== "all" && item.source !== sourceFilter) return false;
      if (kindFilter !== "all" && item.kind !== kindFilter) return false;
      if (q) {
        const hay = `${item.content} ${item.series_title || ""} ${item.parent_snippet || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      const scoreA = a.upvotes - a.downvotes;
      const scoreB = b.upvotes - b.downvotes;
      if (sort === "top") {
        return scoreB - scoreA || Date.parse(b.created_at) - Date.parse(a.created_at);
      }
      if (sort === "worst") {
        return scoreA - scoreB || Date.parse(b.created_at) - Date.parse(a.created_at);
      }
      if (sort === "oldest") {
        return Date.parse(a.created_at) - Date.parse(b.created_at);
      }
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
  }, [allItems, debouncedSearch, sourceFilter, kindFilter, sort]);

  const PAGE_SIZE = 6;
  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleDelete = async (item: MyCommentItem) => {
    if (deletingId) return;
    if (confirmId !== item.id) {
      setConfirmId(item.id);
      window.setTimeout(() => setConfirmId((cur) => (cur === item.id ? null : cur)), 3200);
      return;
    }
    setDeletingId(item.id);
    try {
      if (commentsQ.data?.demo || item.id.startsWith("demo-comment-") || !isSupabaseConfigured()) {
        setDemoRemoved((prev) => new Set(prev).add(item.id));
      } else {
        const { error } = await (supabase.from("comments") as any)
          .delete()
          .eq("id", item.id)
          .eq("user_id", user?.id);
        if (error) throw new Error(error.message);
        setDeletedIds((prev) => new Set(prev).add(item.id));
      }
      toast.success("Comment removed");
      setConfirmId(null);
    } catch (err: any) {
      toast.error(err?.message || "Could not remove this comment");
    } finally {
      setDeletingId(null);
    }
  };

  const selectClass =
    "h-9 rounded-xl border border-white/10 bg-black/30 px-2.5 text-xs font-medium text-neutral-200 outline-none transition-colors focus:border-purple-500/60";

  return (
    <div className="min-h-screen pb-24">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to profile
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-xl sm:text-2xl font-black text-white">
              <MessageSquare className="h-5 w-5 text-purple-300" />
              My Comments
            </h1>
            <p className="mt-1 text-xs text-neutral-400">
              Manage your chapter comments, replies and community posts in one place.
            </p>
          </div>
          {commentsQ.data?.demo && (
            <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-200">
              Demo data
            </span>
          )}
        </div>

        {commentsQ.isLoading ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
                />
              ))}
            </div>
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
              />
            ))}
          </div>
        ) : commentsQ.isError ? (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-12 text-center">
            <p className="text-sm font-semibold text-rose-200">Couldn&apos;t load your comments</p>
            <p className="mt-1 text-xs text-neutral-400">
              Check your connection and try again in a moment.
            </p>
            <button
              type="button"
              onClick={() => commentsQ.refetch()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${commentsQ.isFetching ? "animate-spin" : ""}`} />
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: "Comments", value: kpis.total, icon: MessageSquare, tint: "text-purple-300" },
                { label: "Upvotes", value: kpis.upvotes, icon: ThumbsUp, tint: "text-emerald-300" },
                { label: "Downvotes", value: kpis.downvotes, icon: ThumbsDown, tint: "text-rose-300" },
                { label: "Replies Received", value: kpis.replies, icon: MessageSquare, tint: "text-sky-300" },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-white/10 bg-[#121218] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                    <span>{card.label}</span>
                    <card.icon className={`h-3.5 w-3.5 ${card.tint}`} />
                  </div>
                  <div className="mt-1.5 text-xl font-black text-white tabular-nums">
                    {card.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#111116]/90 p-4 space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search your comments, series or parent comment..."
                  className="h-10 w-full rounded-xl border border-white/10 bg-black/30 pl-9 pr-3 text-sm text-white placeholder:text-neutral-500 outline-none transition-colors focus:border-purple-500/60"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as any)}
                  aria-label="Filter by source"
                  className={selectClass}
                >
                  <option value="all">All sources</option>
                  <option value="comics">Comics</option>
                  <option value="novels">Novels</option>
                  <option value="community">Community</option>
                </select>
                <select
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as any)}
                  aria-label="Filter by type"
                  className={selectClass}
                >
                  <option value="all">Comments &amp; Replies</option>
                  <option value="comment">Comments</option>
                  <option value="reply">Replies</option>
                </select>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as CommentSort)}
                  aria-label="Sort comments"
                  className={`${selectClass} col-span-2 sm:col-span-1`}
                >
                  <option value="latest">Latest</option>
                  <option value="oldest">Oldest</option>
                  <option value="top">Top</option>
                  <option value="worst">Worst</option>
                </select>
              </div>
            </div>

            {filteredSorted.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 px-4 py-12 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-purple-500/30 bg-purple-500/15 text-purple-200">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-neutral-200">
                  {allItems.length === 0
                    ? "You haven't posted any comments yet."
                    : "No comments match your filters."}
                </p>
                <p className="mt-1 text-xs text-neutral-400">
                  {allItems.length === 0
                    ? "Join the discussion on any chapter or series page."
                    : "Try a different search or clear the source and type filters."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pageItems.map((item) => {
                  const sourceMeta = SOURCE_META[item.source];
                  const href = item.series_slug
                    ? `/title/${encodeURIComponent(item.series_slug)}`
                    : null;
                  const isConfirming = confirmId === item.id;
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-white/10 bg-[#121218] p-4 transition-colors hover:border-white/20"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${sourceMeta.className}`}
                        >
                          {sourceMeta.label}
                        </span>
                        {item.kind === "reply" && (
                          <span className="rounded-full border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[10px] font-mono font-semibold text-neutral-300">
                            Reply
                          </span>
                        )}
                        {item.series_title &&
                          (href ? (
                            <Link
                              href={href}
                              className="truncate text-xs font-bold text-neutral-100 transition-colors hover:text-purple-300"
                            >
                              {item.series_title}
                            </Link>
                          ) : (
                            <span className="truncate text-xs font-bold text-neutral-100">
                              {item.series_title}
                            </span>
                          ))}
                        {item.chapter_number != null && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-400">
                            <BookOpen className="h-3 w-3" />
                            Ch. {item.chapter_number}
                          </span>
                        )}
                        <span className="ml-auto text-[11px] font-mono text-neutral-500">
                          {commentDate(item.created_at)}
                        </span>
                      </div>

                      {item.parent_snippet && (
                        <div className="mt-3 rounded-xl border-l-2 border-purple-500/50 bg-black/25 px-3 py-2 text-xs text-neutral-400">
                          <span className="font-semibold text-neutral-300">
                            {item.parent_username ? `@${item.parent_username}` : "Reply to"}:
                          </span>{" "}
                          <span className="line-clamp-2">{item.parent_snippet}</span>
                        </div>
                      )}

                      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-100">
                        {item.content}
                      </p>

                      {item.moment && (
                        <div className="mt-2.5">
                          <MomentChip moment={item.moment} seriesSlug={item.series_slug} />
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-neutral-400">
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="h-3.5 w-3.5 text-emerald-300/80" />
                            {item.upvotes} upvotes
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ThumbsDown className="h-3.5 w-3.5 text-rose-300/80" />
                            {item.downvotes} downvotes
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="h-3.5 w-3.5 text-sky-300/80" />
                            {item.replies_received} replies received
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          disabled={deletingId === item.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                            isConfirming
                              ? "bg-rose-600 text-white"
                              : "text-neutral-500 hover:bg-rose-500/15 hover:text-rose-300"
                          }`}
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          {isConfirming ? "Confirm remove" : "Remove"}
                        </button>
                      </div>
                    </article>
                  );
                })}

                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                      className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:bg-white/[0.1] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    <span className="text-[11px] font-mono text-neutral-400">
                      Page {safePage} of {totalPages} · {filteredSorted.length} results
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage >= totalPages}
                      className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:bg-white/[0.1] disabled:opacity-40 cursor-pointer"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
