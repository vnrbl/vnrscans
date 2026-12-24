"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import {
  COSMETIC_MAP,
  RARITY_META,
  type CosmeticItem,
  type CosmeticRarity,
} from "@/lib/cosmetics/catalog";
import { SeasonInsignia,inscription } from "./SeasonInsignia";
import { cn } from "@/lib/utils";

export function StaffRoleChip({ role, className }: { role: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border border-[var(--status-info)]/60 bg-[var(--status-info)]/15 px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--status-info)] leading-none",
        className,
      )}
      title={`Verified platform role: ${role}`}
    >
      <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      {role}
    </span>
  );
}

export type MaterialFinish = "gold" | "silver" | "crimson" | "jade" | "astral" | "divine";

const GOLD_HEX_RE = /^#(d9b674|d4a64a|c99a3f|c69a42|f6df9c|f6d281|f4d793|e9bd67|b79149|bd9c5e|e5bc72|efd084|ffe0a6|f0ce7a|fceab3|d3a058|ee9654|e4ba71|e6bd84|efc694)/i;

export function getMaterialFinish(item?: CosmeticItem | null): MaterialFinish | undefined {
  if (!item || item.eligibilityType === "default") return undefined;
  const hay = `${item.id} ${item.collection} ${item.name}`.toLowerCase();
  const colors = `${item.accentColor || ""} ${item.secondaryColor || ""}`;

  if (
    /sovereign|founder|gilded|eternal[\s-]archive|supreme[\s-]god|holly|saffron|emerald[\s-]dominion|timekeeper|midnight[\s-]noel|lantern|copper/.test(
      hay,
    ) ||
    GOLD_HEX_RE.test(item.accentColor || "")
  ) {
    return "gold";
  }
  if (item.rarity === "divine" || /divine|celestial|primordial|heavenly|aurora/.test(hay)) {
    return "divine";
  }
  if (/crimson|empress|regent|ruby|eternal[\s-]god|ember|sabre/.test(hay)) {
    return "crimson";
  }
  if (/jade|supporter|emerald|ascendant[\s-]god|reed|cedar|pearl|sunken|iron[\s-]oath|doom|doomsday|throne[\s-]of[\s-]doom/.test(hay)) {
    return "jade";
  }
  if (
    GOLD_HEX_RE.test(colors) ||
    item.rarity === "god_emperor" ||
    item.rarity === "legendary"
  ) {
    return "gold";
  }
  if (/astral|abyssal|violet|storm|owl|eclipse|void|lotus/.test(hay) || item.rarity === "epic" || item.rarity === "mythic") {
    return "astral";
  }
  return "silver";
}

function getLegacyFinish(decorationId?: string | null): MaterialFinish | undefined {
  if (!decorationId) return undefined;
  if (/^(gold|bronze)$/.test(decorationId)) return "gold";
  if (/^(divine|creator)$/.test(decorationId)) return "divine";
  if (/^(fire|asura|sakura)$/.test(decorationId)) return "crimson";
  if (/^(qi|neon)$/.test(decorationId)) return "jade";
  if (/^(cyber|abyss|glitch|shadow|system)$/.test(decorationId)) return "astral";
  if (/^(silver|platinum|iron)$/.test(decorationId)) return "silver";
  return undefined;
}

