"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { MemberName, MemberPortrait } from "@/components/cosmetics/Identity";
import { ProfileFrameShell } from "@/components/cosmetics/CosmeticArt";
import { RewardDialog } from "@/components/cosmetics/RewardDialog";
import { editions } from "@/lib/cosmetics/prestige";
import { currentSeason, seasonDates } from "@/lib/cosmetics/seasons";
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
  const [piece, inspect] = useState<(typeof editions)[number]>();
  const [latest, setLatest] = useState(currentSeason);
  const [period, setPeriod] = useState<number | null>(null);
  const season = period ?? latest;
  useEffect(() => {
    const timer = setInterval(() => setLatest(currentSeason()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [category, choose] = useState<Board>("readers"),
    [page, set] = useState(0);
  const { data, error, refetch, isFetching } = useQuery<Page>({
    queryKey: ["prestige-boards", season, category, page, user?.id],
    staleTime: 60000,
    refetchInterval: 300000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch(
        "/api/cosmetics/leaderboard?category=" +
          category +
          "&season=" +
          (season || "all") +
          "&page=" +
          page,
        {
          signal,
          headers:
            session && session.user.id === user?.id
              ? { Authorization: "Bearer " + session.access_token }
              : {},
        },
      );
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
      {piece && (
        <RewardDialog
          locked
          title={"S" + season + " · " + piece.name}
          image={"/cosmetics/svg/p-" + piece.id + "-achievement_badge.svg"}
          onClose={() => inspect(undefined)}
          action={
            <Link href={user ? "/profile?edition=" + piece.id : "/auth"}>
              {user ? "Profile Studio" : "Sign in"}
            </Link>
          }
        >
          <p>
            {season !== latest
              ? "This season has ended."
              : "Hold rank #" +
                piece.rank +
                " on any current season board to wear these eight pieces. Your profile and the relevant statistics must be public."}
          </p>
          <img
            className="mx-auto"
            width="200"
            height="55"
            src={"/cosmetics/svg/p-" + piece.id + "-profile_frame-crest.svg"}
            alt="Frame crest"
          />
        </RewardDialog>
      )}
      <Link href="/cultivation">Rank quests &amp; rewards →</Link> · <Link href="/collections">Seasonal collections →</Link>
      <h1>Leaderboards</h1>
      <div className="season-shelf">
        <label>
          Ranking period
          <select
            value={season}
            onChange={(event) => {
              const n = Number(event.target.value);
              setPeriod(n === latest ? null : n);
              if (n && imperial) choose("readers");
              set(0);
            }}
          >
            {Array.from({ length: latest }, (_, i) => (
              <option key={i} value={latest - i}>
                Season {latest - i}
                {i === 0 ? " · Current" : ""}
              </option>
            ))}
            <option value={0}>All time</option>
          </select>
        </label>
        {season > 0 && (
          <div>
            <strong>
              S{season} · {seasonDates(season)}
            </strong>
            <p>
              {season === latest
                ? "Hold a top three spot to wear the matching eight-piece set. Access follows your current rank."
                : "Season closed. These standings no longer grant equipment."}
            </p>
          </div>
        )}
      </div>
      {season > 0 && (
        <div className="season-insignia">
          {editions
            .filter((e) => e.rank)
            .map((e) => (
              <button key={e.id} onClick={() => inspect(e)}>
                <img
                  src={"/cosmetics/svg/p-" + e.id + "-achievement_badge.svg"}
                  alt=""
                  width="58"
                  height="58"
                />
                <span>
                  <b>
                    S{season} · #{e.rank}
                  </b>
                  {e.name}
                </span>
              </button>
            ))}
        </div>
      )}
      <p>
        {season
          ? "Only new verified reads and achievements earned during this season count. Finish every published chapter within the season for a series completion."
          : category === "supporter"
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
                  const edition =
                    imperial || season
                      ? editions.find((e) => e.rank === r.place)
                      : editions[[16, 6, 2][r.place - 1]];
                  if (!edition) return null;
                  return (
                    <ProfileFrameShell
                      key={r.user_id}
                      frameId={"p-" + edition.id + "-profile_frame"}
                      season={season || undefined}
                      staticOnly
                    >
                      {season > 0 && (
                        <small>
                          S{season} · {edition.name}
                        </small>
                      )}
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
