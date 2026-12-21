"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Crown, MessageSquare } from "lucide-react";

export interface HomeLatestComment {
  id: string;
  content: string;
  is_spoiler: boolean;
  created_at: string;
  author: {
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  };
  series: {
    title: string;
    slug: string;
  } | null;
  chapter: {
    slug: string;
    chapter_number: number;
    title: string | null;
  } | null;
}

export interface HomeTopMember {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  user_level: number;
}

function formatCompactAge(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(months / 12)}y`;
}

function MemberAvatar({
  src,
  label,
  sizeClass = "h-8 w-8 text-xs",
}: {
  src: string | null;
  label: string;
  sizeClass?: string;
}) {
  const initial = (label.trim().charAt(0) || "?").toUpperCase();
  if (src) {
    return (
      <img
        src={src}
        alt={label}
        loading="lazy"
        className={`${sizeClass} shrink-0 rounded-full object-cover bg-[var(--surface-2)]`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} grid shrink-0 place-items-center rounded-full font-bold`}
      style={{
        backgroundColor: "color-mix(in srgb, var(--accent-primary) 22%, var(--surface-2))",
        color: "var(--accent-primary)",
      }}
    >
      {initial}
    </span>
  );
}

export function LatestCommentsSection({
  comments,
  topMembers,
  loading = false,
}: {
  comments: HomeLatestComment[];
  topMembers: HomeTopMember[];
  loading?: boolean;
}) {
  const featured = topMembers[0] || null;
  const runners = topMembers.slice(1, 5);

  return (
    <section className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-8 sm:py-10">
      {/* Top editorial section header */}
      <div className="flex items-center gap-3 mb-4">
        <h2 className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-muted-foreground shrink-0">
          Latest Comments
        </h2>
        <span className="h-px flex-1 bg-[var(--border-subtle)]" />
        <Link
          href="/leaderboard"
          aria-label="Open community leaderboard"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)] text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground transition-colors"
        >
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Latest Comments Feed */}
        <div className="lg:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] overflow-hidden divide-y divide-[var(--border-subtle)]">
          {loading && comments.length === 0 ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="p-4 flex items-start gap-3 animate-pulse">
                <div className="h-8 w-8 rounded-full bg-[var(--surface-2)] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-28 rounded bg-[var(--surface-2)]" />
                  <div className="h-3.5 w-3/4 rounded bg-[var(--surface-2)]" />
                  <div className="h-2.5 w-40 rounded bg-[var(--surface-2)]" />
                </div>
              </div>
            ))
          ) : comments.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-3">
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--surface-2)] text-muted-foreground">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">No comments yet</p>
                <p className="text-xs text-muted-foreground">
                  Be the first to share your thoughts on a chapter.
                </p>
              </div>
              <Link
                href="/browse"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-foreground hover:opacity-90 transition-opacity"
              >
                Explore Series
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            comments.slice(0, 6).map((c) => {
              const authorName =
                c.author.display_name?.trim() || c.author.username?.trim() || "Reader";
              const targetHref =
                c.series?.slug && c.chapter?.slug
                  ? `/title/${c.series.slug}/${c.chapter.slug}#comments`
                  : c.series?.slug
                    ? `/title/${c.series.slug}#comments`
                    : "/browse";
              const contextLabel = c.series
                ? c.chapter
                  ? `${c.series.title} — Chapter ${c.chapter.chapter_number}${
                      c.chapter.title && !/^chapter\s+\d+/i.test(c.chapter.title.trim())
                        ? `: ${c.chapter.title}`
                        : ""
                    }`
                  : c.series.title
                : "Community Discussion";

              return (
                <Link
                  key={c.id}
                  href={targetHref}
                  className="block p-3.5 sm:p-4 hover:bg-[var(--surface-2)]/65 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <MemberAvatar src={c.author.avatar_url} label={authorName} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs sm:text-sm font-bold text-foreground">
                          {authorName}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                          {formatCompactAge(c.created_at)}
                        </span>
                      </div>
                      <p
                        className={`text-xs sm:text-sm line-clamp-2 leading-relaxed ${
                          c.is_spoiler ? "italic text-muted-foreground" : "text-foreground/85"
                        }`}
                      >
                        {c.is_spoiler ? "Spoiler — open chapter to view" : c.content}
                      </p>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {contextLabel}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>

        {/* Right: Top Members Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">Top Members</h3>
            <Link
              href="/leaderboard"
              aria-label="View full member leaderboard"
              className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground transition-colors"
            >
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          {loading && topMembers.length === 0 ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-14 rounded-xl bg-[var(--surface-2)]" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-8 rounded-lg bg-[var(--surface-2)]/70" />
              ))}
            </div>
          ) : !featured ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No ranked members yet.
            </div>
          ) : (
            <div className="space-y-2">
              {/* #1 Highlighted Member */}
              {(() => {
                const name =
                  featured.display_name?.trim() || featured.username?.trim() || "Reader";
                const cardBody = (
                  <div
                    className="flex items-center gap-3 rounded-xl p-3 transition-opacity hover:opacity-95"
                    style={{
                      background:
                        "linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 20%, var(--surface-2)), var(--surface-2))",
                    }}
                  >
                    <div className="relative shrink-0">
                      <MemberAvatar
                        src={featured.avatar_url}
                        label={name}
                        sizeClass="h-10 w-10 text-sm"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-[var(--surface-1)]"
                        style={{ color: "var(--accent-highlight)" }}
                      >
                        <Crown className="h-2.5 w-2.5 fill-current" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-foreground">{name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground tabular-nums">
                        Level {featured.user_level}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-black text-foreground tabular-nums">
                      #1
                    </span>
                  </div>
                );
                return featured.username ? (
                  <Link href={`/user/${featured.username}`} className="block">
                    {cardBody}
                  </Link>
                ) : (
                  cardBody
                );
              })()}

              {/* #2 - #5 Ranked Members */}
              {runners.length > 0 && (
                <div className="space-y-0.5 pt-1">
                  {runners.map((member, idx) => {
                    const rank = idx + 2;
                    const name =
                      member.display_name?.trim() || member.username?.trim() || "Reader";
                    const row = (
                      <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[var(--surface-2)]/65 transition-colors">
                        <span className="w-4 shrink-0 font-mono text-[11px] font-bold text-muted-foreground tabular-nums text-center">
                          {rank}
                        </span>
                        <MemberAvatar
                          src={member.avatar_url}
                          label={name}
                          sizeClass="h-7 w-7 text-[11px]"
                        />
                        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                          {name}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                          Level {member.user_level}
                        </span>
                      </div>
                    );
                    return member.username ? (
                      <Link key={member.user_id} href={`/user/${member.username}`} className="block">
                        {row}
                      </Link>
                    ) : (
                      <div key={member.user_id}>{row}</div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
