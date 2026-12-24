"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileWarning,
  Fingerprint,
  Loader2,
  RefreshCw,
  ShieldAlert,
  UploadCloud,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { CatalogIntegrityAudit } from "@/lib/chapter-integrity";

interface ContentIntegrityResponse extends CatalogIntegrityAudit {
  configured: boolean;
  schemaMigrated: boolean;
}

export function ContentIntegrityPanel({ defaultExpanded = true }: { defaultExpanded?: boolean }) {
  const [open, setOpen] = useState(defaultExpanded);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ContentIntegrityResponse | null>(null);
  const [filter, setFilter] = useState<"needs-action" | "all" | "ready">("needs-action");

  const loadReport = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setLoading(true);
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setError("Sign in with an administrator or uploader account to run the manifest audit.");
        return;
      }
      const res = await fetch("/api/admin/content-integrity", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body?.error || `Audit failed (${res.status})`);
      }
      const json = (await res.json()) as ContentIntegrityResponse;
      setData(json);
    } catch (err: any) {
      setError(err?.message || "Could not load content integrity report");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const filteredSeries = useMemo(() => {
    const list = data?.seriesReadiness || [];
    if (filter === "ready") return list.filter((s) => s.publicationReady);
    if (filter === "needs-action") return list.filter((s) => !s.publicationReady);
    return list;
  }, [data?.seriesReadiness, filter]);

  if (!isSupabaseConfigured()) return null;

  const totals = data?.totals;
  const hasAttention =
    Boolean(totals) &&
    (totals!.sampleChapters > 0 ||
      totals!.incompleteChapters > 0 ||
      totals!.crossSeriesCollisions > 0);

  return (
    <section
      aria-label="Content Integrity and Publication Readiness"
      className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 overflow-hidden"
    >
      <div className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {hasAttention ? (
              <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <h2 className="text-base font-bold text-white">
              Content Integrity &amp; Asset Readiness Report
            </h2>
            {totals && (
              <Badge
                variant="outline"
                className={`font-mono text-[10px] ${
                  hasAttention
                    ? "border-amber-400/40 bg-amber-500/10 text-amber-200"
                    : "border-emerald-400/40 bg-emerald-500/10 text-emerald-200"
                }`}
              >
                {totals.readyChapters} Ready · {totals.sampleChapters} Sample ·{" "}
                {totals.incompleteChapters} Incomplete
              </Badge>
            )}
          </div>
          <p className="text-xs text-neutral-400">
            Verifies canonical chapter manifests, SHA-256 content hashes, cross-series shared assets,
            missing chapter ranges, and progression/download eligibility.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void loadReport()}
            className="h-8 text-xs border-white/15 gap-1.5 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Re-scan
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setOpen((v) => !v)}
            className="h-8 text-xs border-white/15 cursor-pointer"
          >
            {open ? "Collapse" : "Expand"}
            {open ? (
              <ChevronUp className="ml-1 h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="ml-1 h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {open && (
        <div className="border-t border-white/[0.08] p-4 sm:p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-3.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loading && !data && (
            <div className="flex items-center gap-2 py-6 text-xs text-neutral-400">
              <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
              Scanning chapter manifests and computing SHA-256 asset fingerprints…
            </div>
          )}

          {data && totals && (
            <>
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Verified Ready Chapters
                  </div>
                  <div className="mt-1 text-xl font-black font-mono text-emerald-400 tabular-nums">
                    {totals.readyChapters}
                    <span className="text-xs font-normal text-neutral-500">
                      {" "}
                      / {totals.chapters}
                    </span>
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5">
                    Eligible for Qi &amp; rankings
                  </div>
                </div>

                <div className="rounded-xl border border-amber-400/25 bg-amber-950/15 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300/90">
                    Sample Placeholder Chs
                  </div>
                  <div className="mt-1 text-xl font-black font-mono text-amber-300 tabular-nums">
                    {totals.sampleChapters}
                  </div>
                  <div className="text-[10px] text-amber-200/70 mt-0.5">
                    Excluded from Qi &amp; VIP ZIPs
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Incomplete / Missing
                  </div>
                  <div className="mt-1 text-xl font-black font-mono text-white tabular-nums">
                    {totals.incompleteChapters}
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5">
                    Empty or broken page sequence
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Unique Asset Hashes
                  </div>
                  <div className="mt-1 text-xl font-black font-mono text-white tabular-nums">
                    {totals.distinctPageFingerprints}
                    <span className="text-xs font-normal text-neutral-500">
                      {" "}
                      ({totals.pages.toLocaleString()} rows)
                    </span>
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5">
                    {totals.crossSeriesCollisions} cross-series shared assets
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3 col-span-2 sm:col-span-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Published Novels
                  </div>
                  <div className="mt-1 text-xl font-black font-mono text-white tabular-nums">
                    {totals.novels}
                    <span className="text-xs font-normal text-neutral-500">
                      {" "}
                      / {totals.series} series
                    </span>
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5">
                    {totals.novels === 0 ? "Novels hub in Coming Soon mode" : "Active novel catalog"}
                  </div>
                </div>
              </div>

              {/* Cross-Series Shared / Duplicate Asset Hashes */}
              {data.collisions.length > 0 && (
                <div className="rounded-xl border border-amber-400/30 bg-amber-950/15 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Fingerprint className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                        Cross-Series Shared / Duplicate Page Assets ({data.collisions.length})
                      </h3>
                      <p className="text-xs text-amber-100/80 leading-relaxed">
                        These non-credit image files share identical SHA-256 content fingerprints
                        across multiple series. Affected chapters remain readable as{" "}
                        <strong>Sample Preview</strong> entries and are automatically excluded from
                        verified completion, Qi, achievements, rankings, and paid offline downloads
                        until real chapter scans are uploaded.
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/40">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 text-[10px] font-mono uppercase text-neutral-400">
                        <tr>
                          <th className="px-3 py-2">Asset Path</th>
                          <th className="px-3 py-2">Content SHA-256</th>
                          <th className="px-3 py-2">Reused Across</th>
                          <th className="px-3 py-2">Sample Affected Chapters</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {data.collisions.slice(0, 12).map((col) => (
                          <tr key={col.fingerprint}>
                            <td className="px-3 py-2 font-mono text-[11px] text-amber-200 whitespace-nowrap">
                              {col.sampleUrl}
                            </td>
                            <td
                              className="px-3 py-2 font-mono text-[11px] text-neutral-300 whitespace-nowrap"
                              title={col.fingerprint}
                            >
                              {col.isContentSha256
                                ? `${col.fingerprint.slice(0, 12)}…${col.fingerprint.slice(-6)}`
                                : "URL-matched"}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-neutral-200 whitespace-nowrap">
                              {col.occurrences} pages · {col.distinctSeriesCount} series ·{" "}
                              {col.distinctChapterCount} chs
                            </td>
                            <td className="px-3 py-2 text-[11px] text-neutral-300">
                              {col.exampleChapters
                                .slice(0, 3)
                                .map(
                                  (ex) =>
                                    `${ex.seriesTitle} Ch.${ex.chapterNumber} (p.${ex.pageNumber})`
                                )
                                .join(", ")}
                              {col.distinctChapterCount > 3
                                ? ` +${col.distinctChapterCount - 3} more`
                                : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Per-Series Publication Readiness Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                    Series Publication Readiness ({filteredSeries.length})
                  </div>
                  <div className="inline-flex rounded-lg border border-white/10 bg-black/40 p-0.5 text-[11px]">
                    {(
                      [
                        { id: "needs-action", label: "Needs Real Scans" },
                        { id: "ready", label: "Verified Ready" },
                        { id: "all", label: "All Series" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilter(tab.id)}
                        className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                          filter === tab.id
                            ? "bg-purple-600 text-white"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/30 max-h-[380px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-white/10 bg-[#121218] text-[10px] font-mono uppercase text-neutral-400">
                      <tr>
                        <th className="px-3 py-2.5">Series</th>
                        <th className="px-3 py-2.5">Hosted Range</th>
                        <th className="px-3 py-2.5">Manifest Status</th>
                        <th className="px-3 py-2.5">Required Owner Action</th>
                        <th className="px-3 py-2.5 text-right">Upload</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredSeries.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-neutral-400">
                            No series in this filter view.
                          </td>
                        </tr>
                      ) : (
                        filteredSeries.map((s) => (
                          <tr key={s.seriesId} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2.5 font-semibold text-white whitespace-nowrap">
                              <Link
                                href={`/title/${s.slug}`}
                                className="hover:text-purple-300 transition-colors"
                              >
                                {s.title}
                              </Link>
                              <span className="ml-1.5 text-[10px] font-mono uppercase text-neutral-400">
                                ({s.type})
                              </span>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-neutral-300 whitespace-nowrap">
                              {s.hostedChapters > 0
                                ? `Ch. ${s.earliestChapter}–${s.latestChapter} (${s.hostedChapters})`
                                : "0 chs"}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {s.publicationReady ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Ready ({s.readyChapters})
                                </span>
                              ) : s.sampleChapters > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-200">
                                  <AlertTriangle className="h-3 w-3" />
                                  {s.sampleChapters} Sample Preview
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-rose-200">
                                  <FileWarning className="h-3 w-3" />
                                  {s.incompleteChapters} Incomplete
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-neutral-300 max-w-md">
                              {s.actionRequired}
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                              <Link
                                href={`/admin/upload?series=${encodeURIComponent(s.slug)}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/35 bg-purple-500/15 hover:bg-purple-500/25 px-2.5 py-1 text-[11px] font-semibold text-purple-200 transition-colors"
                              >
                                <UploadCloud className="h-3 w-3" />
                                Upload Scans
                              </Link>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
