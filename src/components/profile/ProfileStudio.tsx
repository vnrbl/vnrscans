"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Check,
  Lock,
  Sun,
  Moon,
  Search,
  SlidersHorizontal,
  X,
  RefreshCw,
  MessageSquare,
  ChartNoAxesColumn,
  Bookmark,
  ChevronRight,
} from "lucide-react";
import { RewardDialog } from "@/components/cosmetics/RewardDialog";
import { pathSteps } from "@/lib/cosmetics/path";
import { currentSeason } from "@/lib/cosmetics/seasons";
import { toast } from "sonner";
import { useRefreshIdentities } from "@/components/cosmetics/Identity";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_EQUIPPED_COSMETICS as defaults,
  SLOT_FIELD,
  RARITY_META,
  type CosmeticItem,
  type CosmeticSlot,
  type EquippedCosmeticsState,
  type VipTierId,
} from "@/lib/cosmetics/catalog";
import type { EvaluatedAchievement, VerifiedProgressionStats } from "@/lib/achievements/catalog";
import {
  ProfileCover,
  CommentDecorationCard,
  Portrait,
  IdentityName,
  CosmeticThumbnailPreview,
  CosmeticTagChip,
  BadgeRow,
  collectionOutfit,
  getMaterialFinish,
} from "@/components/cosmetics/CosmeticArt";
import {useReaderSettings} from "@/contexts/ReaderSettingsContext";
import {QuestProgress} from "@/components/cosmetics/QuestProgress";
import type {FullUserCosmeticsPayload} from "@/lib/cosmetics/server";
import "./studio.css";

interface EnrichedCosmetic extends CosmeticItem {
  eligible: boolean;
  reason: string;
  source: string | null;
}

interface StudioApiPayload {
  previewSeason?:number;
  editions?:Record<string,number[]>;
 quests:FullUserCosmeticsPayload["quests"];
  userId: string;
  migrationActive: boolean;
  vip: { isVip: boolean; tier: VipTierId | null; expiresAt: string | null };
  stats: VerifiedProgressionStats;
  equipped: EquippedCosmeticsState;
  strippedOnLoad: string[];
  catalog: EnrichedCosmetic[];
  achievements: EvaluatedAchievement[];
  roles: string[];
}

const PAGE_SIZE = 6;

type CollectionFamily =
  | ""
  | "cultivation"
  | "christmas"
  | "winter"
  | "vip"
  | "archive";

function classifyCosmeticFamily(item: CosmeticItem): Exclude<CollectionFamily, ""> {
  const hay = `${item.collection} ${item.edition ?? ""} ${item.name}`.toLowerCase();
  if (
    hay.includes("christmas") ||
    hay.includes("holly") ||
    hay.includes("noel") ||
    hay.includes("noël") ||
    hay.includes("yule") ||
    hay.includes("advent") ||
    hay.includes("santa")
  ) {
    return "christmas";
  }
  if (
    hay.includes("winter") ||
    hay.includes("knit") ||
    hay.includes("frost") ||
    hay.includes("nordic") ||
    hay.includes("first dawn")
  ) {
    return "winter";
  }
  if (
    item.eligibilityType === "vip" ||
    hay.includes("insignia") ||
    hay.includes("regent") ||
    hay.includes("vip")
  ) {
    return "vip";
  }
  if (
    pathSteps.some((p) => p.id === item.edition) ||
    hay.includes("realm") ||
    hay.includes("dao") ||
    hay.includes("qi ") ||
    hay.includes("sparrow") ||
    hay.includes("crane") ||
    hay.includes("tiger") ||
    hay.includes("viper") ||
    hay.includes("phoenix") ||
    hay.includes("dragon") ||
    hay.includes("immortal") ||
    hay.includes("sovereign")
  ) {
    return "cultivation";
  }
  return "archive";
}

const FAMILY_LABELS: Record<Exclude<CollectionFamily, "">, string> = {
  cultivation: "Cultivation",
  christmas: "Christmas Festive",
  winter: "Winter & Seasonal",
  vip: "VIP Regalia",
  archive: "Archive & Badges",
};

