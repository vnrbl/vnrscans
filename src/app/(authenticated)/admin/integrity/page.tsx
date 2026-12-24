"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";

const ContentIntegrityPanel = dynamic(
  () =>
    import("@/components/admin/ContentIntegrityPanel").then(
      (m) => m.ContentIntegrityPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="adm-card p-8 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading SHA-256 Asset Hash Inspector…</span>
      </div>
    ),
  }
);
import { adminHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type OperationsSnapshot = {
  discrepancySummary: {
    seriesWithCounterDrift: number;
    driftedSeries: Array<{
      seriesId: string;
      slug: string;
      title: string;
      storedChapterCount: number;
      actualPublishedCount: number;
      verifiedPublishedCount: number;
      samplePublishedCount: number;
    }>;
    totals: {
      totalSeries: number;
      publishedChaptersTotal: number;
      verifiedReadyChapters: number;
      samplePreviewChapters: number;
      incompletePublishedChapters: number;
      totalPageRows: number;
      uniqueAssetHashes: number;
    };
  };
};

export default function AdminContentIntegrityPage() {
  const [hostname, setHostname] = useState<string | null>(null);
  const [seriesList, setSeriesList] = useState<any[]>([]);
  const [ops, setOps] = useState<OperationsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setHostname(window.location.hostname);
  }, []);

  const loadIntegrity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const serRes = await adminApiFetch<{
        items: any[];
        totals: any;
      }>("/api/admin/series?pageSize=100");
      setSeriesList(serRes.items || []);

      // Operations endpoint is admin-only; uploaders/moderators still get full series discrepancy rows
      const drifted = (serRes.items || [])
        .filter((s: any) => s.hasCountDiscrepancy)
        .map((s: any) => ({
          seriesId: s.id,
          slug: s.slug,
          title: s.title,
          storedChapterCount: s.storedChapterCount,
          actualPublishedCount: s.chapterCount,
          verifiedPublishedCount: s.verifiedChapterCount,
          samplePublishedCount: s.sampleChapterCount,
        }));
      setOps({
        discrepancySummary: {
          seriesWithCounterDrift: drifted.length,
          driftedSeries: drifted,
          totals: serRes.totals,
        },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load integrity status."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIntegrity();
  }, [loadIntegrity]);

  const handleRepairCounters = async () => {
    setReconciling(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ repairedCount: number }>(
        "/api/admin/operations",
        {
          method: "POST",
          body: JSON.stringify({
            action: "reconcile_counters",
            dryRun: false,
          }),
        }
      );
      setNotice(
        `Synchronized stored chapter counters across ${res.repairedCount} series.`
      );
      await loadIntegrity();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Counter repair requires Administrator permissions."
      );
    } finally {
      setReconciling(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Content Studio · Manifest Verification & Counter Audit"
        title="Content Integrity & QA"
        description="Dedicated SHA-256 asset-duplication audit, verified versus sample preview manifest classification, and stored database counter reconciliation."
        badges={
          ops ? (
            <>
              <StatusBadge tone="success" mono>
                {ops.discrepancySummary.totals.verifiedReadyChapters} verified
              </StatusBadge>
              <StatusBadge tone="warning" mono>
                {ops.discrepancySummary.totals.samplePreviewChapters} sample
                previews
              </StatusBadge>
            </>
          ) : null
        }
        actions={
          <button
            type="button"
            onClick={() => void loadIntegrity()}
            className="adm-btn adm-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Re-run Audit
          </button>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadIntegrity()} />
      ) : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      {/* Database Counter Reconciliation Card */}
      <section className="adm-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="adm-section-title">
              Series Counter Synchronization (`series.chapter_count` vs{" "}
              `chapters`)
            </h2>
            <p className="adm-meta">
              Compares denormalized `series.chapter_count` against actual
              `status = &apos;published&apos;` rows in `public.chapters`.
            </p>
          </div>
          {ops && ops.discrepancySummary.seriesWithCounterDrift > 0 ? (
            <button
              type="button"
              disabled={reconciling}
              onClick={() => void handleRepairCounters()}
              className="adm-btn adm-btn-primary"
            >
              {reconciling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wrench className="h-4 w-4" />
              )}
              Repair {ops.discrepancySummary.seriesWithCounterDrift} Drifted
              Counters
            </button>
          ) : (
            <StatusBadge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              0 Counter Discrepancies
            </StatusBadge>
          )}
        </div>

        {loading ? (
          <div className="py-6 flex items-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Auditing series counters…</span>
          </div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Series</th>
                  <th>Stored Count</th>
                  <th>Actual Published</th>
                  <th>Verified</th>
                  <th>Sample Preview</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {seriesList.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link
                        href={adminHref(`/admin/series/${s.id}`, hostname)}
                        className="font-medium hover:text-[var(--adm-accent)]"
                      >
                        {s.title}
                      </Link>
                    </td>
                    <td className="adm-tabular">{s.storedChapterCount}</td>
                    <td className="adm-tabular font-semibold">
                      {s.chapterCount}
                    </td>
                    <td className="adm-tabular text-[var(--adm-success)]">
                      {s.verifiedChapterCount}
                    </td>
                    <td className="adm-tabular text-[var(--adm-warning)]">
                      {s.sampleChapterCount}
                    </td>
                    <td>
                      {s.hasCountDiscrepancy ? (
                        <StatusBadge tone="danger">Drift Detected</StatusBadge>
                      ) : s.sampleChapterCount > 0 ? (
                        <StatusBadge tone="warning">
                          Sample Manifests
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="success">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verified
                        </StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Deep SHA-256 Asset Hash & Duplicate Manifest Inspector */}
      <section className="space-y-3">
        <h2 className="adm-section-title">
          Asset SHA-256 Hash &amp; Shared Page Manifest Inspector
        </h2>
        <ContentIntegrityPanel />
      </section>
    </div>
  );
}
