"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Loader2, Megaphone, Plus, Sparkles, Trash2 } from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";

const AdminSettingsPage = dynamic(
  () => import("@/app/(authenticated)/admin/settings/page"),
  {
    ssr: false,
    loading: () => (
      <div className="adm-card p-8 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading Theme &amp; Hero Scene Studio…</span>
      </div>
    ),
  }
);
import {
  AdminPageHeader,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type PresentationPayload = {
  carouselItems: Array<{
    id: string;
    series_id: string;
    position: number;
    is_active: boolean;
    headline_top: string | null;
    headline_bottom: string | null;
    accent_tagline: string | null;
    series?: {
      id: string;
      title: string;
      slug: string;
      type: string;
      cover_url: string | null;
      chapter_count: number | null;
    };
  }>;
  announcements: Array<{
    id: string;
    title: string;
    content: string;
    type: string | null;
    is_active: boolean | null;
    show_banner: boolean | null;
    priority: number | null;
    created_at: string | null;
  }>;
  candidateSeries: Array<{
    id: string;
    title: string;
    slug: string;
    type: string;
    is_featured: boolean;
  }>;
};

export default function AdminPresentationCmsPage() {
  const [section, setSection] = useState<
    "spotlight" | "announcements" | "branding"
  >("spotlight");
  const [data, setData] = useState<PresentationPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedSeriesId, setSelectedSeriesId] = useState("");
  const [tagline, setTagline] = useState("");

  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [annBanner, setAnnBanner] = useState(true);

  const loadPresentation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<PresentationPayload>(
        "/api/admin/presentation"
      );
      setData(res);
      if (res.candidateSeries.length > 0 && !selectedSeriesId) {
        setSelectedSeriesId(res.candidateSeries[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load CMS configuration."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedSeriesId]);

  useEffect(() => {
    void loadPresentation();
  }, [loadPresentation]);

  const handleAddSpotlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeriesId) return;
    setBusy(true);
    setError(null);
    try {
      await adminApiFetch("/api/admin/presentation", {
        method: "POST",
        body: JSON.stringify({
          action: "upsert_spotlight",
          seriesId: selectedSeriesId,
          position: data?.carouselItems.length || 0,
          accentTagline: tagline.trim() || null,
          isActive: true,
        }),
      });
      setTagline("");
      setNotice("Updated Hero Spotlight Deck and revalidated public homepage.");
      await loadPresentation();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Spotlight update failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSpotlight = async (seriesId: string) => {
    setBusy(true);
    try {
      await adminApiFetch("/api/admin/presentation", {
        method: "POST",
        body: JSON.stringify({ action: "remove_spotlight", seriesId }),
      });
      setNotice("Removed series from Hero Spotlight Deck.");
      await loadPresentation();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await adminApiFetch("/api/admin/presentation", {
        method: "POST",
        body: JSON.stringify({
          action: "upsert_announcement",
          title: annTitle.trim(),
          content: annContent.trim(),
          showBanner: annBanner,
          isActive: true,
        }),
      });
      setAnnTitle("");
      setAnnContent("");
      setNotice("Published announcement to reader site.");
      await loadPresentation();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Announcement creation failed."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    setBusy(true);
    try {
      await adminApiFetch("/api/admin/presentation", {
        method: "POST",
        body: JSON.stringify({ action: "delete_announcement", id }),
      });
      setNotice("Archived announcement to Recycle Bin.");
      await loadPresentation();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Archive failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Presentation / CMS · Public Reader Experience"
        title="Branding, Hero Spotlight, Themes & Announcements"
        description="Manage homepage featured titles, site-wide announcements, 19 theme-adaptive hero video scenes, layout variants, and security policies with optimistic version locking."
        badges={
          data ? (
            <>
              <StatusBadge tone="accent" mono>
                {data.carouselItems.length} spotlight titles
              </StatusBadge>
              <StatusBadge tone="info" mono>
                19 reader themes
              </StatusBadge>
            </>
          ) : null
        }
      />

      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--adm-border-subtle)] pb-3">
        {[
          { id: "spotlight", label: "Hero Spotlight Deck" },
          { id: "announcements", label: "Site Announcements" },
          {
            id: "branding",
            label: "19 Themes, Hero Scene Studio & Site Settings",
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id as any)}
            className={`adm-btn ${
              section === tab.id ? "adm-btn-primary" : "adm-btn-secondary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {section === "spotlight" ? (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <form
            onSubmit={handleAddSpotlight}
            className="adm-card p-4 space-y-3.5 self-start"
          >
            <h2 className="adm-section-title flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--adm-accent)]" />
              Pin Series to Hero Deck
            </h2>
            <div>
              <label className="adm-label" htmlFor="spot-series">
                Published Series
              </label>
              <select
                id="spot-series"
                value={selectedSeriesId}
                onChange={(e) => setSelectedSeriesId(e.target.value)}
                className="adm-select"
              >
                {(data?.candidateSeries || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.type.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="adm-label" htmlFor="spot-tagline">
                Editorial Tagline (optional)
              </label>
              <input
                id="spot-tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Season Finale Now Live"
                className="adm-input"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !selectedSeriesId}
              className="adm-btn adm-btn-primary w-full"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add / Update Spotlight
            </button>
          </form>

          <div className="adm-card p-4 space-y-3">
            <h2 className="adm-section-title">Active Hero Spotlight Deck</h2>
            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading spotlight deck…</span>
              </div>
            ) : !data || data.carouselItems.length === 0 ? (
              <p className="adm-meta py-4">
                No manual spotlight overrides pinned; homepage automatically
                curates featured series from `series.is_featured`.
              </p>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Series</th>
                      <th>Tagline</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.carouselItems.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="adm-mono">#{idx + 1}</td>
                        <td className="font-medium">
                          {item.series?.title || item.series_id}
                        </td>
                        <td className="adm-meta">
                          {item.accent_tagline || "Default editorial subtitle"}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Remove ${item.series?.title || "series"} from spotlight`}
                            onClick={() =>
                              void handleRemoveSpotlight(item.series_id)
                            }
                            className="adm-btn adm-btn-ghost adm-btn-sm text-[var(--adm-danger)]"
                          >
                            <Trash2 className="h-4 w-4" />
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {section === "announcements" ? (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          <form
            onSubmit={handleCreateAnnouncement}
            className="adm-card p-4 space-y-3.5 self-start"
          >
            <h2 className="adm-section-title flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[var(--adm-accent)]" />
              New Reader Announcement
            </h2>
            <div>
              <label className="adm-label" htmlFor="ann-title">
                Headline *
              </label>
              <input
                id="ann-title"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Scheduled Maintenance Notice"
                className="adm-input"
              />
            </div>
            <div>
              <label className="adm-label" htmlFor="ann-body">
                Message *
              </label>
              <textarea
                id="ann-body"
                required
                rows={4}
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
                placeholder="Clear, concise announcement copy for readers…"
                className="adm-textarea"
              />
            </div>
            <label className="flex items-center gap-2 text-[13.5px]">
              <input
                type="checkbox"
                checked={annBanner}
                onChange={(e) => setAnnBanner(e.target.checked)}
              />
              <span>Pin as top reader notice banner</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="adm-btn adm-btn-primary w-full"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Publish Announcement
            </button>
          </form>

          <div className="adm-card p-4 space-y-3">
            <h2 className="adm-section-title">Published Announcements</h2>
            {!data || data.announcements.length === 0 ? (
              <p className="adm-meta py-4">
                No active site-wide announcements.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.announcements.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[14.5px]">
                          {a.title}
                        </span>
                        {a.show_banner ? (
                          <StatusBadge tone="info">Top Banner</StatusBadge>
                        ) : null}
                      </div>
                      <p className="text-[13.5px] text-[var(--adm-text-secondary)]">
                        {a.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Archive announcement ${a.title}`}
                      onClick={() => void handleDeleteAnnouncement(a.id)}
                      className="adm-btn adm-btn-ghost adm-btn-sm text-[var(--adm-danger)] shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {section === "branding" ? <AdminSettingsPage /> : null}
    </div>
  );
}
