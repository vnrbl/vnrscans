"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { supabase } from "@/integrations/supabase/client";
import { ProfileCover, collectionOutfit } from "@/components/cosmetics/CosmeticArt";
import { RewardDialog } from "@/components/cosmetics/RewardDialog";
import { QuestProgress } from "@/components/cosmetics/QuestProgress";
import { editions } from "@/lib/cosmetics/prestige";
import type { FullUserCosmeticsPayload } from "@/lib/cosmetics/server";
import "./cabinet.css";
type Availability = {
  missions: {
    slug: string;
    is_active: boolean;
    eligibility_rules: { eventChapters: number; eventDays: number };
  }[];
  events: { id: string; starts: string; ends: string; enabled: boolean }[];
  items: { id: string; is_active: boolean }[];
  products: { edition: string; cents: number; currency: string; available: boolean }[];
  now: number;
};
async function bearer() {
  const { data } = await supabase.auth.getSession();
  return { Authorization: "Bearer " + data.session?.access_token };
}
const sets = editions.filter((e) => e.event || e.vip);
export default function Collections() {
  const { user } = useAuth(),
    { settings, updateSettings } = useReaderSettings();
  const [index, setIndex] = useState(0),
    [play, replay] = useState(0),
    [notice, notify] = useState(""),
    [busy, setBusy] = useState(false);

  const [details, setDetails] = useState(false);
  const e = sets[index];
  useEffect(() => {
    const id = location.hash.slice(1);
    setIndex(
      Math.max(
        0,
        sets.findIndex((x) => x.id === id),
      ),
    );
  }, []);
  const offers = useQuery<Availability>({
    queryKey: ["offers"],
    refetchInterval: 60000,
    queryFn: async () => {
      const r = await fetch("/api/cosmetics/events");
      if (!r.ok) throw Error();
      return r.json();
    },
  });
  const me = useQuery({
    queryKey: ["collection-preview", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [res, profile] = await Promise.all([
        fetch("/api/cosmetics/me", { headers: await bearer() }),
        supabase
          .from("profiles")
          .select("username,display_name,avatar_url,banner_url")
          .eq("user_id", user!.id)
          .single(),
      ]);
      if (!res.ok) throw Error();
      return { state: (await res.json()) as FullUserCosmeticsPayload, profile: profile.data };
    },
  });
  const state = me.data?.state,
    profile = me.data?.profile;
  const event = offers.data?.events.find((v) => v.id === e.event),
    product = offers.data?.products.find((v) => v.edition === e.id);
  const mission = offers.data?.missions.find((m) => m.slug === "quest-" + e.id);
  const now = offers.data?.now ?? 0,
    starts = Date.parse(event?.starts || ""),
    ends = Date.parse(event?.ends || "");
  const open = event?.enabled && now >= starts && now < ends;
  const pieces = state?.catalog.filter((c) => c.edition === e.id) ?? [],
    owned = pieces.length === 8 && pieces.every((c) => c.eligible);
  const active =
    offers.data?.items.filter((i) => i.is_active && i.id.startsWith("p-" + e.id + "-")).length ===
    8;
  const equipped =
    state &&
    pieces.some(
      (i) =>
        Object.values(state.equipped).includes(i.id) ||
        state.equipped.featuredBadgeIds.includes(i.id),
    );
  const status = offers.isError
    ? "Availability unavailable"
    : !offers.data
      ? "Checking availability…"
      : !e.event
        ? "Membership"
        : !active
          ? "Unavailable"
          : !event?.enabled || mission?.is_active === false
            ? "Preview only"
            : now >= ends
              ? "Ended"
              : (open ? "Ends in " : "Starts in ") +
                Math.ceil(((open ? ends : starts) - now) / 60000).toLocaleString() +
                " min · " +
                new Date(open ? ends : starts).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"long"})+" · "+new Date(open?ends:starts).toUTCString();
  async function checkout() {
    setBusy(true);
    try {
      const r = await fetch("/api/cosmetics/checkout", {
        method: "POST",
        headers: { ...(await bearer()), "Content-Type": "application/json" },
        body: JSON.stringify({ edition: e.id }),
      });
      const json = (await r.json()) as { url: string };
      if (!r.ok) throw Error();
      location.assign(json.url);
    } catch {
      notify("Checkout unavailable. Check for a pending order before retrying.");
      setBusy(false);
    }
  }
  return (
    <section className="cabinet">
      <Link href="/leaderboard">Leaderboards →</Link>
      <h1>Collector’s gallery</h1>
      <nav aria-label="Collection">
        {[
          ["sovereign", "Dr. Doomsday"],
          ["winter", "Christmas"],
          ["new_year", "New Year 2027"],
          [null, "Paid VIP"],
        ].map(([key, label]) => (
          <button
            key={label}
            aria-pressed={e.event === key}
            onClick={() => {
              notify("");
              const next = sets.findIndex((x) => x.event === key);
              setIndex(next);
              history.replaceState(null, "", "#" + sets[next].id);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <article className="collection-scene" data-season={e.event}>
        <div>
          <ProfileCover
            mode={settings.colorTheme === "christmas-ivory" ? "light" : "dark"}
            key={e.id + play}
            outfit={collectionOutfit(e.name)}
            displayName={profile?.display_name || profile?.username || "MommyScans"}
            username={profile?.username ?? undefined}
            avatarUrl={profile?.avatar_url}
            bannerUrl={profile?.banner_url}
          />
          <nav>
            <button disabled={settings.reducedMotion} onClick={() => replay(play + 1)}>
              Replay
            </button>
            <button
              aria-pressed={!settings.reducedMotion}
              onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}
            >
              Effects {settings.reducedMotion ? "off" : "on"}
            </button>
          </nav>
        </div>
        <div>
          {details && (
            <RewardDialog
              locked
              title={e.name}
              onClose={() => setDetails(false)}
              image={
                "/cosmetics/svg/p-" +
                e.id +
                "-achievement_badge.svg" +
                (e.event === "sovereign" ? "?v=doom1" : "")
              }
            >
              <p>{status}</p>
              {product ? (
                <p>
                  {product.available
                    ? "Available through sandbox checkout."
                    : "Purchases are closed."}
                </p>
              ) : state && mission ? (
                <QuestProgress data={state} slug={"quest-" + e.id} />
              ) : (
                <p>{e.hint}</p>
              )}
              {!user && <Link href="/auth">Sign in to check progress</Link>}
            </RewardDialog>
          )}
          <button
            type="button"
            disabled={owned}
            aria-label={"How to unlock " + e.name}
            onClick={() => setDetails(true)}
          >
            <img
              className="edition-seal"
              src={
                "/cosmetics/svg/p-" +
                e.id +
                "-achievement_badge.svg" +
                (e.event === "sovereign" ? "?v=doom1" : "")
              }
              width="80"
              height="80"
              alt=""
            />
          </button>
          <small>
            {e.event === "sovereign" ? "Avengers: Doomsday · " : ""}
            {status}
          </small>
          <h2>{e.name}</h2>
          <p>Eight matching pieces · {e.rarity.replace("_", " ")}</p>
          {(!state || !e.rule) && (
            <p>
              {product
                ? (product.available ? "Sandbox " : "Proposed ") +
                  product.currency.toUpperCase() +
                  " $" +
                  (product.cents / 100).toFixed(2) +
                  " per set"
                : mission
                  ? (mission.is_active ? "" : "Proposed · ") +
                    mission.eligibility_rules.eventChapters +
                    " new event chapters + " +
                    mission.eligibility_rules.eventDays +
                    " event days"
                  : e.hint}
            </p>
          )}
          {state && <QuestProgress data={state} slug={"quest-" + e.id} />}
          {me.isError ? (
            <p>Ownership unavailable</p>
          ) : owned ? (
            <p>
              {equipped
                ? "Equipped"
                : product
                  ? "Purchased"
                  : e.vip
                    ? "Active membership"
                    : "Owned"}
            </p>
          ) : state ? (
            <button onClick={() => setDetails(true)}>Locked · How to unlock</button>
          ) : null}
          {user && product?.available && open && active && state && !owned && (
            <button disabled={busy} onClick={checkout}>
              Test checkout
            </button>
          )}
          <p role="status">{notice}</p>
          <Link href={user ? "/profile?edition=" + e.id : "/auth"}>
            {user ? "Open in Profile Studio" : "Sign in to check ownership"} →
          </Link>
        </div>
      </article>
      <nav aria-label="Editions" className="editions">
        {sets.map(
          (item, i) =>
            item.event === e.event && (
              <button
                key={item.id}
                aria-pressed={i === index}
                onClick={() => {
                  notify("");
                  setIndex(i);
                  if (!state?.catalog.filter((c) => c.edition === item.id && c.eligible).length)
                    setDetails(true);
                  history.replaceState(null, "", "#" + item.id);
                }}
              >
                <img
                  src={
                    "/cosmetics/svg/p-" +
                    item.id +
                    "-achievement_badge.svg" +
                    (item.event === "sovereign" ? "?v=doom1" : "")
                  }
                  alt=""
                  width={64}
                  height={64}
                />
                {item.name}
              </button>
            ),
        )}
      </nav>
    </section>
  );
}
