"use client";
import { useId } from "react";
import type { CosmeticItem } from "@/lib/cosmetics/catalog";

const metals: Record<string, [string, string, string, string]> = {
  "bronze-sparrow": ["#ffdfa5", "#bc6631", "#461e10", "M50 4a28 28 0 1 1-.1 0Z"],
  "silver-crane": ["#f6ffff", "#9db7df", "#192a48", "M50 1 80 17 74 45 50 63 26 45 20 17Z"],
  "golden-tiger": ["#fff9b8", "#e0a132", "#492106", "M50 2 62 9 84 9Q84 48 50 63Q16 48 16 9L38 9Z"],
  "jade-viper": ["#caffe2", "#42c79f", "#023b32", "M28 6H72L82 16V47L72 57H28L18 47V16Z"],
  "star-phoenix": [
    "#fff1ff",
    "#dd91ff",
    "#420f64",
    "M50 0 63 12 88 9 79 30 88 51 63 50 50 64 37 50 12 51 21 30 12 9 37 12Z",
  ],
  "empyrean-dragon": [
    "#fff7ad",
    "#f0ae3c",
    "#004d3b",
    "M50 0 62 14 88 3 81 33 91 45 64 50 50 64 36 50 9 45 19 33 12 3 38 14Z",
  ],
};
export function inscription(
  item?: CosmeticItem | null,
  labels?: Record<string, string>,
  previewSeason?: number,
) {
  if (!item?.edition) return;
  if (item.rank)
    return (
      labels?.[item.rank] || (previewSeason ? "S" + previewSeason + " · #" + item.rank : undefined)
    );
  if (metals[item.edition])
    return (
      labels?.[item.edition]?.split(" ")[0] || (previewSeason ? "S" + previewSeason : undefined)
    );
  if (item.edition === "first-dawn-2027") return "New Year 2027";
  if (["winter-wish", "holly-gold", "midnight-noel", "christmas-sovereign"].includes(item.edition))
    return "Winter 2026";
}
export function SeasonInsignia({
  edition,
  label,
  avatar,
  still,
}: {
  edition?: string;
  label?: string;
  avatar?: number;
  still?: boolean;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  if (!label || !edition) return null;
  const [light, metal, base, path] = metals[edition] ?? metals["empyrean-dragon"];
  const small = avatar && avatar <= 48;
  const wide = label.length > 4;
  const event = /^(Winter|New Year)/.test(label);
  const primary = label.split(" · ")[0];
  const title = label.includes(" · #")
    ? label
    : primary
        .replace(/^(S\d+) .+ (#\d+)$/, "$1 · $2")
        .replace("Top Supporter", "VIP")
        .replace("Top Popular", "Popular");
  const text = small && event ? (label.startsWith("Winter") ? "W26" : "NY27") : title;
  const gloss = "url(#" + id + ")";
  const width = avatar
    ? Math.max(small ? 24 : 32, Math.round(avatar * 0.47)) * (wide ? 1.46 : 1)
    : undefined;
  return (
    <svg
      role="img"
      aria-label={label}
      className="season-jewel"
      data-wide={wide}
      data-star={edition === "star-phoenix" && !small && !still}
      style={width ? { width } : undefined}
      viewBox={wide ? "-38 0 176 64" : small ? "14 0 72 64" : "0 0 100 64"}
    >
      <title>{label}</title>
      <defs>
        <linearGradient id={id} x2="0.24" y2="1">
          <stop stopColor={light} />
          <stop offset=".37" stopColor={metal} />
          <stop offset=".52" stopColor={light} />
          <stop offset=".86" stopColor={metal} />
          <stop offset="1" stopColor={base} />
        </linearGradient>
      </defs>
      <g fill={gloss} stroke={base} strokeWidth="1.5">
        {[1, -1].map((x) => (
          <g key={x} transform={x === 1 ? "" : "translate(100) scale(-1 1)"}>
            <path d="M38 25Q13 20 1 4Q5 23 18 27L4 24Q8 35 21 37L10 43Q21 47 32 40L26 55 44 45Z" />
            <path d="M6 15 31 31M13 31 28 36" fill="none" />
          </g>
        ))}
        <path d={path} />
        <path d={path} fill={base} stroke={light} transform="translate(7 4.5) scale(.86)" />
        {wide && (
          <path
            fill={base}
            stroke={gloss}
            strokeWidth="4"
            d="M-36 32 -23 12H123L136 32 123 52H-23Z"
          />
        )}
      </g>
      <text
        fill={light}
        stroke="#0d0910"
        strokeWidth="2.5"
        paintOrder="stroke"
        fontFamily="Georgia,serif"
        fontWeight="900"
        fontSize={wide ? 24 : small ? 36 : 28}
        x="50"
        y={small ? 43 : 41}
        textAnchor="middle"
        textLength={wide ? 138 : small ? 47 : 39}
        lengthAdjust="spacingAndGlyphs"
      >
        {text}
      </text>
      {!wide && (
        <path
          className="star-glint"
          d="M50 0 52 6 59 8 52 10 50 16 48 10 41 8 48 6Z"
          fill={light}
        />
      )}
    </svg>
  );
}
