"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, LockKeyhole, ArrowRight } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { usePathStatus, pathRequest } from "@/components/cosmetics/PathStatus";
import { RewardDialog, SetReward } from "@/components/cosmetics/RewardDialog";
import {
  ancestor,
  tiers,
  realms,
  realmAt,
  qiForLevel,
  qiSources,
  pathHint,
  type PathStep,
} from "@/lib/cosmetics/path";
import { currentSeason, seasonDates } from "@/lib/cosmetics/seasons";
import "./path.css";

export default function Cultivation() {
  const { user } = useAuth();
  const query = usePathStatus(),
    client = useQueryClient();
  const p = query.data,
    season = p?.season ?? currentSeason(),
    admin = p?.admin;
  const [tab, choose] = useState<"tiers" | "realms" | "guide">("tiers");
  useEffect(() => {
    if (location.hash === "#guide") choose("guide");
  }, []);
  const [selected, select] = useState<PathStep>();
  const [earned, setEarned] = useState<PathStep>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const tier = p?.tier ?? 0;
  const active = admin ? ancestor : realmAt(p?.level ?? 1);
  const next = tiers[tier];
  const seen = (s: PathStep) => !!admin || !!p?.claimed.includes(s.id);
  function ready(s: PathStep) {
    if (!p || seen(s)) return false;
    if (s.track === "tier")
      return s.step === tier + 1 && p.chapters >= s.chapters && p.days >= s.days;
    return s.track === "realm" && p.level >= s.level;
  }
  async function claim(s: PathStep) {
    if (!user || busy) return;
    setBusy(true);
    fail("");
    try {
      const state = await pathRequest(user.id, { edition: s.id, season });
      client.setQueryData(["cultivation", user.id, season], state);
      void client.invalidateQueries({ queryKey: ["public-cosmetics", user.id] });
      select(undefined);
      setEarned(s);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please retry.");
      void query.refetch();
    } finally {
      setBusy(false);
    }
  }
  const art = (s: PathStep, part = "achievement_badge") =>
    "/cosmetics/svg/p-" + s.id + "-" + part + ".svg";
  const progress = (s: PathStep) =>
    s.track === "tier" ? (
      <span>
        {Math.min(p?.chapters ?? 0, s.chapters)} / {s.chapters} chapters ·{" "}
        {Math.min(p?.days ?? 0, s.days)} / {s.days} {s.days === 1 ? "day" : "days"}
      </span>
    ) : (
      <span>
        {s.track === "ancestor"
          ? "Administrator exclusive"
          : "Levels " +
            s.level +
            "–" +
            (s.level + 9) +
            " · " +
            qiForLevel(s.level).toLocaleString("en-US") +
            " Qi"}
      </span>
    );
  return (
    <div className="dao">
      <header>
        <div className="dao-copy">
          <span>MommyScans &nbsp; / &nbsp; Season {season}</span>
          <h1>Path of Ascension</h1>
          <p>
            Finish chapters to gather Qi. Complete rank quests and claim each set to advance. Your
            realm and claimed pieces stay with you when a season ends.
          </p>
          <button onClick={() => choose("guide")}>
            How to level up <ArrowRight size={16} />
          </button>
        </div>
      </header>
      <section className="dao-personal" aria-label="Your progress">
        {query.isError ? (
          <button onClick={() => query.refetch()}>Progress unavailable · Retry</button>
        ) : user && !p ? (
          "Loading your path…"
        ) : (
          <>
            <img
              alt=""
              width="76"
              height="76"
              src={art(admin ? ancestor : (tiers[tier - 1] ?? active))}
            />
            <div>
              <small>
                Season {season} ·{" "}
                {admin ? "Maximum tier" : tier ? "Tier " + tier + " of 6" : "Unranked"}
              </small>
              <h2>{admin ? ancestor.name : (tiers[tier - 1]?.name ?? "New disciple")}</h2>
              {p ? (
                <span>
                  {admin ? "Tier 6 · Empyrean Dragon" : active.name} · Lv. {admin ? "∞" : p.level} ·{" "}
                  {admin ? "∞" : p.qi.toLocaleString("en-US")} Qi
                </span>
              ) : (
                <Link href="/auth">Sign in to track your progress →</Link>
              )}
            </div>
            <div className="dao-next">
              <small>{next ? "Next rank · " + next.name : "Final rank reached"}</small>
              <progress
                value={
                  next
                    ? Math.min((p?.chapters ?? 0) / next.chapters, (p?.days ?? 0) / next.days, 1)
                    : 1
                }
                max={1}
              />
              {next ? progress(next) : <span>All seasonal tiers unlocked</span>}
            </div>
          </>
        )}
      </section>
      <nav aria-label="Cultivation guide">
        {(["tiers", "realms", "guide"] as const).map((n, i) => (
          <button key={n} aria-pressed={tab === n} onClick={() => choose(n)}>
            {["Rank quests", "Realms", "Qi guide"][i]}
          </button>
        ))}
      </nav>
      {tab === "guide" ? (
        <section className="dao-guide">
          <div>
            <h2>Your first breakthrough</h2>
            <p>
              Sign in and confirm your email. Open a chapter, read through the middle and reach the
              end while the page is visible. The server checks your reading time and progress.
              Reopening a recorded chapter adds no new credit.
            </p>
            <p>
              Three verified chapters earn Bronze Sparrow. Open Rank quests and press Claim to
              advance. Equip all eight pieces or choose individual pieces in Profile Studio. Each
              rank uses cumulative totals, including earlier quests.
            </p>
            <p>
              Season {season} runs {seasonDates(season)}. Ranks reset every 60 days. Days change at
              midnight UTC. Earned sets stay in your inventory. Top-three podium sets last only
              while you hold the position.
            </p>
            <Link href="/browse">Find a series →</Link>
          </div>
          <div>
            <h2>How to earn Qi</h2>
            {qiSources.map(([name, amount]) => (
              <p key={name}>
                {name} <b>+{amount.toLocaleString("en-US")} Qi</b>
              </p>
            ))}
            <p>
              Each action pays once per chapter or series. Another translation of the same chapter gives no extra Qi. Only verified reading advances seasonal ranks.
            </p>
            <p>
              Each realm spans 10 levels. Level N takes 4 × (N − 1)² total Qi. Level 2 takes 4 Qi,
              level 11 takes 400 and level 100 takes 39,204.
            </p>
            <button onClick={() => choose("realms")}>View realm rewards →</button>
          </div>
        </section>
      ) : (
        <>
          <div className="dao-heading">
            <div>
              <h2>{tab === "tiers" ? "Season " + season + " rewards" : "The ten realms"}</h2>
              <p>
                {tab === "tiers"
                  ? seasonDates(season) + " · Claim in order every 60 days"
                  : admin
                    ? "Boundless Qi · All realms unlocked"
                    : p && p.level < 100
                      ? qiForLevel(p.level + 1) -
                        p.qi +
                        " Qi to level " +
                        (p.level + 1) +
                        " · Ten levels per realm"
                      : "Ten levels per realm · Permanent progression"}
              </p>
            </div>
            <Link href="/leaderboard">Leaderboard →</Link>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="dao-grid">
            {(tab === "tiers" ? tiers : [...realms, ancestor]).map((s) => {
              const taken = seen(s),
                available = ready(s);
              return (
                <article
                  key={s.id}
                  data-state={taken ? "owned" : available ? "ready" : ""}
                  style={{ "--dye": "#" + s.dye, "--metal": "#" + s.metal } as React.CSSProperties}
                >
                  <button
                    className="dao-show"
                    aria-label={"Inspect " + s.name}
                    onClick={() => select(s)}
                  >
                    <img alt="" src={art(s, "profile_frame-crest")} width="164" height="46" />
                    <img alt="" src={art(s)} width="82" height="82" />
                  </button>
                  <small>
                    {s.track === "tier"
                      ? "S" + season + " · Rank " + s.step
                      : s.track === "realm"
                        ? "Realm " + s.step
                        : "Beyond the realms"}{" "}
                    · 8 pieces
                  </small>
                  <h3>{s.name}</h3>
                  {admin ? <span>Maximum access</span> : progress(s)}
                  {taken ? (
                    <Link href={"/profile?edition=" + s.id}>
                      <Check size={15} /> Equip in Studio
                    </Link>
                  ) : available ? (
                    <button disabled={busy} onClick={() => void claim(s)}>
                      Claim reward
                    </button>
                  ) : (
                    <button onClick={() => select(s)}>
                      <LockKeyhole size={14} /> How to unlock
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
      {selected && (
        <RewardDialog
          title={selected.name}
          image={art(selected)}
          locked={!seen(selected)}
          onClose={() => select(undefined)}
          action={
            !user ? (
              <Link href="/auth">Sign in</Link>
            ) : seen(selected) ? (
              <Link href={"/profile?edition=" + selected.id}>Profile Studio</Link>
            ) : ready(selected) ? (
              <button disabled={busy} onClick={() => void claim(selected)}>
                Claim reward
              </button>
            ) : (
              <Link href="/browse">Start reading</Link>
            )
          }
        >
          <img
            className="mx-auto"
            width="208"
            src={art(selected, "profile_frame-crest")}
            alt="Profile crest"
          />
          <p>
            {seen(selected)
              ? "All eight pieces are available in your collection."
              : pathHint(selected)}
          </p>
          {!seen(selected) && p && selected.track === "tier" && <p>{progress(selected)}</p>}
          {error && <p role="alert">{error}</p>}
        </RewardDialog>
      )}
      {earned && (
        <SetReward slugs={["quest-" + earned.id]} onClose={() => setEarned(undefined)}>
          <p>
            {earned.track === "tier"
              ? "Season " + season + " · Tier " + earned.step + " reached"
              : "Realm reward claimed"}
          </p>
        </SetReward>
      )}
    </div>
  );
}
