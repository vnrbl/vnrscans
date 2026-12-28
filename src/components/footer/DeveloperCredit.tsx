import React from "react";

export const DEVELOPER_CREDIT_HREF = "https://vnrblzero.monster/";
export const DEVELOPER_CREDIT_NAME = "Vnrbl0";
export const DEVELOPER_CREDIT_PREFIX = "Built by";

export interface DeveloperCreditProps {
  className?: string;
  /** Render a subtle hairline divider before the credit on sm+ screens when inline beside copyright. */
  withDivider?: boolean;
}

/**
 * Subtle, theme-aware developer signature integrated into the public footer utility bar.
 * Uses only existing semantic design tokens and system/site typography — no third-party
 * scripts, badges, gradients, or decorative motion when reduced motion is preferred.
 */
export function DeveloperCredit({
  className = "",
  withDivider = false,
}: DeveloperCreditProps) {
  return (
    <span
      data-testid="developer-credit"
      className={`inline-flex items-center gap-3 text-xs leading-relaxed text-[var(--muted-foreground)] ${className}`.trim()}
    >
      {withDivider && (
        <span
          aria-hidden="true"
          className="hidden sm:inline-block h-3 w-px shrink-0 bg-[var(--border-strong)] opacity-60"
        />
      )}
      <span className="whitespace-nowrap">
        <span className="font-normal tracking-tight text-[var(--muted-foreground)]">
          {DEVELOPER_CREDIT_PREFIX}
        </span>{" "}
        <a
          href={DEVELOPER_CREDIT_HREF}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative inline-flex items-center gap-0.5 rounded-sm py-1 sm:py-0.5 font-medium tracking-[-0.015em] text-[var(--foreground)] transition-colors duration-200 hover:text-[var(--accent-text)] focus-visible:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] motion-reduce:transition-none"
        >
          <span className="relative">
            {DEVELOPER_CREDIT_NAME}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -bottom-[1px] h-px origin-left scale-x-0 bg-current opacity-75 transition-transform duration-200 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
            />
          </span>
          <svg
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 opacity-60 transition-[opacity,transform] duration-200 ease-out group-hover:opacity-100 group-hover:translate-x-[1px] group-hover:-translate-y-[1px] group-focus-visible:opacity-100 motion-reduce:transition-none motion-reduce:transform-none"
          >
            <path d="M3.25 8.75L8.75 3.25" />
            <path d="M4.25 3.25H8.75V7.75" />
          </svg>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </span>
    </span>
  );
}
