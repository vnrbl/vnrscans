"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Search, Trash2 } from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import {
  ATSU_TAG_CATEGORIES,
  parseCategoryFromTagDescription,
} from "@/lib/atsu-explore-taxonomy";
import {
  AdminPageHeader,
  ConfirmDangerDialog,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type TaxonomyPayload = {
  genres: Array<{ id: string; name: string; slug: string; seriesCount: number }>;
  tags: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    seriesCount: number;
  }>;
  creators: Array<{ name: string; role: string; count: number }>;
};

export default function AdminTaxonomyPage() {
  const [data, setData] = useState<TaxonomyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newGenre, setNewGenre] = useState("");
  const [newTag, setNewTag] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [tagCategoryFilter, setTagCategoryFilter] = useState<string>("all");
  const [tagLimit, setTagLimit] = useState(80);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    entity: "genre" | "tag";
    id: string;
    name: string;
    count: number;
  } | null>(null);

  const loadTaxonomy = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<TaxonomyPayload>("/api/admin/taxonomy");
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load taxonomy."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTaxonomy();
  }, [loadTaxonomy]);

  const handleCreate = async (entity: "genre" | "tag", name: string) => {
    if (name.trim().length < 2) return;
    setSaving(true);
    setError(null);
    try {
      await adminApiFetch("/api/admin/taxonomy", {
        method: "POST",
        body: JSON.stringify({ entity, name: name.trim() }),
      });
      if (entity === "genre") setNewGenre("");
      else setNewTag("");
      setNotice(`Created ${entity} "${name.trim()}".`);
      await loadTaxonomy();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Creation failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminApiFetch(
        `/api/admin/taxonomy?entity=${deleteTarget.entity}&id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      setNotice(`Removed ${deleteTarget.entity} "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadTaxonomy();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setSaving(false);
    }
  };

  const filteredTags = useMemo(() => {
    if (!data?.tags) return [];
    const q = tagSearch.trim().toLowerCase();
    return data.tags
      .filter((t) => {
        const cat = parseCategoryFromTagDescription(t.description);
        if (tagCategoryFilter !== "all" && cat !== tagCategoryFilter) return false;
        if (q && !t.name.toLowerCase().includes(q) && !t.slug.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.seriesCount - a.seriesCount || a.name.localeCompare(b.name));
  }, [data?.tags, tagSearch, tagCategoryFilter]);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Classification & Creators"
        title="Genres, Tags & Creators"
        description="Manage canonical genres, searchable story tags/themes, and author/artist attribution across the public discovery filters."
        badges={
          data ? (
            <>
              <StatusBadge tone="accent" mono>
                {data.genres.length} genres
              </StatusBadge>
              <StatusBadge tone="info" mono>
                {data.tags.length} tags
              </StatusBadge>
            </>
          ) : null
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadTaxonomy()} />
      ) : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      {loading && !data ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading genres, tags, and creators…</span>
        </div>
      ) : data ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Genres Column */}
          <section className="adm-card p-4 space-y-3.5">
            <h2 className="adm-section-title">Canonical Genres</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                placeholder="Add new genre…"
                aria-label="New genre name"
                className="adm-input"
              />
              <button
                type="button"
                disabled={saving || newGenre.trim().length < 2}
                onClick={() => void handleCreate("genre", newGenre)}
                className="adm-btn adm-btn-primary shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            <div className="divide-y divide-[var(--adm-border-subtle)] max-h-[480px] overflow-y-auto">
              {data.genres.map((g) => (
                <div
                  key={g.id}
                  className="py-2 flex items-center justify-between gap-2 text-[14px]"
                >
                  <div className="min-w-0">
                    <span className="font-medium">{g.name}</span>
                    <span className="adm-meta adm-mono ml-2">/{g.slug}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge tone="neutral" mono>
                      {g.seriesCount}
                    </StatusBadge>
                    <button
                      type="button"
                      aria-label={`Delete genre ${g.name}`}
                      onClick={() =>
                        setDeleteTarget({
                          entity: "genre",
                          id: g.id,
                          name: g.name,
                          count: g.seriesCount,
                        })
                      }
                      className="adm-btn adm-btn-ghost adm-btn-sm px-1.5 text-[var(--adm-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Tags Column */}
          <section className="adm-card p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="adm-section-title">Categorized Tags (20 Groups)</h2>
              <span className="adm-meta adm-mono">{filteredTags.length.toLocaleString()} shown</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--adm-text-muted)]" />
                <input
                  type="search"
                  value={tagSearch}
                  onChange={(e) => {
                    setTagSearch(e.target.value);
                    setTagLimit(80);
                  }}
                  placeholder="Filter 6,200+ tags…"
                  aria-label="Filter tags"
                  className="adm-input pl-8"
                />
              </div>
              <select
                value={tagCategoryFilter}
                onChange={(e) => {
                  setTagCategoryFilter(e.target.value);
                  setTagLimit(80);
                }}
                aria-label="Filter by tag category"
                className="adm-input"
              >
                <option value="all">All 20 Categories</option>
                {ATSU_TAG_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Add new tag/theme…"
                aria-label="New tag name"
                className="adm-input"
              />
              <button
                type="button"
                disabled={saving || newTag.trim().length < 2}
                onClick={() => void handleCreate("tag", newTag)}
                className="adm-btn adm-btn-primary shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            <div className="divide-y divide-[var(--adm-border-subtle)] max-h-[480px] overflow-y-auto">
              {filteredTags.slice(0, tagLimit).map((t) => {
                const cat = parseCategoryFromTagDescription(t.description);
                return (
                  <div
                    key={t.id}
                    className="py-2 flex items-center justify-between gap-2 text-[14px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate">
                        <span className="font-medium">{t.name}</span>
                        <span className="adm-meta adm-mono ml-2">/{t.slug}</span>
                      </div>
                      <div className="adm-meta text-[11px]">{cat}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge tone={t.seriesCount > 0 ? "info" : "neutral"} mono>
                        {t.seriesCount}
                      </StatusBadge>
                      <button
                        type="button"
                        aria-label={`Delete tag ${t.name}`}
                        onClick={() =>
                          setDeleteTarget({
                            entity: "tag",
                            id: t.id,
                            name: t.name,
                            count: t.seriesCount,
                          })
                        }
                        className="adm-btn adm-btn-ghost adm-btn-sm px-1.5 text-[var(--adm-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredTags.length > tagLimit && (
                <div className="pt-2.5 pb-1 text-center">
                  <button
                    type="button"
                    onClick={() => setTagLimit((prev) => prev + 120)}
                    className="adm-btn adm-btn-secondary adm-btn-sm"
                  >
                    Show more ({(filteredTags.length - tagLimit).toLocaleString()} remaining)
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Creators Summary Column */}
          <section className="adm-card p-4 space-y-3.5">
            <h2 className="adm-section-title">Indexed Authors &amp; Artists</h2>
            <p className="adm-meta">
              Derived directly from active series records. Edit attributions in
              each title&apos;s Series Workspace.
            </p>
            <div className="divide-y divide-[var(--adm-border-subtle)] max-h-[480px] overflow-y-auto">
              {data.creators.map((c, idx) => (
                <div
                  key={`${c.name}-${c.role}-${idx}`}
                  className="py-2 flex items-center justify-between gap-2 text-[14px]"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{c.name}</div>
                    <div className="adm-meta">{c.role}</div>
                  </div>
                  <StatusBadge tone="info" mono>
                    {c.count} {c.count === 1 ? "series" : "series"}
                  </StatusBadge>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      <ConfirmDangerDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.entity || "item"}`}
        description={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from canonical ${deleteTarget.entity}s?`
            : ""
        }
        impactSummary={
          deleteTarget && deleteTarget.count > 0
            ? `Currently linked to ${deleteTarget.count} hosted series. Associations will be detached cleanly.`
            : undefined
        }
        confirmLabel="Delete"
        loading={saving}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
