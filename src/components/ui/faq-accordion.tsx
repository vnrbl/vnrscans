"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronsDownUp, ChevronsUpDown, HelpCircle, MessageSquarePlus, Plus, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FAQ_CATEGORIES,
  MOMMYSCANS_FAQ_ITEMS,
  type FaqCategoryId,
  type FaqItem,
} from "@/lib/faq-content";

export interface FaqAccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  items?: FaqItem[];
  title?: string;
  defaultOpenIndex?: number | null;
}

const CATEGORY_BADGE_LABEL: Record<FaqCategoryId, string> = {
  reading: "Reading",
  tracking: "Library & UI",
  progression: "Progression",
  creators: "Policy",
};

/**
 * Editorial Split-Layout FAQ System
 *
 * Built following Modern Web Guidance (`accordion`):
 *  - Semantic `<details>` + `<summary>` disclosure items (no headings inside `<summary>`,
 *    preserving screen-reader heading navigation and native browser Find-in-Page).
 *  - Non-exclusive disclosure with an accessible `Expand all` / `Collapse all` control
 *    whose `aria-expanded` state stays synchronized with individual item toggles.
 *  - 100% theme-token driven (`--surface-1`, `--surface-2`, `--border`, `--accent-text`)
 *    so dark and light themes alike render with crisp editorial contrast.
 */
export function FaqAccordion({
  items = MOMMYSCANS_FAQ_ITEMS,
  defaultOpenIndex = 0,
  className,
  ...props
}: FaqAccordionProps) {
  const [activeCategory, setActiveCategory] = useState<"all" | FaqCategoryId>("all");

  const filteredItems = useMemo(
    () =>
      activeCategory === "all"
        ? items
        : items.filter((item) => item.category === activeCategory),
    [items, activeCategory]
  );

  const [openSet, setOpenSet] = useState<Set<string>>(() => {
    if (defaultOpenIndex != null && items[defaultOpenIndex]) {
      return new Set([items[defaultOpenIndex].question]);
    }
    return new Set();
  });

  const listRef = useRef<HTMLDivElement | null>(null);

  const allFilteredOpen =
    filteredItems.length > 0 &&
    filteredItems.every((item) => openSet.has(item.question));

  const handleToggleAll = () => {
    setOpenSet((prev) => {
      const next = new Set(prev);
      if (allFilteredOpen) {
        for (const item of filteredItems) next.delete(item.question);
      } else {
        for (const item of filteredItems) next.add(item.question);
      }
      return next;
    });
  };

  const handleItemToggle = (question: string, isOpen: boolean) => {
    setOpenSet((prev) => {
      const has = prev.has(question);
      if (has === isOpen) return prev;
      const next = new Set(prev);
      if (isOpen) next.add(question);
      else next.delete(question);
      return next;
    });
  };

  return (
    <div
      className={cn(
        "grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start",
        className
      )}
      {...props}
    >
      {/* Left Sticky Editorial Index & Category Filter Column */}
      <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1 type-meta font-medium text-[var(--text-secondary)]">
            <HelpCircle className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Reader Knowledge Base</span>
          </div>
          <h2 id="faq-heading" className="type-section text-foreground" style={{ textWrap: "balance" }}>
            Frequently Asked Questions
          </h2>
          <p className="type-body text-[var(--muted-foreground)]">
            Clear answers on reading modes, cloud sync, Cultivation Realms, collectible profile regalia, and creator policies.
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="group"
          aria-label="Filter FAQ by topic"
          className="flex flex-wrap lg:flex-col gap-1.5"
        >
          {FAQ_CATEGORIES.map((cat) => {
            const count =
              cat.id === "all"
                ? items.length
                : items.filter((i) => i.category === cat.id).length;
            const selected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 type-control font-medium transition-colors cursor-pointer text-left",
                  selected
                    ? "border-[var(--accent-border,var(--border))] bg-[var(--surface-2)] text-foreground font-semibold"
                    : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-1)] hover:text-foreground"
                )}
              >
                <span>{cat.label}</span>
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 type-meta font-mono tabular-nums",
                    selected
                      ? "bg-[var(--surface-1)] text-[var(--accent-text)] font-semibold"
                      : "bg-[var(--surface-1)] text-[var(--muted-foreground)]"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Direct Support & Request Card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-3">
          <p className="type-control font-semibold text-foreground">
            Looking for a specific title or policy?
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/request-series"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 type-meta font-semibold text-foreground hover:border-[var(--accent-text)] transition-colors"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Request Series</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 type-meta font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              <span>Contact Support</span>
            </Link>
            <Link
              href="/dmca"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 type-meta font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              <ShieldAlert className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              <span>DMCA</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Right Semantic <details> Disclosure Ledger */}
      <div className="lg:col-span-8 space-y-3" ref={listRef}>
        <div className="flex items-center justify-between gap-3 pb-1">
          <p className="type-meta font-mono tabular-nums text-[var(--muted-foreground)]">
            Showing {filteredItems.length} of {items.length} questions
          </p>
          <button
            type="button"
            aria-expanded={allFilteredOpen}
            onClick={handleToggleAll}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1 type-meta font-semibold text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            {allFilteredOpen ? (
              <>
                <ChevronsDownUp className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Collapse all</span>
              </>
            ) : (
              <>
                <ChevronsUpDown className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Expand all</span>
              </>
            )}
          </button>
        </div>

        <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] overflow-hidden">
          {filteredItems.map((item, idx) => {
            const isOpen = openSet.has(item.question);
            const displayNum = String(idx + 1).padStart(2, "0");
            return (
              <details
                key={item.question}
                open={isOpen}
                onToggle={(e) =>
                  handleItemToggle(
                    item.question,
                    (e.currentTarget as HTMLDetailsElement).open
                  )
                }
                className="group transition-colors open:bg-[var(--surface-2)]/55"
              >
                <summary className="list-none [&::-webkit-details-marker]:hidden flex items-start justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 cursor-pointer select-none hover:bg-[var(--surface-2)]/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]">
                  <span className="flex items-baseline gap-3.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="font-mono type-meta font-semibold tabular-nums text-[var(--accent-text)] shrink-0"
                    >
                      {displayNum}
                    </span>
                    <span className="space-y-1 min-w-0">
                      <span className="block type-subheading text-foreground leading-snug">
                        {item.question}
                      </span>
                      {item.category && (
                        <span className="inline-block rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 type-meta text-[var(--muted-foreground)]">
                          {CATEGORY_BADGE_LABEL[item.category]}
                        </span>
                      )}
                    </span>
                  </span>

                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-45 group-open:text-[var(--accent-text)] group-open:border-[var(--accent-text)]/40"
                  >
                    <Plus className="h-4 w-4" />
                  </span>
                </summary>

                <div className="px-5 sm:px-6 pb-5 sm:pb-6 pl-[3.25rem] sm:pl-[3.65rem] space-y-3">
                  <p className="type-body text-[var(--text-secondary)] max-w-[66ch]">
                    {item.answer}
                  </p>
                  {item.cta && (
                    <div>
                      <Link
                        href={item.cta.href}
                        className="inline-flex items-center gap-1.5 type-control font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        <span>{item.cta.label}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default FaqAccordion;
