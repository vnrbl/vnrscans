"use client";

import { useReaderSettings } from "@/contexts/ReaderSettingsContext";

/**
 * Stylized AI-generated Christmas winter alpine mountain illustration
 * (aurora ribbons, snow-draped peaks, fairy-lit pines, and warm gold-lit
 * valley chalets) seamlessly masked into the footer on the Christmas Noir theme.
 */
export function ChristmasSnowMountains({
  variant = "markopolo",
}: {
  variant?: "markopolo" | "selemen";
}) {
  const { settings } = useReaderSettings();
  if (settings.colorTheme !== "christmas-noir") return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none w-full overflow-hidden ${
        variant === "markopolo"
          ? "absolute inset-x-0 bottom-0 h-[290px] sm:h-[360px] md:h-[420px] z-[1]"
          : "absolute inset-x-0 bottom-0 h-[165px] sm:h-[210px] md:h-[240px] z-[1]"
      }`}
      style={{
        WebkitMaskImage:
          "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.4) 18%, #000 48%, #000 100%)",
        maskImage:
          "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.4) 18%, #000 48%, #000 100%)",
      }}
    >
      <picture>
        <source
          type="image/avif"
          srcSet="/brand/opt/christmas-snow-mountains-960.avif 960w, /brand/opt/christmas-snow-mountains-1920.avif 1920w"
          sizes="100vw"
        />
        <source
          type="image/webp"
          srcSet="/brand/opt/christmas-snow-mountains-960.webp 960w, /brand/opt/christmas-snow-mountains-1920.webp 1920w"
          sizes="100vw"
        />
        <img
          src="/brand/opt/christmas-snow-mountains-960.webp"
          width={1920}
          height={800}
          alt=""
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          className="h-full w-full object-cover object-[center_64%] opacity-90 contrast-105 brightness-95"
        />
      </picture>
      {/* Subtle twilight canopy + seamless bottom obsidian base blend */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(4,8,7,0.34) 0%, rgba(6,16,20,0.08) 46%, rgba(4,8,7,0.78) 92%, #020504 100%)",
        }}
      />
    </div>
  );
}
