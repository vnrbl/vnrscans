"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Gift, Sparkles, ArrowRight } from "lucide-react";

const NEW_YEAR_TARGET_MS = Date.parse("2027-01-01T00:00:00");

function splitCountdown(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

export function LandingNewYearStrip() {
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setMounted(true);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remaining = NEW_YEAR_TARGET_MS - now;
  const cd = splitCountdown(remaining);
  const arrived = mounted && remaining <= 0;

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3.5">
        <img
          src="/cosmetics/svg/p-first-dawn-2027-achievement_badge.svg"
          alt="First Dawn 2027 crest"
          width={48}
          height={48}
          className="h-12 w-12 shrink-0 object-contain"
        />
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent-text)]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Winter Solstice Live · New Year 2027 Drop Preview</span>
          </div>
          <h2
            className="text-base sm:text-lg font-bold text-foreground"
            style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
          >
            {arrived
              ? "Happy New Year 2027 — First Dawn Collection Preview"
              : "Countdown to New Year 2027 & First Dawn Cosmetics"}
          </h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Unwrap Winter Solstice advent gifts today and preview the 8-piece{" "}
            <strong className="text-foreground font-semibold">First Dawn 2027</strong>{" "}
            astronomical clockwork collection.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {mounted && !arrived && (
          <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
            {[
              { v: cd.days, l: "d" },
              { v: cd.hours, l: "h" },
              { v: cd.minutes, l: "m" },
              { v: cd.seconds, l: "s" },
            ].map((u) => (
              <span
                key={u.l}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 font-bold text-foreground"
              >
                {String(u.v).padStart(2, "0")}
                <span className="ml-0.5 text-[10px] font-normal text-[var(--muted-foreground)]">
                  {u.l}
                </span>
              </span>
            ))}
          </div>
        )}

        <Link
          href="/christmas"
          data-christmas-cta="true"
          className="christmas-special-btn inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-95 transition-opacity"
        >
          <Gift className="h-3.5 w-3.5" />
          <span>Events &amp; 2027 Preview</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
