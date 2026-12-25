"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";

export interface ErrorPageProps {
  error?: Error & { digest?: string };
  reset?: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <div className="min-h-[75vh] w-full bg-[var(--background)] text-foreground flex items-center justify-center px-4 py-12">
      <div
        role="alert"
        className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-8 shadow-xl space-y-5"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Reader Recovery</span>
        </div>

        <div className="space-y-2">
          <h1 className="type-section text-foreground">
            This page hit a temporary snag
          </h1>
          <p className="type-body text-[var(--text-secondary)]">
            {error?.message && error.message.length < 180
              ? error.message
              : "We could not finish loading this view. Try reloading the page or return straight to Reader Home."}
          </p>
          {error?.digest ? (
            <p className="pt-1 font-mono text-xs text-[var(--muted-foreground)]">
              Reference: {error.digest}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              if (reset) reset();
              else window.location.reload();
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 type-control font-semibold text-primary-foreground hover:opacity-95 transition-opacity cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </button>

          <Link
            href="/home"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-5 py-2.5 type-control font-semibold text-foreground hover:bg-[var(--surface-3)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Open Reader Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
