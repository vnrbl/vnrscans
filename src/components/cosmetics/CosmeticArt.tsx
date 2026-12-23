"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  COSMETIC_MAP,
  RARITY_META,
  type CosmeticItem,
  type CosmeticRarity,
} from "@/lib/cosmetics/catalog";
import { cn } from "@/lib/utils";

/**
 * Shared reduced-motion + offscreen pause hook so decorative animations NEVER
 * waste battery, run in hidden tabs, or ignore user accessibility settings.
 */
function useCanAnimate(enabled: boolean): [React.RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [canAnimate, setCanAnimate] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      setCanAnimate(false);
      return;
    }
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      document.documentElement.getAttribute("data-reduced-motion") === "true";
    if (reduced) {
      setCanAnimate(false);
      return;
    }

    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) {
      setCanAnimate(true);
      return;
    }

    let inView = true;
    const sync = () => setCanAnimate(inView && !document.hidden);
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? false;
        sync();
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled]);

  return [ref, canAnimate];
}

export function AvatarWithDecoration({
  decorationId,
  size = 48,
  children,
  className,
  staticOnly = false,
}: {
  decorationId?: string | null;
  size?: number;
  children: React.ReactNode;
  className?: string;
  staticOnly?: boolean;
}) {
  const item = decorationId ? COSMETIC_MAP.get(decorationId) : null;
  const svgUrl = item?.assetSvg || item?.staticFallbackSvg || null;
  const [ref, canAnimate] = useCanAnimate(Boolean(item?.animated && !staticOnly));

  // Decoration extends slightly outside the avatar circle so the inner face stays 100% unobstructed.
  const outerSize = Math.round(size * 1.24);
  const offset = Math.round((outerSize - size) / 2);

  return (
    <div
      ref={ref}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <div className="relative z-10 h-full w-full overflow-hidden rounded-full">{children}</div>
      {svgUrl && (
        <img
          src={svgUrl}
          alt=""
          aria-hidden="true"
          width={outerSize}
          height={outerSize}
          loading={size <= 48 ? "lazy" : "eager"}
          decoding="async"
          draggable={false}
          className={cn(
            "pointer-events-none select-none absolute z-20 max-w-none",
            canAnimate && item?.id === "deco-vip-sovereign-archive" && "transition-transform duration-700"
          )}
          style={{
            width: outerSize,
            height: outerSize,
            top: -offset,
            left: -offset,
          }}
        />
      )}
    </div>
  );
}

export function ProfileFrameShell({
  frameId,
  effectId,
  children,
  className,
  staticOnly = false,
}: {
  frameId?: string | null;
  effectId?: string | null;
  children: React.ReactNode;
  className?: string;
  staticOnly?: boolean;
}) {
  const frameItem = frameId ? COSMETIC_MAP.get(frameId) : null;
  const effectItem = effectId ? COSMETIC_MAP.get(effectId) : null;
  const svgUrl = frameItem?.assetSvg || frameItem?.staticFallbackSvg || null;
  const shouldAnimate = Boolean(
    !staticOnly && (frameItem?.animated || effectItem?.animated) && effectItem?.effectKind !== "none"
  );
  const [ref, canAnimate] = useCanAnimate(shouldAnimate);

  return (
    <div
      ref={ref}
      className={cn("relative rounded-2xl", className)}
    >
      {children}

      {/* Ornamental SVG border frame overlay (never blocks clicks or covers text) */}
      {svgUrl && (
        <img
          src={svgUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          draggable={false}
          className="pointer-events-none select-none absolute -inset-[3px] z-20 h-[calc(100%+6px)] w-[calc(100%+6px)] rounded-[15px] object-fill"
        />
      )}

      {/* Optional restrained entrance effect (transforms/opacity only; zero continuous neon strobe) */}
      {canAnimate && effectItem?.effectKind === "sovereign_sheen" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-2xl"
        >
          <div
            className="h-full w-1/3 -skew-x-12 opacity-20"
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(252,234,179,0.55) 50%, transparent 100%)",
              animation: "cosmeticSheenOnce 2.6s cubic-bezier(0.22,1,0.36,1) 1 forwards",
            }}
          />
        </div>
      )}

      {canAnimate && effectItem?.effectKind === "regent_unfurl" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 rounded-t-2xl"
          style={{
            background: "linear-gradient(90deg, transparent 0%, #B91C3C 50%, transparent 100%)",
            animation: "cosmeticUnfurlOnce 1.2s cubic-bezier(0.22,1,0.36,1) 1 forwards",
          }}
        />
      )}

      {canAnimate && effectItem?.effectKind === "astral_glint" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-2xl"
          style={{
            background:
              "radial-gradient(420px 120px at 85% 0%, rgba(129,140,248,0.16), transparent 70%)",
            animation: "cosmeticFadePulseOnce 1.8s ease-out 1 forwards",
          }}
        />
      )}
    </div>
  );
}

