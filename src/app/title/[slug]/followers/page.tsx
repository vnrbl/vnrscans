import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Users, Crown, Flame, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatAppDate } from "@/lib/date";
import { getPopularSeriesSlugs } from "@/lib/catalog-params";
import { getSeriesBySlugCached } from "@/lib/catalog-cache";
import { TEMPLATE_CONFIG } from "@/config/template";

export const revalidate = 30;

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const slugs = await getPopularSeriesSlugs(20);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesBySlugCached(slug, "title");
  if (!series) return { title: `Top Followers - ${TEMPLATE_CONFIG.siteName}` };
  return {
    title: `Top Followers of ${series.title} - ${TEMPLATE_CONFIG.siteName}`,
    description: `See top readers and fans following ${series.title} on ${TEMPLATE_CONFIG.siteName}.`,
  };
}

export default async function SeriesFollowersPage({ params }: PageProps) {
  const { slug } = await params;
  const series = await getSeriesBySlugCached(slug, "id, slug, title, cover_url, type, view_count");
  if (!series) notFound();

  const { data: libraryRows } = await supabase
    .from("user_library")
    .select("user_id, created_at")
    .eq("series_id", series.id)
    .order("created_at", { ascending: false });

  const followersCount = libraryRows?.length || 0;
  let followers: Array<{
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    userLevel: number;
    readingStreak: number;
    isVip: boolean;
    createdAt: string;
  }> = [];

  if (libraryRows && libraryRows.length > 0) {
    const userIds = Array.from(new Set(libraryRows.map((r) => r.user_id)));
    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, username, display_name, avatar_url, user_level, reading_streak, is_vip, vip_expires_at")
      .in("user_id", userIds);

    const profileMap = new Map((profiles || []).map((p: any) => [p.user_id, p]));
    const now = Date.now();
    const seen = new Set<string>();

    for (const row of libraryRows) {
      if (seen.has(row.user_id)) continue;
      seen.add(row.user_id);
      const prof: any = profileMap.get(row.user_id);
      const username = prof?.username || "Reader";
      const vipActive =
        Boolean(prof?.is_vip) &&
        (!prof?.vip_expires_at || new Date(prof.vip_expires_at).getTime() > now);
      followers.push({
        userId: row.user_id,
        username,
        displayName: prof?.display_name?.trim() || username,
        avatarUrl: prof?.avatar_url || null,
        userLevel: Number(prof?.user_level || 1),
        readingStreak: Number(prof?.reading_streak || 0),
        isVip: vipActive,
        createdAt: row.created_at,
      });
    }

    followers.sort(
      (a, b) =>
        (b.isVip ? 1 : 0) - (a.isVip ? 1 : 0) ||
        b.userLevel - a.userLevel ||
        b.readingStreak - a.readingStreak ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-20 pt-8 sm:pt-12 font-sans">
      <div className="container mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mb-6">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/home" },
              { label: series.title, href: `/title/${slug}` },
              { label: "Top Followers" },
            ]}
          />
        </div>

        {/* Series Banner Header */}
        <div className="flex items-center gap-4 sm:gap-6 p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] mb-8">
          {series.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={series.cover_url}
              alt={series.title}
              className="h-20 w-14 sm:h-24 sm:w-16 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0 shadow-lg"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="h-20 w-14 sm:h-24 sm:w-16 rounded-lg bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
              <Users className="h-6 w-6" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-mono font-bold text-[var(--accent-primary)]">
              <Trophy className="h-3 w-3" />
              Top Followers Ranking
            </span>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold uppercase tracking-tight text-[var(--text-primary)] truncate mt-1">
              Followers of {series.title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-light">
              <strong className="text-[var(--text-primary)] font-mono tabular-nums">{followersCount.toLocaleString()}</strong> reader{followersCount === 1 ? "" : "s"} following • Ranked by VIP, Level &amp; Streak
            </p>
          </div>
        </div>

        {/* Followers Grid */}
        {followers.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {followers.map((follower, index) => {
              const rank = index + 1;
              return (
                <Link
                  key={follower.userId}
                  href={`/user/${follower.username}`}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] transition-colors group"
                  style={
                    rank === 1
                      ? { backgroundColor: "color-mix(in srgb, var(--accent-primary) 10%, var(--surface-1))" }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-6 text-center font-mono text-xs font-black tabular-nums shrink-0"
                      style={{
                        color:
                          rank === 1
                            ? "var(--accent-highlight)"
                            : rank <= 3
                              ? "var(--accent-primary)"
                              : "var(--text-muted)",
                      }}
                    >
                      #{rank}
                    </span>

                    {follower.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={follower.avatarUrl}
                        alt={follower.displayName}
                        className="h-10 w-10 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center font-bold text-sm text-[var(--text-secondary)] shrink-0">
                        {follower.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {follower.displayName}
                        </span>
                        {follower.isVip && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase shrink-0"
                            style={{
                              backgroundColor: "color-mix(in srgb, var(--accent-highlight) 18%, transparent)",
                              color: "var(--accent-highlight)",
                            }}
                          >
                            <Crown className="h-2.5 w-2.5" />
                            VIP
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-sans mt-0.5 truncate flex items-center gap-1.5">
                        <span>@{follower.username}</span>
                        <span>•</span>
                        <span>Lv.{follower.userLevel}</span>
                        {follower.readingStreak > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[var(--accent-secondary)]">
                            <Flame className="h-2.5 w-2.5" />
                            {follower.readingStreak}d
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-2">
                    <span className="text-[10px] text-[var(--text-muted)] font-mono">
                      {formatAppDate(follower.createdAt)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-1)] p-12 text-center">
            <Users className="h-10 w-10 text-[var(--text-muted)] mx-auto mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No followers yet</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm mx-auto">
              Be the first to follow {series.title} and claim the #1 Top Follower spot!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
