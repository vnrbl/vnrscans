"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Database,
  Globe,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type ProbeStatus = "checking" | "operational" | "degraded" | "outage";

interface TransportProbe {
  key: "frontend" | "backend" | "media";
  name: string;
  description: string;
  status: ProbeStatus;
  latencyMs?: number;
}

interface CatalogHealthSummary {
  databaseReachable: boolean;
  publishedSeries: number;
  publishedNovels: number;
  publishedChapters: number;
  verifiedReadyChapters: number;
  samplePlaceholderChapters: number;
  manifestReadiness:
    | "ready"
    | "partial-sample"
    | "sample-preview"
    | "empty"
    | "demo-fallback"
    | "degraded";
}

interface StatusDashboardProps {
  site: "vnr" | "asura";
}

export function StatusDashboard({ site }: StatusDashboardProps) {
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [countdown, setCountdown] = useState<number>(90);
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [catalogHealth, setCatalogHealth] = useState<CatalogHealthSummary | null>(null);

  const [probes, setProbes] = useState<TransportProbe[]>([
    {
      key: "frontend",
      name: "Web Application & Edge SSR",
      description: "Cloudflare Workers / Next.js HTML & static asset response",
      status: "checking",
    },
    {
      key: "backend",
      name: "Database & Auth API",
      description: "Live catalog query & health telemetry endpoint",
      status: "checking",
    },
    {
      key: "media",
      name: "Media Delivery CDN",
      description: "Cover & chapter WebP asset delivery",
      status: "checking",
    },
  ]);

  const runProbes = useCallback(async () => {
    setIsChecking(true);
    setProbes((prev) => prev.map((p) => ({ ...p, status: "checking" })));

    // 1. Frontend & status API probe
    const startFe = performance.now();
    let feStatus: ProbeStatus = "operational";
    let feLatency = 0;
    let nextCatalogHealth: CatalogHealthSummary | null = null;
    try {
      const res = await fetch("/api/template/status", { cache: "no-store" });
      feLatency = Math.round(performance.now() - startFe);
      if (!res.ok) {
        feStatus = "degraded";
      } else {
        const json = (await res.json()) as { catalogHealth?: CatalogHealthSummary };
        nextCatalogHealth = json?.catalogHealth || null;
      }
    } catch {
      feStatus = "outage";
      feLatency = Math.round(performance.now() - startFe);
    }

    // 2. Database read probe
    const startBe = performance.now();
    let beStatus: ProbeStatus = "operational";
    let beLatency = 0;
    try {
      const { error } = await supabase.from("series").select("id").limit(1);
      beLatency = Math.round(performance.now() - startBe);
      if (error || (nextCatalogHealth && !nextCatalogHealth.databaseReachable)) {
        beStatus = "degraded";
      }
    } catch {
      beStatus = "outage";
      beLatency = Math.round(performance.now() - startBe);
    }

    // 3. Media asset probe
    const startImg = performance.now();
    let imgStatus: ProbeStatus = "operational";
    let imgLatency = 0;
    try {
      const res = await fetch("/apple-touch-icon.png", { method: "HEAD", cache: "no-store" });
      imgLatency = Math.round(performance.now() - startImg);
      if (!res.ok) imgStatus = "degraded";
    } catch {
      imgStatus = "outage";
      imgLatency = Math.round(performance.now() - startImg);
    }

    setCatalogHealth(nextCatalogHealth);
    setProbes([
      {
        key: "frontend",
        name: "Web Application & Edge SSR",
        description: "Cloudflare Workers / Next.js HTML & static asset response",
        status: feStatus,
        latencyMs: feLatency,
      },
      {
        key: "backend",
        name: "Database & Auth API",
        description: "Live catalog query & health telemetry endpoint",
        status: beStatus,
        latencyMs: beLatency,
      },
      {
        key: "media",
        name: "Media Delivery CDN",
        description: "Cover & chapter WebP asset delivery",
        status: imgStatus,
        latencyMs: imgLatency,
      },
    ]);

    const now = new Date();
    setLastUpdated(now.toLocaleString());
    setIsChecking(false);
  }, []);

  useEffect(() => {
    void runProbes();
  }, [runProbes]);

  useEffect(() => {
    if (isChecking) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void runProbes();
          return 90;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isChecking, runProbes]);

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const transportOverall: ProbeStatus = (() => {
    const list = probes.map((p) => p.status);
    if (list.includes("checking")) return "checking";
    if (list.includes("outage")) return "outage";
    if (list.includes("degraded")) return "degraded";
    return "operational";
  })();

  const hasSamplePreviewNotice =
    Boolean(catalogHealth) &&
    (catalogHealth!.samplePlaceholderChapters > 0 || catalogHealth!.publishedChapters === 0);

  const statusLabel: Record<ProbeStatus, string> = {
    checking: "Checking…",
    operational: "Operational",
    degraded: "Degraded",
    outage: "Unavailable",
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-foreground font-sans antialiased flex flex-col items-center py-10 sm:py-12 px-4 relative overflow-hidden">
      <div className="w-full max-w-4xl flex flex-col flex-1 z-10 space-y-8">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors uppercase tracking-widest"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Platform
          </Link>

          <button
            type="button"
            onClick={() => {
              if (!isChecking) {
                setCountdown(90);
                void runProbes();
              }
            }}
            disabled={isChecking}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 uppercase tracking-widest cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? "animate-spin" : ""}`} /> Run Live Check
          </button>
        </div>

        {/* Heading */}
        <div className="flex items-center gap-3.5">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] font-black text-foreground text-sm shrink-0">
            MS
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {site === "asura" ? "Asura Scans Status" : "MommyScans Platform Status"}
            </h1>
            <p className="text-xs text-muted-foreground">
              Real-time transport reachability and catalog manifest integrity probes (no synthetic uptime history).
            </p>
          </div>
        </div>

        {/* Overall Banner — separates Transport Reachability from Content Readiness */}
        <div
          role="status"
          className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            transportOverall === "checking"
              ? "border-[var(--border)] bg-[var(--surface-1)]"
              : transportOverall === "outage"
                ? "border-rose-500/35 bg-rose-950/25"
                : transportOverall === "degraded" || hasSamplePreviewNotice
                  ? "border-amber-500/35 bg-amber-950/20"
                  : "border-emerald-500/35 bg-emerald-950/20"
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5">
            {transportOverall === "checking" ? (
              <Loader2 className="h-6 w-6 text-primary animate-spin shrink-0 mt-0.5 sm:mt-0" />
            ) : transportOverall === "outage" || transportOverall === "degraded" ? (
              <AlertCircle className="h-6 w-6 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
            ) : hasSamplePreviewNotice ? (
              <AlertTriangle className="h-6 w-6 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <div className="space-y-0.5">
              <div className="text-base sm:text-lg font-bold text-foreground">
                {transportOverall === "checking"
                  ? "Probing Live Endpoints…"
                  : transportOverall === "outage"
                    ? "Service Outage Detected"
                    : transportOverall === "degraded"
                      ? "Degraded Transport Performance"
                      : hasSamplePreviewNotice
                        ? "Transport Operational · Sample Preview Catalog Active"
                        : "All Transport & Content Systems Operational"}
              </div>
              <p className="text-xs text-muted-foreground">
                {transportOverall === "operational" && hasSamplePreviewNotice && catalogHealth
                  ? `Edge & database probes succeeded, while ${catalogHealth.samplePlaceholderChapters} of ${catalogHealth.publishedChapters} hosted chapters currently serve shared sample preview manifests.`
                  : "Measured directly from this browser session against live production endpoints."}
              </p>
            </div>
          </div>
        </div>

        {/* Section 1: Transport & Edge Probes */}
        <section aria-labelledby="transport-health-heading" className="space-y-3">
          <h2
            id="transport-health-heading"
            className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground"
          >
            1. Transport &amp; Edge Reachability (Live Probe)
          </h2>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] divide-y divide-[var(--border)]">
            {probes.map((probe) => {
              const Icon =
                probe.key === "frontend"
                  ? Globe
                  : probe.key === "backend"
                    ? Database
                    : ImageIcon;
              return (
                <div
                  key={probe.key}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-foreground">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-foreground">{probe.name}</div>
                      <div className="text-xs text-muted-foreground">{probe.description}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 font-mono text-xs">
                    {probe.latencyMs != null && probe.status !== "checking" && (
                      <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {probe.latencyMs} ms
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        probe.status === "operational"
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : probe.status === "degraded"
                            ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                            : probe.status === "outage"
                              ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                              : "bg-[var(--surface-2)] text-muted-foreground border border-[var(--border)]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          probe.status === "operational"
                            ? "bg-emerald-400"
                            : probe.status === "degraded"
                              ? "bg-amber-400"
                              : probe.status === "outage"
                                ? "bg-rose-400"
                                : "bg-primary animate-pulse"
                        }`}
                      />
                      {statusLabel[probe.status]}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2: Functional & Catalog Content Integrity */}
        <section aria-labelledby="catalog-health-heading" className="space-y-3">
          <h2
            id="catalog-health-heading"
            className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground"
          >
            2. Catalog &amp; Content Manifest Health
          </h2>

          {catalogHealth ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase text-muted-foreground">
                  <span>Published Series</span>
                  <BookOpen className="h-3.5 w-3.5 text-primary" />
                </div>
                <div className="text-2xl font-black font-mono text-foreground tabular-nums">
                  {catalogHealth.publishedSeries}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Active comic &amp; novel titles
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-1">
                <div className="text-[11px] font-mono uppercase text-muted-foreground">
                  Verified Scan Chapters
                </div>
                <div className="text-2xl font-black font-mono text-emerald-400 tabular-nums">
                  {catalogHealth.verifiedReadyChapters}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Unique non-sample manifests
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-1">
                <div className="text-[11px] font-mono uppercase text-muted-foreground">
                  Sample Preview Chapters
                </div>
                <div
                  className={`text-2xl font-black font-mono tabular-nums ${
                    catalogHealth.samplePlaceholderChapters > 0
                      ? "text-amber-300"
                      : "text-foreground"
                  }`}
                >
                  {catalogHealth.samplePlaceholderChapters}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Shared placeholder previews (0 Qi)
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-1">
                <div className="text-[11px] font-mono uppercase text-muted-foreground">
                  Light Novels Published
                </div>
                <div className="text-2xl font-black font-mono text-foreground tabular-nums">
                  {catalogHealth.publishedNovels}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {catalogHealth.publishedNovels === 0
                    ? "Coming Soon state active"
                    : "Live novel hub"}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 text-xs text-muted-foreground">
              {isChecking ? "Loading catalog integrity summary…" : "Catalog health summary unavailable."}
            </div>
          )}
        </section>

        {/* Footer Timestamp */}
        <div className="pt-2 flex flex-col items-center gap-1 text-xs text-muted-foreground">
          <div>Last Checked: {lastUpdated || "Checking…"}</div>
          <div>
            Next Auto-Check:{" "}
            <span className="font-mono font-bold text-foreground">
              {formatCountdown(countdown)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
