"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { MemberName, MemberPortrait } from "@/components/cosmetics/Identity";
import { SeasonInsignia } from "@/components/cosmetics/SeasonInsignia";
import { ProfileFrameShell } from "@/components/cosmetics/CosmeticArt";
import { RewardDialog } from "@/components/cosmetics/RewardDialog";
import { editions } from "@/lib/cosmetics/prestige";
import { ancestor, realmAt } from "@/lib/cosmetics/path";
import { currentSeason, seasonDates } from "@/lib/cosmetics/seasons";
import "../collections/cabinet.css";

const names = {
  cultivation: "Cultivation Realms",
  winter: "Winter Rankings",
  readers: "Top Readers",
  completionists: "Top Completionists",
  achievements: "Achievement Leaders",
  supporter: "Top Supporters",
  popular: "Top Popular",
};
const units = {
  cultivation: "Qi",
  winter: "winter chapters",
  readers: "unique chapters",
  completionists: "complete series",
  achievements: "achievement points",
  supporter: "settled membership days",
  popular: "reviewed readers",
};
type Board = keyof typeof names;
type Row = {
  qualified: boolean;
  movement: number | null;
  is_admin?: boolean;
  level?: number;
  place: number;
  score: number;
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
};
type Page = {
  distance: number | null;
  podium: Record<string, number>;
  categories: Board[];
  rows: Row[];
  updated: string;
  mine: number | null;
};
export function LeaderboardClient() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [input, search] = useState(""),
    [term, filter] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      filter(input.trim());
      set(0);
    }, 320);
    return () => clearTimeout(t);
  }, [input]);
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
    queryKey: ["prestige-boards", season, category, page, term, user?.id],
    staleTime: 60000,
    refetchInterval: 60000,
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
          page +
          "&q=" +
          encodeURIComponent(term),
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
      <Link href={"/user/" + encodeURIComponent(r.username || r.user_id)} className="standing tabular-nums">
        <strong className="tabular-nums">
          #{r.place}
          {!!r.movement && (
            <small>
              {" "}
              {r.movement > 0 ? "↑" : "↓"}
              {Math.abs(r.movement)}
            </small>
          )}
        </strong>
        <MemberPortrait id={r.user_id} avatarUrl={r.avatar_url} displayName={name} size={size} />
        <MemberName id={r.user_id} name={name} rank fullSigns />
        <b className="tabular-nums">
          {r.is_admin && (
            <small
              title="Platform Administrator / Creator role entitlement"
              className="mr-1.5 inline-block rounded border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 type-meta font-mono font-semibold text-amber-200 align-middle"
            >
              Staff
            </small>
          )}
          {category === "cultivation" && r.is_admin ? (
            <>
              <small>{ancestor.name} · Lv. ∞ · </small>∞ <small>{units[category]}</small>
            </>
          ) : (
            <>
              {r.level && (
                <small>
                  {realmAt(r.level).name} · Lv. {r.level} ·{" "}
                </small>
              )}
              {r.score.toLocaleString()} <small>{units[category]}</small>
            </>
          )}
        </b>
      </Link>
    );
  }
  const rows = data?.rows.slice(0, 25) ?? [],
    imperial = category === "popular" || category === "supporter";
  const thresholds = data?.podium;
  const qualifying = thresholds
    ? thresholds.chapters +
      " chapters · " +
      thresholds.days +
      " UTC days · " +
      thresholds.series +
      " series"
    : "Checking podium requirements…";
  return (
    <section className="cabinet">
      {piece && (
        <RewardDialog
          locked
          title={"S" + season + " · " + piece.name}
          image={"/cosmetics/svg/p-" + piece.id + "-achievement_badge.svg?v=baroque2"}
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
                " on a current seasonal board and qualify with " +
                qualifying +
                ". Keep the relevant statistics public."}
          </p>
          <span className="dao-crest mx-auto">
            <img
              width="208"
              height="55"
              src={"/cosmetics/svg/p-" + piece.id + "-profile_frame-crest.svg?v=baroque2"}
              alt="Frame crest"
            />
            <SeasonInsignia edition={piece.id} label={"S" + season + " · #" + piece.rank} />
          </span>
        </RewardDialog>
      )}
      <Link href="/cultivation">Rank quests &amp; rewards →</Link> ·{" "}
      <Link href="/collections">Seasonal collections →</Link>
      <h1>Leaderboards</h1>
      <div className="season-shelf">
        <label>
          Seasonal rankings
          <select
            value={season}
            onChange={(event) => {
              const n = Number(event.target.value);
              setPeriod(n === latest ? null : n);
              if (n && (imperial || category === "winter" || category === "cultivation"))
                choose("readers");
              set(0);
            }}
          >
            {Array.from({ length: latest }, (_, i) => (
              <option key={i} value={latest - i}>
                Season {latest - i}
                {i === 0 ? " · Current" : ""}
              </option>
            ))}
            <option value={0}>
              {category === "winter"
                ? "Winter event"
                : category === "supporter"
                  ? "Active members"
                  : "All time"}
            </option>
          </select>
        </label>
        {season > 0 && (
          <div>
            <strong>
              S{season} · {seasonDates(season)}
            </strong>
            <p>
              {season === latest
                ? "Podium eligibility · " +
                  qualifying +
                  ". The matching set lasts while you qualify in the top three."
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
                  src={"/cosmetics/svg/p-" + e.id + "-achievement_badge.svg?v=baroque2"}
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
          ? "Verified non-sample chapters count at most once per season toward seasonal rankings (rereads in a new season grant 0 extra lifetime Qi). Finish every eligible episode of a completed series within the season; the episode list freezes at first completion."
          : category === "supporter"
            ? "Current paid members · Days since the earliest active verified settlement. Podium minimum " +
              (thresholds?.supporter ?? "…") +
              " days."
            : category === "popular"
              ? "All time · One independently reviewed Moment like per distinct eligible reader. Readers need 90 days of membership and 15 verified reading days. Podium minimum " +
                (thresholds?.popular ?? "…") +
                " readers."
              : category === "winter"
                ? "Winter event only · Verified chapters during the event window."
                : category === "cultivation"
                  ? "Lifetime · Earned level first, then eligible Qi."
                  : "All time · Only verified activity counts."}{" "}
        {category === "achievements" &&
          "Points by rarity · Common 1, Uncommon 3, Rare 5, Epic 8, Legendary 12, Mythic 20, Limited 12, Divine 30. "}
        Public profiles only. Ties favor earlier account creation, then account ID.
        {imperial && " God Emperor pieces remain available only while you hold that rank."}
      </p>
      <nav aria-label="Ranking category">
        {(Object.keys(names) as Board[])
          .filter(
            (k) =>
              !data ||
              data.categories.includes(k) ||
              (season > 0 && ["cultivation", "popular", "supporter", "winter"].includes(k)),
          )
          .map((k) => (
            <button
              key={k}
              aria-pressed={k === category}
              title={
                ["readers", "completionists", "achievements"].includes(k)
                  ? undefined
                  : "Opens its own ranking period"
              }
              onClick={() => {
                if (!["readers", "completionists", "achievements"].includes(k)) setPeriod(0);
                choose(k);
                set(0);
              }}
            >
              {names[k]}
            </button>
          ))}
      </nav>
      <label className="flex items-center gap-3 my-3">
        Find a reader
        <input
          className="min-w-0 rounded-lg border border-current/20 bg-transparent p-2"
          type="search"
          maxLength={64}
          value={input}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {error ? (
        <p role="alert">
          Standings unavailable. <button onClick={() => refetch()}>Retry</button>
        </p>
      ) : !data ? (
        <p role="status">Loading standings…</p>
      ) : (
        <>
          <p aria-live="polite">
            {(!season || season === latest) && Date.now() - Date.parse(data.updated) > 330000
              ? "Stale · last calculated "
              : "Last calculated "}
            {new Date(data.updated).toLocaleString()} {data.mine && " · Your rank #" + data.mine}{" "}
            {data.distance !== null &&
              " · " + data.distance + " " + units[category] + " to pass the next score "}
            <button disabled={isFetching} onClick={() => refetch()}>
              Refresh
            </button>
          </p>
          {!rows.length && <p>{term ? "No matching readers." : "No qualifying records yet."}</p>}
          {!page && !term && (imperial || season > 0) && (
            <div className="podium" key={category}>
              {[1, 2, 3].map((place) => {
                const r = rows.find((item) => item.place === place && item.qualified),
                  edition = editions.find((e) => e.rank === place);
                if (!r || !edition)
                  return (
                    <div
                      key={place}
                      className="rounded-xl border border-current/15 py-5 text-center"
                    >
                      <b>#{place} · Open</b>
                      <p>No eligible holder</p>
                    </div>
                  );
                const source =
                  (season ? "S" + season + " " + names[category] : names[category]) + " #" + place;
                return (
                  <ProfileFrameShell
                    key={place}
                    frameId={"p-" + edition.id + "-profile_frame"}
                    labels={{ [place]: source }}
                  >
                    <small>
                      {source} · {edition.name}
                    </small>
                    {member(r, 72)}
                  </ProfileFrameShell>
                );
              })}
            </div>
          )}
          <ol aria-label={names[category]}>
            {rows
              .filter((r) => term || !r.qualified)
              .map((r) => (
                <li key={r.user_id}>{member(r, 44)}</li>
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