export function NameplateBanner({
  nameplateId,
  mode = "dark",
  children,
  className,
}: {
  nameplateId?: string | null;
  mode?: "dark" | "light";
  children: React.ReactNode;
  className?: string;
}) {
  const item = nameplateId ? COSMETIC_MAP.get(nameplateId) : null;
  const plate = item?.nameplateStyle;
  if (!plate || plate.motif === "none") {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      className={cn("relative overflow-hidden rounded-xl border px-3.5 py-2.5", className)}
      style={{
        backgroundColor: mode === "light" ? plate.bgLight : plate.bgDark,
        borderColor: plate.border,
      }}
    >
      {/* Subtle engraved top hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-0 h-px opacity-50"
        style={{ backgroundColor: item.secondaryColor }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function StyledDisplayName({
  name,
  styleId,
  mode = "dark",
  className,
}: {
  name: string;
  styleId?: string | null;
  mode?: "dark" | "light";
  className?: string;
}) {
  const item = styleId ? COSMETIC_MAP.get(styleId) : null;
  const st = item?.nameStyle;

  const fontStyle: React.CSSProperties =
    st?.fontClass === "display"
      ? { fontFamily: "var(--font-display)", letterSpacing: "0.02em" }
      : st?.fontClass === "serif"
      ? { fontFamily: "var(--font-lora), Georgia, serif" }
      : st?.fontClass === "mono"
      ? { fontFamily: "var(--font-jetbrains-mono), monospace" }
      : { fontFamily: "var(--font-inter), Inter, sans-serif" };

  if (st?.subtleGradient && mode === "dark") {
    return (
      <span
        className={cn("bg-clip-text text-transparent font-bold", className)}
        style={{ ...fontStyle, backgroundImage: st.subtleGradient }}
      >
        {name}
      </span>
    );
  }

  return (
    <span
      className={cn("font-bold", className)}
      style={{
        ...fontStyle,
        color: st ? (mode === "light" ? st.colorLight : st.colorDark) : "inherit",
      }}
    >
      {name}
    </span>
  );
}

export function CosmeticTagChip({
  tagId,
  className,
}: {
  tagId?: string | null;
  className?: string;
}) {
  const item = tagId ? COSMETIC_MAP.get(tagId) : null;
  if (!item || item.slot !== "tag" || !item.displayLabel) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider leading-none",
        className
      )}
      style={{
        borderColor: `color-mix(in srgb, ${item.accentColor} 65%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${item.accentColor} 16%, transparent)`,
        color: "var(--foreground)",
      }}
    >
      {item.displayLabel}
    </span>
  );
}

export function CosmeticTitleLine({
  titleId,
  className,
}: {
  titleId?: string | null;
  className?: string;
}) {
  const item = titleId ? COSMETIC_MAP.get(titleId) : null;
  if (!item || item.slot !== "title" || !item.displayLabel) return null;

  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}
      style={{ color: item.accentColor }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: item.accentColor }}
      />
      {item.displayLabel}
    </span>
  );
}

/**
 * Staff/Moderation role chip — visually distinct shield badge strictly bound to
 * server-verified `user_roles`, NEVER editable via cosmetics.
 */
export function StaffRoleChip({
  role,
  className,
}: {
  role: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border border-[var(--status-info)]/60 bg-[var(--status-info)]/15 px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--status-info)] leading-none",
        className
      )}
      title={`Verified platform role: ${role}`}
    >
      <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      {role}
    </span>
  );
}