export function AchievementBadgeMedallion({
  rarity,
  name,
  svgOverride,
  size = 32,
  locked = false,
  finish,
  live = false,
  className,
}: {
  rarity: CosmeticRarity;
  name: string;
  svgOverride?: string | null;
  size?: number;
  locked?: boolean;
  finish?: MaterialFinish;
  live?: boolean;
  className?: string;
}) {
  const meta = RARITY_META[rarity] || RARITY_META.common;
  const asset = svgOverride || meta.badgeSvg;
  const src =
    size <= 34 && asset.startsWith("/cosmetics/svg/")
      ? asset.replace(".svg", "-compact.svg")
      : asset;
  const resolvedFinish =
    finish ||
    (rarity === "legendary" || rarity === "god_emperor"
      ? "gold"
      : rarity === "divine"
        ? "divine"
        : rarity === "mythic"
          ? "crimson"
          : rarity === "epic"
            ? "astral"
            : undefined);

  return (
    <span
      className={cn("folio-medal-wrap", className)}
      data-grade={meta.rank}
      data-finish={!locked ? resolvedFinish : undefined}
      data-live={!locked && live ? "true" : undefined}
      style={{ width: size, height: size }}
    >
      {meta.rank >= 3 && size >= 22 && <svg aria-hidden="true" viewBox="0 0 100 100" className="medal-rim" style={{color: meta.color}}>
        <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeDasharray={meta.rank >= 5 ? "19 3 2 3" : "4 4"}/>
        {Array.from({length: meta.rank >= 6 ? 8 : meta.rank >= 4 ? 4 : 2}).map((_,i,all)=>
          <path key={i} transform={"rotate("+360*i/all.length+" 50 50)"} d="M50 0L54 5L50 11L46 5Z" fill="currentColor" stroke="#fff2c9" strokeWidth=".9"/>)}
      </svg>}
      <img
        src={src}
        alt={name}
        title={`${name} (${meta.label})`}
        width={size}
        height={size}
        loading="eager"
        decoding="async"
        draggable={false}
        className={cn("shrink-0 select-none transition-opacity", locked && "opacity-85")}
        style={{ width: size, height: size }}
      />
    </span>
  );
}

import {
  SLOT_FIELD,
  COSMETIC_CATALOG,
  DEFAULT_EQUIPPED_COSMETICS,
  type EquippedCosmeticsState as Outfit,
  type CosmeticSlot,
} from "@/lib/cosmetics/catalog";
import { ACHIEVEMENT_CATALOG } from "@/lib/achievements/catalog";
import { READER_TITLE_PRESETS } from "@/lib/roles-store";
import { AvatarMedia } from "@/components/profile/AvatarMedia";
import "./art.css";
import { useReveal } from "./useReveal";

