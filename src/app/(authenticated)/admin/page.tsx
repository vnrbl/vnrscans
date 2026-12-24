"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  Users,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  EmptyWorkspaceState,
  ErrorBanner,
  KpiMetricCard,
  StatusBadge,
  type BadgeTone,
} from "@/components/admin/enterprise/AdminPrimitives";

type OverviewPayload = {
  calculatedAt: string;
  environment: {
    database: string;
    storageConfigured: boolean;
    publicDomain: string;
    adminDomain: string;
  };
  kpis: Array<{
    id: string;
    label: string;
    value: number;
    definition: string;
    source: string;
    tone: BadgeTone;
  }>;
  integritySummary: {
    totalSeries: number;
    publishedChaptersTotal: number;
    verifiedReadyChapters: number;
    samplePreviewChapters: number;
    incompletePublishedChapters: number;
    draftPipelineChapters: number;
    scheduledChapters: number;
    totalPageRows: number;
    uniqueAssetHashes: number;
    seriesWithCounterDrift: number;
    duplicatePageChapters: number;
    suspiciousSharedAssetCount: number;
  };
  pipelineQueue: Array<{
    id: string;
    seriesId: string;
    seriesTitle: string;
    seriesSlug: string;
    seriesType: string;
    chapterNumber: number;
    slug: string;
    title: string;
    status: string;
    workflowStage: string;
    scheduledAt: string | null;
    updatedAt: string;
  }>;
  recentPublished: Array<{
    id: string;
    seriesId: string;
    seriesTitle: string;
    seriesSlug: string;
    chapterNumber: number;
    slug: string;
    title: string;
    viewCount: number;
    updatedAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    actorName: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    createdAt: string;
  }>;
};

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hostname, setHostname] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setHostname(window.location.hostname);
  }, []);

  const loadOverview = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<OverviewPayload>(
        `/api/admin/overview${force ? "?refresh=1" : ""}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Overview · Authoritative Postgres & R2 Telemetry"
        title="Operational Dashboard"
        description="Live publishing health, verified versus sample manifest status, active workflow queue, moderation backlog, and immutable staff audit events."
        badges={
          data ? (
            <StatusBadge tone="info" mono>
              Updated {new Date(data.calculatedAt).toLocaleTimeString()}
            </StatusBadge>
          ) : null
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadOverview(true)}
              disabled={refreshing}
              className="adm-btn adm-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh metrics
            </button>
            <Link
              href={adminHref("/admin/upload", hostname)}
              className="adm-btn adm-btn-primary"
            >
              <UploadCloud className="h-4 w-4" />
              Upload Chapter
            </Link>
          </>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadOverview(true)} />
      ) : null}

      {/* Authoritative KPI Grid — never shows fabricated values while loading */}
      <section aria-label="Key Operational Metrics">
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {loading && !data
            ? Array.from({ length: 6 }).map((_, idx) => (
                <KpiMetricCard
                  key={idx}
                  label="Loading metric…"
                  value="—"
                  definition="Querying Supabase Postgres"
                  loading
                />
              ))
            : (data?.kpis || []).map((kpi) => (
                <KpiMetricCard
                  key={kpi.id}
                  label={kpi.label}
                  value={kpi.value.toLocaleString()}
                  definition={kpi.definition}
                  source={kpi.source}
                  tone={kpi.tone}
                />
              ))}
        </div>
      </section>

      {/* Content Integrity & Readiness Alert Banner */}
      {data &&
      (data.integritySummary.samplePreviewChapters > 0 ||
        data.integritySummary.seriesWithCounterDrift > 0) ? (
        <section
          aria-label="Content Integrity Status"
          className="adm-card p-4 sm:p-5 border-[var(--adm-warning-border)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--adm-warning-bg)] text-[var(--adm-warning)] border border-[var(--adm-warning-border)]">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="adm-subsection-title">
                  Content Integrity &amp; Sample Separation Active
                </h2>
                <StatusBadge tone="warning">
                  {data.integritySummary.verifiedReadyChapters} verified ·{" "}
                  {data.integritySummary.samplePreviewChapters} sample previews
                </StatusBadge>
              </div>
              <p className="text-[14px] text-[var(--adm-text-secondary)]">
                {data.integritySummary.samplePreviewChapters} hosted chapters use
                placeholder preview pages ({data.integritySummary.uniqueAssetHashes}{" "}
                unique asset hashes across {data.integritySummary.totalPageRows.toLocaleString()}{" "}
                page rows) and are automatically excluded from verified Qi,
                achievements, and competitive leaderboards until replaced with
                real scans.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={adminHref("/admin/integrity", hostname)}
              className="adm-btn adm-btn-secondary"
            >
              <ShieldCheck className="h-4 w-4" />
              Inspect Integrity Report
            </Link>
            <Link
              href={adminHref("/admin/series", hostname)}
              className="adm-btn adm-btn-primary"
            >
              <FolderKanban className="h-4 w-4" />
              Open Series Library
            </Link>
          </div>
        </section>
      ) : null}

      {/* Two-column operational workspace: Release Pipeline Queue + Recent Published */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Release Pipeline Queue (Authoritative DB drafts & scheduled chapters) */}
        <section className="adm-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="adm-section-title">Release Pipeline Queue</h2>
              <p className="adm-meta">
                Non-published chapters (`status IN (&apos;draft&apos;, &apos;scheduled&apos;)`) in{" "}
                <span className="adm-mono">public.chapters</span>
              </p>
            </div>
            <Link
              href={adminHref("/admin/pipeline", hostname)}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              Open Pipeline
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!data || data.pipelineQueue.length === 0 ? (
            <EmptyWorkspaceState
              icon={<CalendarClock className="h-5 w-5" />}
              title="No chapters currently in draft or scheduled queue"
              description="All 400 database chapters are currently in published status. Stage new drafts or scheduled releases in Upload Studio."
              action={
                <Link
                  href={adminHref("/admin/upload", hostname)}
                  className="adm-btn adm-btn-primary adm-btn-sm"
                >
                  Stage Draft Chapter
                </Link>
              }
            />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Series &amp; Chapter</th>
                    <th>Stage</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pipelineQueue.slice(0, 8).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link
                          href={adminHref(
                            `/admin/series/${item.seriesId}`,
                            hostname
                          )}
                          className="font-medium hover:text-[var(--adm-accent)]"
                        >
                          {item.seriesTitle}
                        </Link>
                        <div className="adm-meta adm-tabular">
                          Ch. {item.chapterNumber}
                          {item.title ? ` · ${item.title}` : ""}
                        </div>
                      </td>
                      <td>
                        <StatusBadge
                          tone={item.status === "scheduled" ? "info" : "warning"}
                        >
                          {item.workflowStage.toUpperCase()}
                        </StatusBadge>
                      </td>
                      <td className="adm-meta adm-mono">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Published Releases */}
        <section className="adm-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="adm-section-title">Latest Published Chapters</h2>
              <p className="adm-meta">
                Live reader chapters ordered by last publication update
              </p>
            </div>
            <Link
              href={adminHref("/admin/chapters", hostname)}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              All Chapters
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!data || data.recentPublished.length === 0 ? (
            <EmptyWorkspaceState
              title="No published chapters yet"
              description="Publish your first verified chapter from Upload Studio."
            />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Series &amp; Chapter</th>
                    <th>Views</th>
                    <th>Reader</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentPublished.map((ch) => (
                    <tr key={ch.id}>
                      <td>
                        <Link
                          href={adminHref(`/admin/series/${ch.seriesId}`, hostname)}
                          className="font-medium hover:text-[var(--adm-accent)]"
                        >
                          {ch.seriesTitle}
                        </Link>
                        <div className="adm-meta adm-tabular">
                          Chapter {ch.chapterNumber}
                          {ch.title ? ` · ${ch.title}` : ""}
                        </div>
                      </td>
                      <td className="adm-tabular adm-meta">
                        {ch.viewCount.toLocaleString()}
                      </td>
                      <td>
                        <a
                          href={publicReaderHref(
                            `/title/${ch.seriesSlug}/${ch.slug}`,
                            hostname
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="adm-btn adm-btn-ghost adm-btn-sm"
                        >
                          View ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Recent Immutable Staff Activity Log */}
      <section className="adm-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="adm-section-title">Recent Staff Audit Trail</h2>
            <p className="adm-meta">
              Server-recorded mutations in{" "}
              <span className="adm-mono">public.admin_activity_logs</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={adminHref("/admin/community", hostname)}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              <Users className="h-3.5 w-3.5" />
              Staff &amp; Moderation
            </Link>
            <Link
              href={adminHref("/admin/operations", hostname)}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              <Activity className="h-3.5 w-3.5" />
              Full Audit Log
            </Link>
          </div>
        </div>

        {!data || data.recentAuditLogs.length === 0 ? (
          <div className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3 text-[13.5px] text-[var(--adm-text-secondary)] flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-[var(--adm-success)] shrink-0" />
            <span>
              Server audit trail initialized. Every series edit, upload, role
              change, moderation decision, and cache purge is now recorded in{" "}
              <code className="adm-mono">admin_activity_logs</code>.
            </span>
          </div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Timestamp (UTC)</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Resource</th>
                </tr>
              </thead>
              <tbody>
                {data.recentAuditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="adm-mono text-[12.5px] text-[var(--adm-text-secondary)]">
                      {new Date(log.createdAt).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="font-medium">{log.actorName}</td>
                    <td>
                      <StatusBadge tone="accent" mono>
                        {log.action}
                      </StatusBadge>
                    </td>
                    <td className="adm-mono text-[12.5px] text-[var(--adm-text-secondary)]">
                      {log.resourceType}
                      {log.resourceId ? `:${log.resourceId.slice(0, 8)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