export function AchievementBadgeMedallion({
  rarity,
  name,
  svgOverride,
  size = 32,
  locked = false,
  className,
}: {
  rarity: CosmeticRarity;
  name: string;
  svgOverride?: string | null;
  size?: number;
  locked?: boolean;
  className?: string;
}) {
  const meta = RARITY_META[rarity] || RARITY_META.common;
  const src = svgOverride || meta.badgeSvg;

  return (
    <img
      src={src}
      alt={name}
      title={`${name} (${meta.label})`}
      width={size}
      height={size}
      loading="eager"
      decoding="async"
      draggable={false}
      className={cn(
        "shrink-0 select-none transition-opacity",
        locked && "opacity-35 grayscale",
        className
      )}
      style={{ width: size, height: size }}
    />
  );
}

export function CosmeticThumbnailPreview({
  item,
  mode = "dark",
}: {
  item: CosmeticItem;
  mode?: "dark" | "light";
}) {
  const surface = mode === "light" ? "#EFECE5" : "#181A20";
  if (item.slot === "avatar_decoration") {
    return (
      <AvatarWithDecoration decorationId={item.id} size={46} staticOnly>
        <div
          className="flex h-full w-full items-center justify-center text-xs font-bold"
          style={{ backgroundColor: surface, color: mode === "light" ? "#18191D" : "#F2F3F5" }}
        >
          VS
        </div>
      </AvatarWithDecoration>
    );
  }
  if (item.slot === "profile_frame") {
    return (
      <ProfileFrameShell frameId={item.id} staticOnly className="w-full h-14 overflow-hidden">
        <div
          className="flex h-full w-full items-center justify-center rounded-xl text-[11px] font-medium"
          style={{ backgroundColor: surface, color: mode === "light" ? "#383B44" : "#C8CDD8" }}
        >
          Card Frame
        </div>
      </ProfileFrameShell>
    );
  }
  if (item.slot === "nameplate") {
    return (
      <NameplateBanner nameplateId={item.id} mode={mode} className="w-full">
        <div
          className="text-xs font-semibold truncate"
          style={{ color: mode === "light" ? "#18191D" : "#F2F3F5" }}
        >
          Reader Name
        </div>
      </NameplateBanner>
    );
  }
  if (item.slot === "name_style") {
    return (
      <div className="flex h-12 w-full items-center justify-center rounded-lg" style={{ backgroundColor: surface }}>
        <StyledDisplayName name="Reader Name" styleId={item.id} mode={mode} className="text-sm" />
      </div>
    );
  }
  if (item.slot === "tag") {
    return <CosmeticTagChip tagId={item.id} />;
  }
  if (item.slot === "title") {
    return <CosmeticTitleLine titleId={item.id} />;
  }
  if (item.slot === "achievement_badge") {
    return (
      <AchievementBadgeMedallion
        rarity={item.rarity}
        name={item.name}
        svgOverride={item.assetSvg}
        size={40}
      />
    );
  }
  return (
    <div
      className="flex h-12 w-full items-center justify-center rounded-lg border border-dashed text-[10px] font-mono uppercase tracking-wider"
      style={{
        borderColor: item.accentColor,
        color: mode === "light" ? "#18191D" : "#F2F3F5",
        backgroundColor: `color-mix(in srgb, ${item.accentColor} 12%, ${surface})`,
      }}
    >
      {item.effectKind === "none" ? "Static" : "Entrance FX"}
    </div>
  );
}
