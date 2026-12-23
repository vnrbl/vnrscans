"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { MemberName, MemberPortrait } from "@/components/cosmetics/Identity";
import { ProfileFrameShell } from "@/components/cosmetics/CosmeticArt";
import { editions } from "@/lib/cosmetics/prestige";
import "../collections/cabinet.css";

const names = {
  readers: "Top Readers",
  completionists: "Top Completionists",
  achievements: "Achievement Leaders",
  supporter: "Top Supporters",
  popular: "Top Popular",
};
const units = {
  readers: "unique chapters",
  completionists: "complete series",
  achievements: "achievements",
  supporter: "settled membership days",
  popular: "reviewed readers",
};
type Board = keyof typeof names;
type Row = {
  place: number;
  score: number;
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
};
type Page = { categories: Board[]; rows: Row[]; updated: string; mine: number | null };
export function LeaderboardClient() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [category, choose] = useState<Board>("readers"),
    [page, set] = useState(0);
  const { data, error, refetch, isFetching } = useQuery<Page>({
    queryKey: ["prestige-boards", category, page, user?.id],
    staleTime: 60000,
    refetchInterval: 300000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch("/api/cosmetics/leaderboard?category=" + category + "&page=" + page, {
        signal,
        headers:
          session && session.user.id === user?.id
            ? { Authorization: "Bearer " + session.access_token }
            : {},
      });
      if (!res.ok) throw Error("Standings unavailable");
      return res.json();
    },
  });
  useEffect(() => {
    if (!data) return;
    for (const r of data.rows.slice(0, 25)) {
      void cache.invalidateQueries({
        queryKey: ["outfit", r.user_id, false],
        refetchType: "active",
      });
    }
  }, [cache, data]);
  function member(r: Row, size: number) {
    const name = r.display_name || r.username || "Reader";
    return (
      <Link href={"/user/" + encodeURIComponent(r.username || r.user_id)} className="standing">
        <strong>#{r.place}</strong>
        <MemberPortrait id={r.user_id} avatarUrl={r.avatar_url} displayName={name} size={size} />
        <MemberName id={r.user_id} name={name} rank />
        <b>
          {r.score.toLocaleString()} <small>{units[category]}</small>
        </b>
      </Link>
    );
  }
  const rows = data?.rows.slice(0, 25) ?? [],
    imperial = category === "popular" || category === "supporter";
  return (
    <section className="cabinet">
      <Link href="/collections">Seasonal collections →</Link>
      <h1>Leaderboards</h1>
      <p>
        {category === "supporter"
          ? "Current paid members · Days since the latest qualifying settlement, including the payment day."
          : category === "popular"
            ? "All time · One independently reviewed Moment like per distinct eligible reader. Readers need 90 days of membership and 15 verified reading days."
            : "All time · Verified reads begin with the new tracking system."}{" "}
        Public profiles only. Ties favor earlier account creation, then account ID.
        {imperial && " God Emperor pieces remain available only while you hold that rank."}
      </p>
      <nav aria-label="Ranking category">
        {(data?.categories ?? [category]).map((k) => (
          <button
            key={k}
            aria-pressed={k === category}
            onClick={() => {
              choose(k);
              set(0);
            }}
          >
            {names[k]}
          </button>
        ))}
      </nav>
      {error ? (
        <p role="alert">
          Standings unavailable. <button onClick={() => refetch()}>Retry</button>
        </p>
      ) : !data ? (
        <p role="status">Loading standings…</p>
      ) : (
        <>
          <p aria-live="polite">
            Updated {new Date(data.updated).toLocaleString()}{" "}
            {data.mine && " · Your rank #" + data.mine}{" "}
            <button disabled={isFetching} onClick={() => refetch()}>
              Refresh
            </button>
          </p>
          {!rows.length && <p>No qualifying records yet.</p>}
          {!page && (
            <div className="podium" key={category}>
              {rows
                .filter((r) => r.place <= 3)
                .map((r) => {
                  const edition = imperial
                    ? editions.find((e) => e.rank === r.place)
                    : editions[[16, 6, 2][r.place - 1]];
                  return (
                    <ProfileFrameShell
                      key={r.user_id}
                      frameId={"p-" + edition?.id + "-profile_frame"}
                      staticOnly
                    >
                      {imperial && (
                        <small>
                          Top {category === "popular" ? "Popular" : "Supporter"} #{r.place}
                        </small>
                      )}
                      {member(r, 68)}
                    </ProfileFrameShell>
                  );
                })}
            </div>
          )}
          <ol aria-label={names[category]}>
            {rows
              .filter((r) => r.place > 3)
              .map((r) => (
                <li key={r.user_id}>{member(r, 34)}</li>
              ))}
          </ol>
          <nav aria-label="Ranking pages">
            <button disabled={!page} onClick={() => set(page - 1)}>
              Previous
            </button>
            <span>Page {page + 1}</span>
            <button disabled={data.rows.length <= 25} onClick={() => set(page + 1)}>
              Next
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
