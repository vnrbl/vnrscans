"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Loader2,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type PipelineChapter = {
  id: string;
  seriesId: string;
  seriesTitle: string;
  seriesSlug: string;
  seriesType: string;
  chapterNumber: number;
  title: string;
  status: "draft" | "scheduled";
  workflowStage: string;
  scheduledAt: string | null;
  pageCount: number;
  credits: Record<string, string>;
  updatedAt: string;
};

const STAGES = [
  { id: "raw", label: "1. Raw Ingest", next: "translating" },
  { id: "translating", label: "2. Translation", next: "redrawing" },
  { id: "redrawing", label: "3. Clean / Redraw", next: "typesetting" },
  { id: "typesetting", label: "4. Typesetting", next: "qc" },
  { id: "qc", label: "5. Quality Check", next: "published" },
  { id: "scheduled", label: "6. Scheduled Drop", next: "published" },
];

export default function AdminReleasePipelinePage() {
  const [hostname, setHostname] = useState<string | null>(null);
  const [items, setItems] = useState<PipelineChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setHostname(window.location.hostname);
  }, []);

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [draftRes, schedRes] = await Promise.all([
        adminApiFetch<{ items: PipelineChapter[] }>(
          "/api/admin/chapters?status=draft&pageSize=100"
        ),
        adminApiFetch<{ items: PipelineChapter[] }>(
          "/api/admin/chapters?status=scheduled&pageSize=100"
        ),
      ]);
      setItems([...(draftRes.items || []), ...(schedRes.items || [])]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load release pipeline."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  const advanceStage = async (ch: PipelineChapter, nextStage: string) => {
    setBusyId(ch.id);
    setError(null);
    try {
      await adminApiFetch(`/api/admin/chapters/${ch.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedUpdatedAt: ch.updatedAt,
          workflowStage: nextStage,
          status:
            nextStage === "published"
              ? "published"
              : nextStage === "scheduled"
                ? "scheduled"
                : "draft",
        }),
      });
      setNotice(
        `Moved ${ch.seriesTitle} Ch. ${ch.chapterNumber} to ${nextStage.toUpperCase()}.`
      );
      await loadPipeline();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stage update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const localTz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "Local";

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Editorial Workflow & Scheduling"
        title="Release Pipeline & Calendar"
        description={`Authoritative multi-stage scanlation workflow backed directly by public.chapters. Scheduled timestamps are stored in UTC and previewed in ${localTz}.`}
        badges={
          <StatusBadge tone="info" mono>
            {items.length} active pipeline items
          </StatusBadge>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadPipeline()}
              className="adm-btn adm-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <Link
              href={adminHref("/admin/upload", hostname)}
              className="adm-btn adm-btn-primary"
            >
              <UploadCloud className="h-4 w-4" />
              Stage New Draft
            </Link>
          </>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadPipeline()} />
      ) : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      {loading ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2.5 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Querying pipeline chapters from Supabase…</span>
        </div>
      ) : items.length === 0 ? (
        <EmptyWorkspaceState
          icon={<CalendarClock className="h-5 w-5" />}
          title="Release pipeline is clear (0 drafts, 0 scheduled)"
          description="No chapters are waiting in draft or scheduled states. When you upload a chapter in Draft (Raw, TL, Redraw, TS, or QC) or Schedule mode, it appears here automatically — zero fabricated demo cards."
          action={
            <Link
              href={adminHref("/admin/upload", hostname)}
              className="adm-btn adm-btn-primary"
            >
              <UploadCloud className="h-4 w-4" />
              Open Upload Studio
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {STAGES.map((stage) => {
            const stageItems = items.filter((it) =>
              stage.id === "scheduled"
                ? it.status === "scheduled"
                : it.status === "draft" &&
                  (it.workflowStage === stage.id ||
                    (!STAGES.some((s) => s.id === it.workflowStage) &&
                      stage.id === "qc"))
            );

            return (
              <section
                key={stage.id}
                className="adm-card p-4 flex flex-col gap-3 min-h-[220px]"
              >
                <div className="flex items-center justify-between border-b border-[var(--adm-border-subtle)] pb-2.5">
                  <h2 className="adm-subsection-title">{stage.label}</h2>
                  <StatusBadge
                    tone={stageItems.length > 0 ? "accent" : "neutral"}
                    mono
                  >
                    {stageItems.length}
                  </StatusBadge>
                </div>

                {stageItems.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--adm-text-muted)]">
                    No chapters in this stage
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {stageItems.map((ch) => (
                      <div
                        key={ch.id}
                        className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={adminHref(
                                `/admin/series/${ch.seriesId}`,
                                hostname
                              )}
                              className="font-semibold text-[14px] hover:text-[var(--adm-accent)] block truncate"
                            >
                              {ch.seriesTitle}
                            </Link>
                            <div className="adm-meta adm-tabular">
                              Chapter {ch.chapterNumber}
                              {ch.title ? ` · ${ch.title}` : ""} ·{" "}
                              {ch.pageCount} pages
                            </div>
                          </div>
                        </div>

                        {ch.scheduledAt ? (
                          <div className="adm-mono text-[12px] text-[var(--adm-info)]">
                            UTC:{" "}
                            {new Date(ch.scheduledAt)
                              .toISOString()
                              .replace("T", " ")
                              .slice(0, 16)}{" "}
                            · Local:{" "}
                            {new Date(ch.scheduledAt).toLocaleString()}
                          </div>
                        ) : null}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyId === ch.id}
                            onClick={() => void advanceStage(ch, stage.next)}
                            className="adm-btn adm-btn-secondary adm-btn-sm"
                          >
                            {busyId === ch.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : stage.next === "published" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--adm-success)]" />
                            ) : (
                              <ArrowRight className="h-3.5 w-3.5" />
                            )}
                            {stage.next === "published"
                              ? "Publish Now"
                              : `Advance → ${stage.next.toUpperCase()}`}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
