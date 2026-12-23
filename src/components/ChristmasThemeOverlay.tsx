"use client";
import "./cosmetics/holiday.css";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { isReaderLayoutPath } from "@/lib/layout";

export function ChristmasThemeOverlay({ snowfall = true }: { snowfall?: boolean } = {}) {
  const { settings } = useReaderSettings(),
    pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const enabled =
    settings.themeMode !== "system" &&
    settings.colorTheme?.startsWith("christmas-") &&
    !isReaderLayoutPath(pathname);
  useEffect(() => {
    if (!enabled || !ref.current) return;
    const el = ref.current;
    const sync = () =>
      el.toggleAttribute(
        "data-paused",
        document.hidden ||
          !!(navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData,
      );
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [enabled]);
  if (!enabled) return null;
  return (
    <div
      ref={ref}
      aria-hidden
      className="solstice"
      data-drift={snowfall && settings.snowfallEnabled !== false}
    >
      <i />
      <i />
      <i />
    </div>
  );
}