type Mode = "dark" | "light";
type Identity = {
  displayName: string;
  username?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  presetTitle?: string | null;
  avatarShape?: "circle" | "rounded";
  bannerStyle?: React.CSSProperties;
  bannerVideo?: boolean;
  framing?: React.ComponentProps<typeof AvatarMedia>["framing"];
  mode?: Mode;
};
const itemFor = (id: string | null | undefined, slot: CosmeticSlot) => {
  const item = id ? COSMETIC_MAP.get(id) : null;
  return item?.slot === slot ? item : null;
};
function asset(item?: CosmeticItem | null, compact = false, part = "") {
  return item?.assetSvg?.replace(".svg", (compact ? "-compact" : "") + part + ".svg");
}
export function AvatarWithDecoration({
  labels,
  decorationId,
  size = 48,
  children,
  className,
  staticOnly = false,
}: {
  labels?:Outfit["rankLabels"];
  decorationId?: string | null;
  size?: number;
  children: React.ReactNode;
  className?: string;
  staticOnly?: boolean;
}) {
  const item = itemFor(decorationId, "avatar_decoration");
  const legacy =
    decorationId &&
    /^(neon|gold|cyber|fire|sakura|shadow|qi|asura|system|abyss|glitch|divine|creator|bronze|iron|silver|platinum)$/.test(
      decorationId,
    );
  const src = legacy
    ? "/cosmetics/svg/archive-" + decorationId + (size <= 48 ? "-compact" : "") + ".svg"
    : asset(item, size <= 48);
  const finish = getMaterialFinish(item) || (legacy ? getLegacyFinish(decorationId) : undefined);
  const isLive = Boolean(src && finish && !staticOnly && size >= 28);
  return (
    <span
      className={cn("folio-face", className)}
      data-finish={finish}
      data-live={isLive ? "true" : undefined}
      style={{ width: size, height: size }}
    >
      <span className={cn("folio-mask", !src && "folio-unframed")}>{children}</span>
      {src && (
        <img
          key={src}
          src={src}
          alt=""
          decoding="async"
          className={cn("folio-halo-art", item?.animated && !staticOnly && size >= 28 && "folio-enter")}
        />
      )}
      <SeasonInsignia label={inscription(item,labels)} edition={item?.edition} avatar={size} still={staticOnly}/>
      {isLive && <span aria-hidden="true" className="folio-halo-sheen" />}
    </span>
  );
}
export function Portrait({
  labels,size,
  decorationId,
  avatarUrl,
  avatarShape,
  displayName,
  framing,
  staticOnly,
}: Identity & { labels?:Outfit["rankLabels"]; size: number; decorationId?: string | null; staticOnly?: boolean }) {
  const fallback = <img alt="" src="/cosmetics/fox.svg" />;
  return (
    <AvatarWithDecoration labels={labels}
      size={size}
      decorationId={decorationId}
      staticOnly={staticOnly}
      className={avatarShape === "rounded" ? "folio-rounded" : undefined}
    >
      {avatarUrl ? (
        <AvatarMedia
          staticOnly={staticOnly}
          alt={displayName}
          src={avatarUrl}
          fallback={fallback}
          framing={framing}
        />
      ) : (
        fallback
      )}
    </AvatarWithDecoration>
  );
}
export function ProfileFrameShell({
  frameId,
  season, labels,
  effectId,
  children,
  className,
  staticOnly = false,
  compact = false,
  proof,
}: {
  proof?: Outfit;
  season?: number;labels?:Outfit["rankLabels"];
  frameId?: string | null;
  effectId?: string | null;
  children: React.ReactNode;
  className?: string;
  staticOnly?: boolean;
  compact?: boolean;
}) {
  const frame = itemFor(frameId, "profile_frame"),
    fx = itemFor(effectId, "profile_effect");
  const stamps=proof?.rankLabels??labels;
  const engraved=inscription(frame,stamps,season)?frame:fx;
  const featured =
    proof &&
    [
      proof.avatarDecorationId,
      proof.tagId,
      proof.nameplateId,
      proof.titleId,
      proof.nameStyleId,
      ...proof.featuredBadgeIds,
    ]
      .map((id) => id && COSMETIC_MAP.get(id))
      .find((item) => item && item.assetSvg);
  const ref = useReveal(
    fx?.motion ?? frame?.motion ?? ((featured && featured.motion) || fx?.effectKind || "engrave"),
    [frame?.assetSvg, fx?.assetSvg, featured && featured.id].filter(Boolean).join(":"),
    compact || staticOnly,
  );
  const finish =
    getMaterialFinish(frame) || getMaterialFinish(fx) || getMaterialFinish(featured || undefined);
  const isLive = Boolean(finish && !compact && !staticOnly);
  return (
    <div
      ref={ref}
      className={cn("folio-shell", compact && "folio-mini", className)}
      data-framed={frame?.assetSvg ? "true" : undefined}
      style={frame?.assetSvg ? ({
        "--rim-dye": frame.accentColor,
        "--rim-metal": frame.secondaryColor || frame.accentColor,
        "--rim-width": (compact ? 3 : Math.min(10, 4 + Math.floor(RARITY_META[frame.rarity].rank * .75))) + "px",
      } as React.CSSProperties) : undefined}
      data-finish={finish}
      data-live={isLive ? "true" : undefined}
    >
      {children}
      <SeasonInsignia edition={engraved?.edition} label={inscription(engraved,stamps,season)} still={staticOnly||compact}/>
      <span
        aria-hidden
        className="folio-fittings"
        data-finish={finish}
        data-live={isLive ? "true" : undefined}
      >
        {frame?.assetSvg && isLive && <span aria-hidden="true" className="folio-frame-sheen" />}
        {frame?.assetSvg && (
          <>
            {[0, 1, 2, 3].map((n) => (
              <img
                key={n}
                className={"folio-corner corner-" + n}
                alt=""
                src={asset(frame, compact)}
              />
            ))}
            <img alt="" className="folio-crown" src={asset(frame, compact, "-crest")} />
            {!compact &&
              [false, true].map((right) => (
                <img
                  key={String(right)}
                  alt=""
                  className={"folio-side " + (right ? "right" : "")}
                  src={asset(frame, false, "-side")}
                />
              ))}
          </>
        )}
        {(fx?.assetSvg || frame?.assetSvg) && (
          <img
            key={effectId || frameId}
            className="folio-end"
            alt=""
            loading="lazy"
            src={fx?.assetSvg ? asset(fx, compact) : asset(frame, compact, "-crest")}
            style={{ rotate: fx?.assetSvg ? "0deg" : "180deg" }}
          />
        )}
      </span>
    </div>
  );
}
export function CommentDecorationCard({
  outfit,
  commentDecorationId,
  fallbackFrameId,
  children,
  className,
  style,
  compact = false,
  staticOnly = false,
}: {
  outfit?: Outfit | null;
  commentDecorationId?: string | null;
  fallbackFrameId?: string | null;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  compact?: boolean;
  staticOnly?: boolean;
}) {
  const explicitCommentId = commentDecorationId ?? outfit?.commentDecorationId;
  const commentItem = itemFor(explicitCommentId, "comment_decoration");
  const frameFallback =
    explicitCommentId === "comment-none"
      ? null
      : itemFor(fallbackFrameId ?? outfit?.profileFrameId, "profile_frame");
  const activeItem =
    commentItem && commentItem.eligibilityType !== "default"
      ? commentItem
      : frameFallback && frameFallback.eligibilityType !== "default"
        ? frameFallback
        : null;
  const decorated = Boolean(activeItem?.assetSvg);
  const finish = getMaterialFinish(activeItem);
  const isLive = Boolean(decorated && finish && !staticOnly && !compact);

  return (
    <div
      className={cn("folio-comment", compact && "folio-comment-mini", className)}
      data-decorated={decorated ? "true" : undefined}
      data-finish={decorated ? finish : undefined}
      data-live={isLive ? "true" : undefined}
      style={
        decorated && activeItem
          ? ({
              "--comment-dye": activeItem.accentColor,
              "--comment-metal": activeItem.secondaryColor || activeItem.accentColor,
              ...style,
            } as React.CSSProperties)
          : style
      }
    >
      {children}
      {decorated && activeItem && (
        <span
          aria-hidden="true"
          className="folio-comment-fittings"
          data-finish={finish}
          data-live={isLive ? "true" : undefined}
        >
          {[0, 1, 2, 3].map((n) => (
            <img
              key={n}
              className={"folio-comment-corner c-corner-" + n}
              alt=""
              loading="lazy"
              src={asset(activeItem, true)}
            />
          ))}
          <img
            alt=""
            loading="lazy"
            className="folio-comment-crest"
            src={asset(activeItem, true, "-crest")}
          />
          {!compact &&
            [false, true].map((right) => (
              <img
                key={String(right)}
                alt=""
                loading="lazy"
                className={"folio-comment-side" + (right ? " right" : "")}
                src={asset(activeItem, true, "-side")}
              />
            ))}
        </span>
      )}
    </div>
  );
}
export function NameplateBanner({
  nameplateId,
  children,
  className,
  compact = false,
  mode,
}: {
  nameplateId?: string | null;
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
  mode?: Mode;
}) {
  const plateItem = itemFor(nameplateId, "nameplate");
  const src = asset(plateItem, compact);
  const finish = getMaterialFinish(plateItem);
  return (
    <span
      className={cn(
        "folio-name",
        src && "folio-plate",
        src && compact && "folio-narrow",
        className,
      )}
      data-finish={src ? finish : undefined}
      data-live={src ? "true" : undefined}
      data-tone={src ? "dark" : mode}
      style={src ? { borderImageSource: "url(" + src + ")" } : undefined}
    >
      {children}
    </span>
  );
}
export function StyledDisplayName({
  styleId,
  name,
  className,
  mode,
  compact = false,
}: {
  styleId?: string | null;
  name: string;
  className?: string;
  mode?: Mode;
  compact?: boolean;
}) {
  const item = itemFor(styleId, "name_style"),
    style = item?.nameStyle,
    finish = getMaterialFinish(item);
  return (
    <span
      className={cn("folio-letter", className)}
      data-font={style?.fontClass}
      data-finish={finish}
      data-live={finish ? "true" : undefined}
      data-tone={mode}
      style={{ "--night": style?.colorDark, "--day": style?.colorLight } as React.CSSProperties}
    >
      {item?.assetSvg && <img alt="" src={asset(item, compact)} />}
      <bdi title={name}>{name}</bdi>
    </span>
  );
}
export function IdentityName({
  outfit,
  name,
  compact = false,
  mode,
}: {
  outfit?: Outfit;
  name: string;
  compact?: boolean;
  mode?: Mode;
}) {
  return (
    <NameplateBanner nameplateId={outfit?.nameplateId} compact={compact} mode={mode}>
      <StyledDisplayName name={name} compact={compact} styleId={outfit?.nameStyleId} />
    </NameplateBanner>
  );
}
export function CosmeticTagChip({
  labels,
  tagId,
  className,
}: {
  labels?: Record<string, string>;
  tagId?: string | null;
  className?: string;
}) {
  const i = itemFor(tagId, "tag");
  const finish = getMaterialFinish(i);
  return i ? (
    <span className={cn("folio-tag", className)} data-finish={finish} data-live="true">
      <img alt="" src={asset(i, true)} />
      {inscription(i,labels) ? inscription(i,labels)+" · "+i.displayLabel : i.displayLabel}
    </span>
  ) : null;
}
export function CosmeticTitleLine({
  labels,
  titleId,
  className,
}: {
  labels?: Record<string, string>;
  titleId?: string | null;
  className?: string;
}) {
  const i = itemFor(titleId, "title");
  const finish = getMaterialFinish(i);
  return i ? (
    <span className={cn("folio-title", className)} data-finish={finish} data-live="true">
      <img alt="" src={asset(i)} />
      {inscription(i,labels) ? inscription(i,labels)+" · "+i.displayLabel : i.displayLabel}
      <img alt="" src={asset(i)} />
    </span>
  ) : null;
}
export function BadgeRow({ outfit, size = 36 }: { outfit?: Outfit; size?: number }) {
  if (!outfit?.featuredBadgeIds.length || outfit.hideOptionalBadges) return null;
  return (
    <span className="folio-pins">
      {outfit.featuredBadgeIds.map((id) => {
        const catItem = COSMETIC_MAP.get(id);
        const i =
          itemFor(id, "achievement_badge") || ACHIEVEMENT_CATALOG.find((a) => a.slug === id);
        const rankLabel=inscription(catItem,outfit.rankLabels);
        return i ? (
          <span key={id} className="folio-insignia">
            <AchievementBadgeMedallion
              key={id}
              rarity={i.rarity}
              name={rankLabel || i.name}
              finish={getMaterialFinish(catItem)}
              live={size >= 22}
              svgOverride={
                "slug" in i && !COSMETIC_MAP.has(id)
                  ? "/cosmetics/svg/achievement-" + i.slug + ".svg"
                  : catItem?.assetSvg
              }
              size={size}
            />
            {rankLabel && <small>{rankLabel}</small>}
          </span>
        ) : null;
      })}
    </span>
  );
}
export function collectionOutfit(collection: string, items = COSMETIC_CATALOG): Outfit {
  const state = { ...DEFAULT_EQUIPPED_COSMETICS, featuredBadgeIds: [] as string[] };
  for (const i of items.filter((i) => i.collection === collection)) {
    if (i.slot === "achievement_badge") state.featuredBadgeIds.push(i.id);
    else state[SLOT_FIELD[i.slot]] = i.id;
  }
  return state;
}
function CoverScene({
  bannerUrl,
  bannerVideo,
  bannerStyle,
}: Pick<Identity, "bannerUrl" | "bannerVideo" | "bannerStyle">) {
  const video = bannerVideo || /\.(webm|mp4)(\?|$)/i.test(bannerUrl || "");
  return (
    <div className="folio-scene">
      {bannerUrl &&
        (video ? (
          <video src={bannerUrl} style={bannerStyle} muted playsInline preload="metadata" />
        ) : (
          <img alt="" src={bannerUrl} style={bannerStyle} />
        ))}
    </div>
  );
}
export function ProfileCover({
  outfit,
  mode = "dark",
  staticOnly = false,
  ...me
}: Identity & { outfit: Outfit; staticOnly?: boolean }) {
  return (
    <ProfileFrameShell
      proof={outfit}
      frameId={outfit.profileFrameId}
      effectId={outfit.profileEffectId}
      staticOnly={staticOnly}
    >
      <div className="folio-cover" data-tone={mode}>
        <CoverScene {...me} />
        <Portrait labels={outfit.rankLabels}
          {...me}
          size={108}
          decorationId={outfit.avatarDecorationId}
          staticOnly={staticOnly}
        />
        <IdentityName name={me.displayName} outfit={outfit} mode={mode} />
        {me.username && <small dir="auto">@{me.username}</small>}
        {outfit.titleId ? (
          <CosmeticTitleLine labels={outfit.rankLabels} titleId={outfit.titleId} />
        ) : (
          <PresetTitle label={me.presetTitle} />
        )}
        <div className="folio-ribbon">
          <CosmeticTagChip labels={outfit.rankLabels} tagId={outfit.tagId} />
          <BadgeRow outfit={outfit} />
        </div>
      </div>
    </ProfileFrameShell>
  );
}
export function CosmeticThumbnailPreview({
  labels,item,
  mode = "dark",
  displayName = "MommyScans",
  avatarUrl,
  bannerUrl,
  bannerVideo,
  bannerStyle,
  avatarShape,
  framing,
}: { labels?:Outfit["rankLabels"]; item: CosmeticItem } & Partial<Identity>) {
  const me = { displayName, avatarUrl, avatarShape, framing, staticOnly: true };
  switch (item.slot) {
    case "avatar_decoration":
      return <Portrait {...me} labels={labels} size={86} decorationId={item.id} />;
    case "profile_effect":
    case "profile_frame":
      if (item.slot === "profile_effect" && item.assetSvg)
        return (
          <div className="folio-proof">
            <Portrait {...me} size={55} />
            <bdi>{displayName}</bdi>
            <img alt="" src={item.assetSvg} />
          </div>
        );
      return (
        <ProfileFrameShell labels={labels} frameId={item.id} effectId={item.id} compact staticOnly>
          <div className="folio-sample" data-tone={mode}>
            <CoverScene bannerUrl={bannerUrl} bannerVideo={bannerVideo} bannerStyle={bannerStyle} />
            <Portrait {...me} size={38} />
            <bdi>{displayName}</bdi>
          </div>
        </ProfileFrameShell>
      );
    case "comment_decoration":
      return (
        <CommentDecorationCard
          commentDecorationId={item.id}
          compact
          staticOnly
          className="w-full"
        >
          <div className="folio-comment-sample" data-tone={mode}>
            <div className="flex items-center gap-2 min-w-0">
              <Portrait {...me} size={26} />
              <bdi className="font-semibold text-xs truncate">{displayName}</bdi>
            </div>
            <p className="text-[11px] opacity-85 text-left truncate">Peak chapter artwork!</p>
          </div>
        </CommentDecorationCard>
      );
    case "nameplate":
      return (
        <NameplateBanner mode={mode} className="folio-showplate" nameplateId={item.id}>
          <StyledDisplayName name={displayName} />
        </NameplateBanner>
      );
    case "name_style":
      return (
        <StyledDisplayName mode={mode} name={displayName} styleId={item.id} className="text-xl" />
      );
    case "title":
      return <CosmeticTitleLine labels={labels} titleId={item.id} />;
    case "tag":
      return (
        <span className="folio-token">
          <img src={item.assetSvg} alt="" />
          {inscription(item,labels) || item.displayLabel}
        </span>
      );
    case "achievement_badge":
      return (
        <AchievementBadgeMedallion
          rarity={item.rarity}
          name={item.name}
          svgOverride={item.assetSvg}
          size={96}
        />
      );
  }
}

export function PresetTitle({ label }: { label?: string | null }) {
  const n = READER_TITLE_PRESETS.findIndex((t) => t === label);
  if (n < 0) return null;
  const url = "/cosmetics/svg/preset-" + n + ".svg";
  return (
    <span className="folio-title">
      <img src={url} alt="" />
      {label}
      <img src={url} alt="" />
    </span>
  );
}