const sections = {
  avatar_decoration: "Avatars",
  profile_frame: "Frames",
  comment_decoration: "Comments",
  nameplate: "Nameplates",
  name_style: "Styles",
  tag: "Tags",
  title: "Titles",
  achievement_badge: "Badges",
  profile_effect: "Effects",
  all: "All items",
};
type Tab = keyof typeof sections;
function wearing(o: EquippedCosmeticsState, i: CosmeticItem) {
  return i.slot === "achievement_badge"
    ? o.featuredBadgeIds.includes(i.id)
    : o[SLOT_FIELD[i.slot]] === i.id;
}
function tryItem(o: EquippedCosmeticsState, i: CosmeticItem, remove = false) {
  if (i.slot !== "achievement_badge") {
    const key = SLOT_FIELD[i.slot];
    return { ...o, [key]: remove ? defaults[key] : i.id };
  }
  const rest = o.featuredBadgeIds.filter((id) => id !== i.id);
  return { ...o, featuredBadgeIds: remove ? rest : [...rest, i.id] };
}
function achievementItem(a: EvaluatedAchievement, isAdmin = false): EnrichedCosmetic {
  const d = a.definition;
  const unlocked = a.unlocked && !a.newlyUnlocked;
  return {
    id: d.slug,
    slug: d.slug,
    collection: d.isLegacy ? "Legacy" : "Achievements",
    slot: "achievement_badge",
    name: d.name,
    description: d.description,
    rarity: d.rarity,
    eligibilityType: "achievement",
    requiredAchievementSlug: d.slug,
    permanentOnVipEnd: true,
    assetSvg: "/cosmetics/svg/achievement-" + d.slug + ".svg",
    accentColor: RARITY_META[d.rarity].color,
    secondaryColor: "",
    unlockHint: d.isLegacy ? "Historical awards only" : d.description,
    isActive: true,
    version: d.ruleVersion,
    eligible: isAdmin || unlocked,
    reason: isAdmin && !unlocked
      ? "owned_grant"
      : d.isLegacy
        ? "legacy"
        : d.catalogStatus === "future_catalog"
          ? "retired"
          : "achievement",
    source: isAdmin && !unlocked ? "admin_grant" : "achievement",
  };
}
export function ProfileStudio({
  displayName,
  username,
  avatarUrl,
  bannerUrl,
  framing,
  presetTitle,
  avatarShape,
  bannerVideo,
  bannerStyle,
  onSaved,
  initialTab = "avatar_decoration",
}: Omit<React.ComponentProps<typeof ProfileCover>, "outfit"> & {
  initialTab?: Tab;
  onSaved?: (equipped: EquippedCosmeticsState) => void;
}) {
  const { user } = useAuth();
  const refresh = useRefreshIdentities();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [data, setData] = useState<StudioApiPayload | null>(null);
  const [draft, setDraft] = useState<EquippedCosmeticsState>(defaults);
  const [savedSnapshot, setSavedSnapshot] = useState<EquippedCosmeticsState>(defaults);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState("");
  const [family, setFamily] = useState<CollectionFamily>("");
  const [order, setOrder] = useState("collection");
  const [filter, setFilter] = useState("");
  const [rarity, setRarity] = useState("");
  const [filters, setFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selected, select] = useState<EnrichedCosmetic>();
  const [lockedInfo, explain] = useState<EnrichedCosmetic>();
  const [rewards, showRewards] = useState<string[]>([]);
  const [setMode, showSet] = useState(false);
  const {settings,updateSettings}=useReaderSettings();
  const [replay,play]=useState(0);
  const [mode, setTone] = useState<"dark" | "light">("dark");
  const rows = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (rows.current) rows.current.open = window.innerWidth > 760;
  }, [loading, data?.userId]);
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (selected) sheet.current?.showModal();
  }, [selected]);
  useEffect(() => {
    if (document.documentElement.dataset.themeMode === "light") setTone("light");
  }, []);
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [tab, search, collection, family, filter, rarity, order]);
  const loadState = React.useCallback(async () => {
    setLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setData(null);
        setLoading(false);
        return;
      }
      const res = await fetch("/api/cosmetics/me", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const payload = (await res.json()) as StudioApiPayload;
      if (payload.userId !== user?.id) return;
      setData(payload);
      const edition=new URLSearchParams(location.search).get("edition");
      const match=payload.catalog.find(i=>i.edition===edition);
      if(match){setCollection(match.collection);select(match);showSet(true)}
      setDraft(payload.equipped);
      setSavedSnapshot(payload.equipped);
      if (payload.strippedOnLoad.length > 0) {
        toast.info("Expired or ineligible cosmetics were reset to safe defaults.");
      }
    } catch {
      toast.error("Could not load verified cosmetics inventory.");
    } finally {
      setLoading(false);
    }
  },[user?.id]);

  useEffect(() => {
    setData(null);
    showRewards([]);
    explain(undefined);
    select(undefined);
    if (user?.id) {
      void loadState();
    } else {
      setLoading(false);
    }
  }, [user?.id,loadState]);

  const handleSyncProgress = async () => {
    setSyncing(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/cosmetics/sync-progress", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const payload = (await res.json()) as {
        newlyUnlocked: Array<{ slug: string; name: string }>;
        state: StudioApiPayload;
      };
      setData(payload.state);
      setSavedSnapshot(payload.state.equipped);
      setDraft((current) =>
        JSON.stringify(current) === JSON.stringify(savedSnapshot)
          ? payload.state.equipped
          : current,
      );
      refresh();
      if (payload.newlyUnlocked.length > 0) {
        showRewards(payload.newlyUnlocked.map(item => item.slug));
      } else {
        toast.success("Progress synced from verified reading records.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleSave = async (look = draft) => {
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) throw new Error("Sign in to save cosmetics.");

      const res = await fetch("/api/cosmetics/equip", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(look),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        equipped?: EquippedCosmeticsState;
      };
      if (!res.ok || !json.equipped) {
        throw new Error(json.error || "Cannot equip ineligible cosmetic.");
      }
      setSavedSnapshot(json.equipped);
      setDraft(json.equipped);
      onSaved?.(json.equipped);
      refresh();
      toast.success("Profile updated.");
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <p role="status" className="p-6">
        Opening your collection…
      </p>
    );
  if (!data || data.userId !== user?.id)
    return (
      <div role="alert" className="p-6">
        {user ? (
          <>
            Inventory unavailable.{" "}
            <button type="button" onClick={loadState}>
              Try again
            </button>
          </>
        ) : (
          "Sign in to view your collection."
        )}
      </div>
    );

  const isAdmin = data.roles.includes("admin");
  const inventory = [...data.catalog, ...data.achievements.map((a) => achievementItem(a, isAdmin))];
  const dirty = JSON.stringify(draft) !== JSON.stringify(savedSnapshot);
  const blocked =
    inventory.some((i) => wearing(draft, i) && !i.eligible) ||
    draft.featuredBadgeIds.some((id) => !inventory.some((i) => i.id === id && i.eligible));
  const me = {
    displayName,
    username,
    avatarUrl,
    bannerUrl,
    mode,
    framing,
    presetTitle,
    avatarShape,
    bannerVideo,
    bannerStyle,
  };
  const items = inventory
    .filter(
      (i) =>
        (tab === "all" || i.slot === tab) &&
        (!family || classifyCosmeticFamily(i) === family) &&
        (!collection || i.collection === collection) &&
        (!rarity || i.rarity === rarity) &&
        (!filter ||
          (filter === "owned"
            ? i.eligible
            : filter === "locked"
              ? !i.eligible
              : filter === "equipped"
                ? wearing(savedSnapshot, i)
                : i.eligibilityType === "vip")) &&
        [i.name, i.collection, i.description]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase().trim()),
    )
    .sort((a, b) =>
      order === "name"
        ? a.name.localeCompare(b.name)
        : order === "rarity"
          ? RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank
          : order === "owned"
            ? Number(b.eligible) - Number(a.eligible)
            : Number(a.collection === "Default") - Number(b.collection === "Default") ||
              a.collection.localeCompare(b.collection),
    );
  const visibleItems = items.slice(0, visibleCount);
  const remainingCount = Math.max(0, items.length - visibleItems.length);
  const reward = !rewards.length ? undefined : inventory.find(i => i.id === rewards[0] && i.eligible) ??
    inventory.find(i => i.requiredAchievementSlug === rewards[0] && i.eligible);
  const rewardSet = reward?.edition && inventory.filter(i => i.edition === reward.edition && i.eligible);
  const nextReward = () => showRewards(queue => queue.slice(1));
  const rewardLook = reward && (rewardSet && rewardSet.length >= 8
    ? collectionOutfit(reward.collection, rewardSet) : tryItem(savedSnapshot, reward));
  const status = (i: EnrichedCosmetic) =>
    wearing(savedSnapshot, i)
      ? "Equipped"
      : i.reason === "legacy"
        ? i.eligible
          ? "Legacy · earned"
          : "Legacy"
        : i.eligible
          ? i.rank ? "Current rank" : i.eligibilityType === "creator" ? "Admin access" : i.eligibilityType === "purchase" ? "Purchased" : i.source === "vip"
            ? "Active"
            : "Owned"
          : i.reason === "retired"
            ? "Unavailable"
            : i.reason === "expired_vip" &&
                data.vip.expiresAt &&
                Date.parse(data.vip.expiresAt) < Date.now()
              ? "Expired"
              : "Locked";
  const pieces =
    selected && selected.id !== selected.requiredAchievementSlug
      ? data.catalog.filter((i) => i.collection === selected.collection)
      : [];
  const allOwned = setMode ? pieces.every((i) => i.eligible) : selected?.eligible;
  const pinned = selected && wearing(draft, selected);
  const previewLabels={...Object.fromEntries(pathSteps.filter(p=>p.track==="tier"&&data.previewSeason).map(p=>[p.id,"S"+data.previewSeason])),...data.equipped.rankLabels};
  const preview = {...(selected
    ? setMode
      ? collectionOutfit(selected.collection, pieces)
      : tryItem(draft, selected)
    : draft),rankLabels:previewLabels};
  const versions=selected?.edition ? data.editions?.[selected.edition]??[]:[];
  async function chooseVersion(edition:string,season:number){
    setSaving(true);
    try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session||session.user.id!==user?.id)throw Error();
     const r=await fetch("/api/cosmetics/path",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({edition,season})});
     if(!r.ok)throw Error();
     const fresh=await fetch("/api/cosmetics/me",{cache:"no-store",headers:{Authorization:"Bearer "+session.access_token}});
     if(!fresh.ok)throw Error();
     setData(await fresh.json());refresh();
    }catch{toast.error("Could not select this season.")}finally{setSaving(false)}
  }
  const full = preview.featuredBadgeIds.length > 6;
  const achievement = data.achievements.find(
    (a) => a.definition.slug === selected?.requiredAchievementSlug,
  );
  const close = () => sheet.current?.close();
  const activeFilters = [collection, family, filter, rarity].filter(Boolean).length;
  function clear() {
    setSearch("");
    setFilter("");
    setRarity("");
    setCollection("");
    setFamily("");
    setTab("all");
  }
  return (
    <>
    {lockedInfo && <RewardDialog locked title={lockedInfo.name} onClose={() => explain(undefined)}
      image={lockedInfo.slot === "achievement_badge" ? lockedInfo.assetSvg : undefined}
      action={<button type="button" onClick={() => {select(lockedInfo); explain(undefined);}}>Preview</button>}>
      {lockedInfo.eligibilityType === "purchase" ? <p>Purchases are closed. This set is preview only.</p>
        : lockedInfo.reason === "retired" ? <p>This item is currently unavailable.</p>
        : !data.quests[lockedInfo.requiredAchievementSlug ?? ""] && <p>{lockedInfo.unlockHint}</p>}
      <QuestProgress data={data} slug={lockedInfo.requiredAchievementSlug}/>
      {data.achievements.find(a => a.definition.slug === lockedInfo.requiredAchievementSlug)?.criteria.map(c =>
        <p key={c.key}>{c.label} · {c.current} / {c.target}</p>)}
      {pathSteps.some(p=>p.id===lockedInfo.edition) && <a href="/cultivation">View quests and claim rewards</a>}
      {lockedInfo.rank && <a href="/leaderboard">View S{currentSeason()} standings</a>}
      {lockedInfo.rarity === "limited" && <a href={"/collections#"+lockedInfo.edition}>Event dates and availability</a>}
    </RewardDialog>}
    {reward && rewardLook && <RewardDialog
      title={rewardSet ? reward.collection : reward.name}
      image={rewardSet ? rewardSet.find(i=>i.slot==="achievement_badge")?.assetSvg : reward.assetSvg}
      onClose={nextReward} action={rewardLook.featuredBadgeIds.length <= 6 &&
        <button type="button" disabled={saving} onClick={async () => {
          if (await handleSave(rewardLook)) nextReward();
        }}>{rewardSet ? "Equip set" : "Equip badge"}</button>}>
      <p>{rewardLook.featuredBadgeIds.length > 6 ? "Unpin one of your six badges in Profile Studio to equip this one." :
        rewardSet ? "Equipping the set replaces your current look and featured badges." : "Pin this achievement to your profile."}</p>
      {dirty && <p>Equipping will replace unsaved changes.</p>}
      {rewards.length > 1 && <p>{rewards.length-1} more rewards</p>}
    </RewardDialog>}
    <section className="atelier" aria-label="Profile Studio">
      <header>
        <h2>Profile Studio</h2>
        <a href="/cultivation">Rank rewards →</a>
        <a href="/collections">Seasonal collections →</a>
        <button type="button" onClick={handleSyncProgress} disabled={saving || syncing}>
          <RefreshCw size={15} />
          {syncing ? "Syncing…" : "Sync progress"}
        </button>
      </header>
      <div className="atelier-body">
        <div className="atelier-stage">
          <div className="atelier-label">
            <span>Profile preview</span>
            <button
              type="button"
              aria-label="Switch preview theme"
              onClick={() => setTone(mode === "dark" ? "light" : "dark")}
            >
              {mode === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
          <ProfileCover {...me} outfit={draft} key={JSON.stringify(draft)+replay} />
          <button className="replay" type="button" aria-pressed={!settings.reducedMotion} onClick={()=>updateSettings({reducedMotion:!settings.reducedMotion})}>Effects {settings.reducedMotion?"off":"on"}</button>
          <details className="atelier-rows" ref={rows}>
            <summary>Comments & rankings</summary>
            {[false, true].map((rank) =>
              rank ? (
                <div data-tone={mode} key="rank">
                  <ChartNoAxesColumn size={16} aria-label="Ranking" />
                  <Portrait
                    labels={data.equipped.rankLabels}
                    {...me}
                    decorationId={draft.avatarDecorationId}
                    size={32}
                    staticOnly
                  />
                  <IdentityName name={displayName} outfit={draft} mode={mode} compact />
                  <BadgeRow
                    outfit={{ ...draft, featuredBadgeIds: draft.featuredBadgeIds.slice(0, 1) }}
                    size={24}
                  />
                </div>
              ) : (
                <CommentDecorationCard
                  key="comment"
                  outfit={draft}
                  compact
                  staticOnly
                  className="p-2"
                >
                  <div data-tone={mode} className="flex items-center gap-2 flex-wrap">
                    <MessageSquare size={15} aria-label="Comment" />
                    <Portrait
                      labels={data.equipped.rankLabels}
                      {...me}
                      decorationId={draft.avatarDecorationId}
                      size={34}
                      staticOnly
                    />
                    <IdentityName name={displayName} outfit={draft} mode={mode} compact />
                    <CosmeticTagChip labels={data.equipped.rankLabels} tagId={draft.tagId} />
                  </div>
                </CommentDecorationCard>
              )
            )}
          </details>
          <label>
            <input
              type="checkbox"
              checked={draft.hideOptionalBadges}
              onChange={(e) => setDraft({ ...draft, hideOptionalBadges: e.target.checked })}
            />{" "}
            Hide featured badges
          </label>
          <footer>
            <span role="status">
              {blocked ? "Preview only" : dirty ? "Unsaved changes" : "Saved look"}
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={() => setDraft({ ...defaults, hideOptionalBadges: draft.hideOptionalBadges })}
            >
              Reset
            </button>
            <button type="button" disabled={!dirty || saving} onClick={() => setDraft(savedSnapshot)}>
              Cancel
            </button>
            <button
              className="studio-primary"
              type="button"
              disabled={saving || syncing || !dirty || blocked}
              onClick={() => void handleSave()}
            >
              {saving ? "Saving…" : "Apply"}
            </button>
          </footer>
        </div>
        <div className="atelier-browser">
          <nav aria-label="Cosmetic categories">
            {(Object.keys(sections) as Tab[]).map((t) => (
              <button type="button" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {sections[t]}
              </button>
            ))}
          </nav>
          <div
            role="group"
            aria-label="Collection themes"
            className="flex items-center gap-1.5 overflow-x-auto py-2.5 scrollbar-hide"
          >
            {(
              [
                ["", "All Themes"],
                ["cultivation", "Cultivation"],
                ["christmas", "Christmas Festive"],
                ["winter", "Winter & Seasonal"],
                ["vip", "VIP Regalia"],
                ["archive", "Archive & Badges"],
              ] as Array<[CollectionFamily, string]>
            ).map(([key, label]) => (
              <button
                key={key || "all"}
                type="button"
                aria-pressed={family === key}
                onClick={() => setFamily(family === key ? "" : key)}
                className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium transition-colors"
                style={
                  family === key
                    ? {
                        borderColor: "var(--gilt)",
                        color: "var(--gilt)",
                        background: "color-mix(in srgb, var(--gilt) 12%, var(--board))",
                      }
                    : undefined
                }
              >
                {label}
              </button>
            ))}
          </div>
          <div className="atelier-tools">
            <label>
              <Search size={16} />
              <input
                type="search"
                aria-label="Search collection"
                placeholder="Search collection"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select aria-label="Sort by" value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="collection">Collection</option>
              <option value="rarity">Rarity</option>
              <option value="owned">Owned first</option>
              <option value="name">Name</option>
            </select>
            <button
              type="button"
              aria-label="Filters"
              aria-expanded={filters}
              onClick={() => setFilters(!filters)}
            >
              <SlidersHorizontal size={17} />
              {activeFilters || null}
            </button>
          </div>
          {filters && (
            <div className="atelier-tools filters">
              <select
                aria-label="Collection"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
              >
                <option value="">All collections</option>
                {Array.from(new Set(inventory.map((i) => i.collection))).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <select
                aria-label="Ownership"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Any status</option>
                <option value="owned">Owned</option>
                <option value="locked">Locked</option>
                <option value="equipped">Equipped</option>
                <option value="vip">VIP</option>
              </select>
              <select
                aria-label="Rarity"
                value={rarity}
                onChange={(e) => setRarity(e.target.value)}
              >
                <option value="">Any rarity</option>
                {Object.entries(RARITY_META).map(([k, r]) => (
                  <option key={k} value={k}>
                    {r.label}
                  </option>
                ))}
              </select>
              <button type="button" onClick={clear}>
                Clear
              </button>
            </div>
          )}
          <div className="atelier-grid">
            {visibleItems.map((i) => (
              <button
                type="button"
                className="exhibit"
                data-selected={wearing(draft, i)}
                key={i.id}
                onClick={() => {
                  showSet(false);
                  if (i.eligible) select(i);
                  else explain(i);
                }}
                aria-pressed={wearing(draft, i)}
              >
                <span
                  aria-hidden="true"
                  className="exhibit-art"
                  data-finish={getMaterialFinish(i)}
                  data-tone={mode}
                  style={{ "--dye": i.accentColor } as React.CSSProperties}
                >
                  <CosmeticThumbnailPreview labels={previewLabels} item={i} {...me} />
                </span>
                <span className="exhibit-copy">
                  <strong>{i.rank && (data.equipped.rankLabels?.[i.rank] || "Podium #"+i.rank)+" · "}{i.name}</strong>
                  <span className="tabular-nums">
                    <i style={{ background: RARITY_META[i.rarity].color }} />
                    {RARITY_META[i.rarity].label} · {FAMILY_LABELS[classifyCosmeticFamily(i)]} · {status(i)}
                  </span>
                </span>
                <span className="exhibit-mark">
                  {wearing(draft, i) ? (
                    <Check size={16} />
                  ) : i.eligible ? (
                    <Bookmark size={14} />
                  ) : (
                    <Lock size={14} />
                  )}
                </span>
              </button>
            ))}
          </div>
          {!items.length && (
            <p role="status">
              No matching pieces.{" "}
              <button type="button" onClick={clear}>
                Show all
              </button>
            </p>
          )}
          {items.length > PAGE_SIZE && (
            <div className="atelier-pager">
              <span>
                Showing {visibleItems.length} of {items.length}
              </span>
              <div className="atelier-pager-actions">
                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  >
                    Show {Math.min(PAGE_SIZE, remainingCount)} more ({remainingCount} left)
                  </button>
                )}
                {visibleCount > PAGE_SIZE && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(PAGE_SIZE)}
                  >
                    Show less
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <dialog ref={sheet} data-lenis-prevent aria-labelledby="item-heading" onClose={() => select(undefined)}>
        {selected && (
          <>
            <header>
              <span>{selected.collection}</span>
              <button aria-label="Close details" type="button" onClick={close}>
                <X size={18} />
              </button>
            </header>
            <div className="studio-detail">
              <div>
                <ProfileCover {...me} outfit={preview} key={String(setMode)+replay} />
                <button type="button" className="replay" disabled={settings.reducedMotion} onClick={()=>play(n=>n+1)}>Replay reveal</button>
                {selected.slot === "achievement_badge" && !setMode && (
                  <div className="studio-medal">
                    <CosmeticThumbnailPreview labels={previewLabels} item={selected} {...me} />
                  </div>
                )}
              </div>
              <div>
                <small>
                  {RARITY_META[selected.rarity].label} · {status(selected)} ·{" "}
                  {selected.rank ? data.equipped.rankLabels?.[selected.rank]||"Rank only":selected.eligibilityType==="purchase"?"Event purchase":selected.eligibilityType==="creator"?"Administrator":selected.source === "admin_grant"
                    ? "Granted"
                    : selected.eligibilityType === "vip"
                      ? "VIP"
                      : selected.eligibilityType === "default"
                        ? "Standard"
                        : "Achievement"}
                </small>
                {selected.edition && versions.length>1 && <label>Inscription for all eight pieces
                <select disabled={saving} value={Number(data.equipped.rankLabels?.[selected.edition]?.split(" ")[0].slice(1))} onChange={e=>void chooseVersion(selected.edition!,Number(e.target.value))}>
                {versions.map(n=><option key={n} value={n}>S{n}</option>)}</select></label>}
                <h3 id="item-heading">
                  {setMode ? selected.collection.split(" — ").at(-1) : selected.name}
                </h3>
                <p>
                  {setMode
                    ? pieces.length + " matching pieces. Applying a set replaces the current look."
                    : selected.description}
                </p>
                <QuestProgress data={data} slug={selected.requiredAchievementSlug}/>
                {pathSteps.some(p => p.id === selected.edition) && !selected.eligible && <a href="/cultivation">View rank and realm quests →</a>}
                {selected.rarity==="limited"&&<a href={"/collections#"+selected.edition}>Check event availability →</a>}
                {setMode ? (
                  <>
                    <ul>
                      {pieces.map((p) => (
                        <li key={p.id}>
                          <span>{p.name}</span>
                          <small>{status(p)}</small>
                        </li>
                      ))}
                    </ul>
                    {[...new Set(pieces.filter((p) => !p.eligible&&!p.requiredAchievementSlug?.startsWith("quest-")).map((p) => p.unlockHint))].map(
                      (h) => (
                        <p key={h}>{h}</p>
                      ),
                    )}
                  </>
                ) : (
                  <>
                    {!selected.requiredAchievementSlug?.startsWith('quest-')&&<p>{selected.unlockHint}</p>}
                    {achievement && (
                      <div>
                        {achievement.unlockedAt && !achievement.newlyUnlocked && (
                          <p>Earned {new Date(achievement.unlockedAt).toLocaleDateString()}</p>
                        )}
                        {achievement.criteria.map((c) => (
                          <p key={c.key}>
                            {c.label} · {c.current} / {c.target}
                          </p>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {pieces.length > 1 && selected.collection !== "Default" && (
                  <button type="button" onClick={() => showSet(!setMode)}>
                    {setMode ? "Preview single item" : "Preview full set"}
                    <ChevronRight size={15} />
                  </button>
                )}
                {full && <p>Unpin a badge first. You can feature six.</p>}
                {!allOwned && <p role="status">Locked · Preview only</p>}
              </div>
            </div>
            <footer>
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !allOwned ||
                  full ||
                  saving ||
                  (pinned && !setMode && selected.eligibilityType === "default")
                }
                className="studio-primary"
                onClick={() => {
                  setDraft(
                    !setMode && pinned
                      ? tryItem(draft, selected, true)
                      : { ...preview, hideOptionalBadges: draft.hideOptionalBadges },
                  );
                  close();
                }}
              >
                {!allOwned
                  ? "Locked"
                  : setMode
                    ? "Use set"
                    : pinned
                      ? selected.eligibilityType === "default"
                        ? "Equipped"
                        : "Remove"
                      : "Try on"}
              </button>
            </footer>
          </>
        )}
      </dialog>
    </section>
    </>
  );
}
