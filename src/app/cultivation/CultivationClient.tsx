"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, LockKeyhole, ArrowRight } from "lucide-react";
import { Portrait } from "@/components/cosmetics/CosmeticArt";
import { SeasonInsignia } from "@/components/cosmetics/SeasonInsignia";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { usePathStatus, pathRequest } from "@/components/cosmetics/PathStatus";
import { RewardDialog, SetReward } from "@/components/cosmetics/RewardDialog";
import {
  ancestor,
  tiers as designs,
  realms,
  realmAt,
  type Rules,
  qiSources,
  pathHint,
  type PathStep,
} from "@/lib/cosmetics/path";
import { currentSeason, seasonDates } from "@/lib/cosmetics/seasons";
import "./path.css";

export function CultivationClient({ initialRules }: { initialRules?: Rules | null }) {
  const { user } = useAuth();
  const query = usePathStatus(),
    client = useQueryClient();
  const p = query.data,
    season = p?.season ?? initialRules?.season ?? currentSeason(),
    admin = p?.admin;
  const [tab, choose] = useState<"tiers" | "realms" | "guide">("tiers");
  useEffect(() => {
    if (location.hash === "#guide") choose("guide");
  }, []);
  const [selected, select] = useState<PathStep>();
  const [earned, setEarned] = useState<PathStep & { earnedSeason: number }>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const tier = p?.tier ?? 0;
  const guide = useQuery<Rules>({
    queryKey: ["rules", season],
    enabled: !p && !initialRules,
    initialData: initialRules ?? undefined,
    queryFn: async () => {
      const r = await fetch("/api/cosmetics/rules");
      if (!r.ok) throw Error();
      return r.json();
    },
  });
  const rules = p?.rules ?? guide.data ?? initialRules ?? undefined;
  if (!rules)
    return (
      <div className="dao min-h-[78vh]" role="status">
        {guide.isError ? "Requirements unavailable. Please retry." : "Loading requirements…"}
      </div>
    );
  const tiers = designs.map((d) => ({ ...d, ...rules.tiers[d.id] }));
  const active = realmAt(p?.level ?? 1);
  const next = tiers[tier];
  const seen = (s: PathStep) => !!admin || (s.track === "ancestor" && !!admin) || !!p?.claimed.includes(s.id);
  function ready(s: PathStep) {
    if (!p || seen(s)) return false;
    if (s.track === "tier")
      return (
        s.step === tier + 1 &&
        p.chapters >= s.chapters &&
        p.days >= s.days &&
        p.series >= (s.series || 0)
      );
    return s.track === "realm" && p.level >= s.level && p.total.chapters >= p.rules.starterSet;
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
      setEarned({ ...s, earnedSeason: state.season });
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
      <span className="tabular-nums">
        {Math.min(p?.chapters ?? 0, s.chapters)} / {s.chapters} chapters ·{" "}
        {s.series ? (p?.series ?? 0) + " / " + s.series + " series · " : ""}
        {Math.min(p?.days ?? 0, s.days)} / {s.days} {s.days === 1 ? "day" : "days"}
      </span>
    ) : (
      <span className="tabular-nums">
        {s.track === "ancestor"
          ? "Administrator exclusive"
          : "Levels " +
            s.level +
            "–" +
            (s.level + 9) +
            " · " +
            rules.levels[s.level - 1].qi.toLocaleString("en-US") +
            " Qi · " +
            (s.level === 1 ? rules.starterSet : rules.levels[s.level - 1].chapters).toLocaleString(
              "en-US",
            ) +
            " chapters for set"}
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
              <small className="tabular-nums">
                Season {season} · {tier ? "Tier " + tier + " of 6" : "Unranked"}
                {admin ? " · Staff Studio Unlocked" : ""}
              </small>
              <h2>{tiers[tier - 1]?.name ?? (admin ? `${ancestor.name} (Staff)` : "New disciple")}</h2>
              {p ? (
                <span className="tabular-nums">
                  {active.name} · Lv. {p.level} · {p.qi.toLocaleString("en-US")} Qi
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
              {pathHint(tiers[0], rules)} Open Rank quests and press Claim to advance. Equip all
              eight pieces or choose individual pieces in Profile Studio. Each rank uses cumulative
              totals, including earlier quests.
            </p>
            <p>
              Season {season} runs {seasonDates(season)}. Ranks reset every 60 days. Days change at
              midnight UTC. Earned sets stay in your inventory. Top-three podium sets last only
              while you hold the position and meet the podium minimums.
            </p>
            <Link href="/browse">Find a series →</Link>
          </div>
          <div>
            <h2>How to earn Qi</h2>
            {qiSources.map(([name, amount]) => (
              <p key={name} className="tabular-nums">
                {name} <b>+{amount.toLocaleString("en-US")} Qi</b>
              </p>
            ))}
            <p>
              Each action pays once per chapter or series. Another translation of the same chapter
              gives no extra Qi. Only verified reading advances seasonal ranks.
            </p>
            <p>
              Ratings and comments require verified reading in the series. Comments need at least 40
              characters and original text. Removing the activity removes its Qi. Social Qi is
              capped at {rules.socialDaily} per UTC day and {rules.socialMax} overall. It cannot
              replace reading.
            </p>
            <p>
              Each realm spans ten levels. A long series has 20 or more episodes. Your starter
              appearance is free. The first full set takes {rules.starterSet} verified chapters.
              Higher milestones depend on future releases.
            </p>
            <details>
              <summary>All 100 level requirements</summary>
              {rules.levels.map((g) => (
                <p key={g.level} className="tabular-nums">
                  Lv. {g.level} · {g.chapters.toLocaleString()} chapters · {g.qi.toLocaleString()}{" "}
                  Qi · {g.series} series · {g.finales} long finishes · {g.awards} awards ·{" "}
                  {g.tenure} days
                </p>
              ))}
            </details>
            <p></p>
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
                  : p && p.level < 100
                    ? "Next level · " +
                      Math.max(0, rules.levels[p.level].chapters - p.total.chapters) +
                      " more verified chapters · Check the Qi guide for all gates"
                    : "Ten levels per realm · Permanent progression"}
              </p>
            </div>
            <Link href="/leaderboard">Leaderboard →</Link>
          </div>
          {p && (
            <p className="mb-4 text-sm tabular-nums">
              {p.available} new chapters available · {p.total.chapters} verified lifetime ·{" "}
              {p.total.diversity} series · {p.total.finales} long finishes · {p.total.awards}{" "}
              achievements · {p.total.tenure} account days. Goals beyond the available catalog
              require future releases.
            </p>
          )}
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
                    <span className="dao-crest">
                      <img alt="" src={art(s, "profile_frame-crest")} width="164" height="46" />
                      {s.track === "tier" && <SeasonInsignia edition={s.id} label={"S" + season} />}
                    </span>
                    <img alt="" src={art(s)} width="82" height="82" />
                  </button>
                  <small className="tabular-nums">
                    {s.track === "tier"
                      ? "S" + season + " · Rank " + s.step
                      : s.track === "realm"
                        ? "Realm " + s.step
                        : "Beyond the realms"}{" "}
                    · 8 pieces
                  </small>
                  <h3>{s.name}</h3>
                  {progress(s)}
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
          <span className="dao-crest mx-auto">
            <img width="208" src={art(selected, "profile_frame-crest")} alt="Profile crest" />
            {selected.track === "tier" && (
              <SeasonInsignia edition={selected.id} label={"S" + season} />
            )}
          </span>
          <p>
            {seen(selected)
              ? "All eight pieces are available in your collection."
              : pathHint(selected, rules)}
          </p>
          {!seen(selected) && p && selected.track === "tier" && <p>{progress(selected)}</p>}
          {selected.track === "tier" && (
            <details className="dao-sizes">
              <summary>Preview avatar sizes</summary>
              <div>
                {[32, 48, 96, 160].map((size) => (
                  <figure key={size}>
                    <Portrait
                      labels={{ [selected.id]: "S" + season }}
                      size={size}
                      decorationId={"p-" + selected.id + "-avatar_decoration"}
                      displayName={selected.name}
                      staticOnly
                    />
                    <figcaption>{size} px</figcaption>
                  </figure>
                ))}
              </div>
            </details>
          )}
          {error && <p role="alert">{error}</p>}
        </RewardDialog>
      )}
      {earned && (
        <SetReward
          earnedSeason={earned.track === "tier" ? earned.earnedSeason : undefined}
          slugs={["quest-" + earned.id]}
          onClose={() => setEarned(undefined)}
        >
          <p>
            {earned.track === "tier"
              ? "Season " + earned.earnedSeason + " · Tier " + earned.step + " reached"
              : "Realm reward claimed"}
          </p>
        </SetReward>
      )}
    </div>
  );
}
