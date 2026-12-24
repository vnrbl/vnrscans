"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Database,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import {
  AdminPageHeader,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  KpiMetricCard,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type OperationsData = {
  health: {
    checkedAt: string;
    databaseStatus: string;
    databaseLatencyMs: number;
    r2Configured: boolean;
    r2Bucket: string;
    r2PublicBaseUrl: string | null;
    adminSubdomainRedirectEnabled: boolean;
  };
  discrepancySummary: {
    seriesWithCounterDrift: number;
    driftedSeries: Array<{
      seriesId: string;
      title: string;
      storedChapterCount: number;
      actualPublishedCount: number;
    }>;
  };
  recycleBin: Array<{
    id: string;
    item_id: string;
    item_type: string;
    original_table: string;
    title: string;
    deleted_by_username: string | null;
    deleted_at: string;
    expires_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorName: string;
    action: string;
    resource_type: string;
    resource_id: string | null;
    ip_address: string | null;
    details: Record<string, unknown> | null;
    created_at: string;
  }>;
  importJobs: Array<{
    id: string;
    source_site: string;
    status: string;
    imported_items: number;
    total_items: number;
    created_at: string;
  }>;
};

export default function AdminOperationsPage() {
  const [data, setData] = useState<OperationsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"audit" | "recycle" | "jobs">("audit");
  const [slugToPurge, setSlugToPurge] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadOps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<OperationsData>("/api/admin/operations");
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Operations data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOps();
  }, [loadOps]);

  const handlePurgeCache = async (specificSlug?: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ target: string }>(
        "/api/admin/operations",
        {
          method: "POST",
          body: JSON.stringify({
            action: "revalidate_cache",
            seriesSlug: specificSlug?.trim() || null,
          }),
        }
      );
      setNotice(`Revalidated ISR & integrity cache for: ${res.target}`);
      setSlugToPurge("");
      await loadOps();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Cache revalidation failed."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (dryRun: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await adminApiFetch<{
        dryRun: boolean;
        driftCount?: number;
        repairedCount?: number;
      }>("/api/admin/operations", {
        method: "POST",
        body: JSON.stringify({ action: "reconcile_counters", dryRun }),
      });
      if (dryRun) {
        setNotice(
          `Dry-run complete: ${res.driftCount ?? 0} series have chapter counter drift.`
        );
      } else {
        setNotice(
          `Repaired chapter counters for ${res.repairedCount ?? 0} series.`
        );
      }
      await loadOps();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reconciliation failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreRecycle = async (recycleId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ title: string }>(
        "/api/admin/operations",
        {
          method: "POST",
          body: JSON.stringify({ action: "restore_recycle_item", recycleId }),
        }
      );
      setNotice(`Restored "${res.title}" from Recycle Bin.`);
      await loadOps();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Operations · Platform Reliability, Recovery & Governance"
        title="System Health, Cache, Recycle Bin & Audit Logs"
        description="Monitor Supabase & Cloudflare R2 connectivity, trigger targeted ISR cache purges, reconcile denormalized counters, restore 30-day tombstones, and inspect immutable staff logs."
        actions={
          <button
            type="button"
            onClick={() => void loadOps()}
            className="adm-btn adm-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Probe Health
          </button>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadOps()} />
      ) : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      {/* Health Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiMetricCard
          label="Postgres Round-Trip"
          value={data ? `${data.health.databaseLatencyMs} ms` : "—"}
          definition="Authoritative Supabase REST/Postgres latency"
          source="rswxfmcp"
          tone="success"
          icon={<Database className="h-4 w-4" />}
          loading={loading && !data}
        />
        <KpiMetricCard
          label="Cloudflare R2 Storage"
          value={
            data ? (data.health.r2Configured ? "Connected" : "Unconfigured") : "—"
          }
          definition={data?.health.r2Bucket || "vnrscans-media"}
          tone={data?.health.r2Configured ? "success" : "warning"}
          icon={<HardDrive className="h-4 w-4" />}
          loading={loading && !data}
        />
        <KpiMetricCard
          label="Recycle Bin Items"
          value={data ? data.recycleBin.length : "—"}
          definition="Reversible 30-day archive snapshots"
          source="recycle_bin"
          icon={<Trash2 className="h-4 w-4" />}
          loading={loading && !data}
        />
        <KpiMetricCard
          label="Counter Drift"
          value={
            data ? data.discrepancySummary.seriesWithCounterDrift : "—"
          }
          definition="Series with out-of-sync chapter_count"
          tone={
            (data?.discrepancySummary.seriesWithCounterDrift ?? 0) > 0
              ? "warning"
              : "success"
          }
          icon={<Activity className="h-4 w-4" />}
          loading={loading && !data}
        />
      </div>

      {/* Cache & Counter Operational Controls */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="adm-card p-4 space-y-3">
          <h2 className="adm-subsection-title flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--adm-accent)]" />
            Public ISR &amp; Integrity Cache Control
          </h2>
          <p className="adm-meta">
            Invalidate Next.js route caches (`/`, `/home`, `/browse`, `/novels`,
            `/rankings`, or a specific `/title/[slug]`) immediately after
            out-of-band updates.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={slugToPurge}
              onChange={(e) => setSlugToPurge(e.target.value)}
              placeholder="Optional series slug (e.g. solo-leveling)"
              aria-label="Series slug to revalidate"
              className="adm-input flex-1 min-w-[200px] adm-mono"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePurgeCache(slugToPurge)}
              className="adm-btn adm-btn-primary"
            >
              Purge &amp; Revalidate
            </button>
          </div>
        </section>

        <section className="adm-card p-4 space-y-3">
          <h2 className="adm-subsection-title flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[var(--adm-accent)]" />
            Database Counter Dry-Run &amp; Reconciliation
          </h2>
          <p className="adm-meta">
            Run a non-destructive dry-run comparison between stored
            `series.chapter_count` and live `chapters` (`status = &apos;published&apos;`),
            then repair any drift atomically.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReconcile(true)}
              className="adm-btn adm-btn-secondary"
            >
              Run Dry-Run Audit
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReconcile(false)}
              className="adm-btn adm-btn-primary"
            >
              Execute Counter Repair
            </button>
          </div>
        </section>
      </div>

      {/* Tabs: Audit Logs / Recycle Bin / Import Jobs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--adm-border-subtle)] pb-3">
        {[
          {
            id: "audit",
            label: `Immutable Audit Logs (${data?.auditLogs.length ?? 0})`,
          },
          {
            id: "recycle",
            label: `30-Day Recycle Bin (${data?.recycleBin.length ?? 0})`,
          },
          {
            id: "jobs",
            label: `Background Import Jobs (${data?.importJobs.length ?? 0})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`adm-btn ${
              tab === t.id ? "adm-btn-primary" : "adm-btn-secondary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "audit" ? (
        loading && !data ? (
          <div className="adm-card p-10 flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading audit logs…</span>
          </div>
        ) : !data || data.auditLogs.length === 0 ? (
          <EmptyWorkspaceState
            title="No audit events logged yet"
            description="Staff mutations will stream here in chronological order."
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>UTC Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Before / After Summary</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="adm-mono text-[12.5px] text-[var(--adm-text-secondary)]">
                      {new Date(log.created_at)
                        .toISOString()
                        .replace("T", " ")
                        .slice(0, 19)}
                    </td>
                    <td className="font-medium">{log.actorName}</td>
                    <td>
                      <StatusBadge tone="accent" mono>
                        {log.action}
                      </StatusBadge>
                    </td>
                    <td className="adm-mono text-[12.5px]">
                      {log.resource_type}
                      {log.resource_id ? `:${log.resource_id.slice(0, 8)}` : ""}
                    </td>
                    <td className="adm-mono text-[12px] text-[var(--adm-text-secondary)] max-w-md truncate">
                      {log.details ? JSON.stringify(log.details) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === "recycle" ? (
        !data || data.recycleBin.length === 0 ? (
          <EmptyWorkspaceState
            title="Recycle Bin is empty"
            description="Archived series, chapters, announcements, and moderated comments are retained here for 30 days."
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Item</th>
                  <th>Archived By</th>
                  <th>Expires</th>
                  <th className="text-right">Recovery</th>
                </tr>
              </thead>
              <tbody>
                {data.recycleBin.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <StatusBadge tone="warning" mono>
                        {item.item_type}
                      </StatusBadge>
                    </td>
                    <td className="font-medium">{item.title}</td>
                    <td className="adm-meta">
                      {item.deleted_by_username || "Staff"}
                    </td>
                    <td className="adm-mono text-[12.5px] text-[var(--adm-text-secondary)]">
                      {new Date(item.expires_at).toLocaleDateString()}
                    </td>
                    <td className="text-right">
                      {item.item_type !== "chapter_revision" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRestoreRecycle(item.id)}
                          className="adm-btn adm-btn-secondary adm-btn-sm"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </button>
                      ) : (
                        <span className="adm-meta">
                          Restore via Chapter Drawer
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === "jobs" ? (
        !data || data.importJobs.length === 0 ? (
          <EmptyWorkspaceState
            title="No background import jobs queued"
            description="Bulk catalog synchronization jobs (`site_import_jobs`) appear here when triggered."
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {data.importJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="font-medium">{job.source_site}</td>
                    <td>
                      <StatusBadge tone="info">{job.status}</StatusBadge>
                    </td>
                    <td className="adm-tabular">
                      {job.imported_items} / {job.total_items}
                    </td>
                    <td className="adm-mono text-[12.5px]">
                      {new Date(job.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}
