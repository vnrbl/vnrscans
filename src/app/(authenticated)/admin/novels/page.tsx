"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  FileUp,
  FolderPlus,
  Loader2,
  Save,
  Send,
} from "lucide-react";
import { extractDocxText } from "@/lib/chapter-upload-pipeline";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type NovelSeriesItem = {
  id: string;
  slug: string;
  title: string;
  status: string;
  chapterCount: number;
  maxPublishedChapter: number | null;
};

export default function AdminNovelsStudioPage() {
  const [hostname, setHostname] = useState<string | null>(null);
  const [novels, setNovels] = useState<NovelSeriesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedNovelId, setSelectedNovelId] = useState("");
  const [chapterNumber, setChapterNumber] = useState("1");
  const [chapterTitle, setChapterTitle] = useState("");
  const [stage, setStage] = useState<"qc" | "raw" | "published">("qc");
  const [prose, setProse] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Quick Create Novel Series form when 0 novels exist
  const [creatingNovel, setCreatingNovel] = useState(false);
  const [newNovelTitle, setNewNovelTitle] = useState("");
  const [newNovelAuthor, setNewNovelAuthor] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") setHostname(window.location.hostname);
  }, []);

  const loadNovels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ items: NovelSeriesItem[] }>(
        "/api/admin/series?type=novel&pageSize=100"
      );
      const list = res.items || [];
      setNovels(list);
      if (list.length > 0 && !selectedNovelId) {
        setSelectedNovelId(list[0].id);
        setChapterNumber(
          String((list[0].maxPublishedChapter ?? list[0].chapterCount ?? 0) + 1)
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load novel catalog."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedNovelId]);

  useEffect(() => {
    void loadNovels();
  }, [loadNovels]);

  const activeNovel = useMemo(
    () => novels.find((n) => n.id === selectedNovelId) || null,
    [novels, selectedNovelId]
  );

  const wordCount = useMemo(() => {
    const trimmed = prose.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [prose]);

  const estMinutes = Math.max(1, Math.round(wordCount / 225));

  const handleDocxUpload = async (file: File) => {
    setError(null);
    try {
      if (file.name.toLowerCase().endsWith(".docx")) {
        const text = await extractDocxText(file);
        setProse(text);
      } else {
        const text = await file.text();
        setProse(text);
      }
      setNotice(`Imported prose from "${file.name}".`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read document file."
      );
    }
  };

  const handleCreateNovelSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newNovelTitle.trim().length < 2) return;
    setCreatingNovel(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ item: { id: string; title: string } }>(
        "/api/admin/series",
        {
          method: "POST",
          body: JSON.stringify({
            title: newNovelTitle.trim(),
            type: "novel",
            status: "ongoing",
            author: newNovelAuthor.trim() || null,
          }),
        }
      );
      setNewNovelTitle("");
      setNewNovelAuthor("");
      setShowCreateForm(false);
      setSelectedNovelId(res.item.id);
      setChapterNumber("1");
      setNotice(`Created Light Novel series "${res.item.title}".`);
      await loadNovels();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create novel series."
      );
    } finally {
      setCreatingNovel(false);
    }
  };

  const handleSaveNovelChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNovel) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApiFetch<{
        seriesSlug: string;
        chapterSlug: string;
        status: string;
      }>("/api/admin/chapters", {
        method: "POST",
        body: JSON.stringify({
          seriesId: activeNovel.id,
          chapterNumber: Number(chapterNumber),
          title: chapterTitle.trim() || null,
          chapterType: "novel",
          workflowStage: stage,
          status: stage === "published" ? "published" : "draft",
          novelContent: prose,
          replaceExisting,
        }),
      });
      setNotice(
        `Saved ${activeNovel.title} Chapter ${chapterNumber} (${res.status.toUpperCase()}).`
      );
      if (stage === "published") {
        setChapterNumber(String(Math.floor(Number(chapterNumber)) + 1));
        setChapterTitle("");
        setProse("");
      }
      await loadNovels();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save novel chapter."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Format-Locked Prose Workspace"
        title="Novels Studio"
        description="Dedicated light-novel publishing studio strictly restricted to series with type = 'novel' (comic/manhwa titles cannot be selected here)."
        badges={
          <StatusBadge tone="accent" mono>
            {novels.length} novel series
          </StatusBadge>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="adm-btn adm-btn-primary"
          >
            <FolderPlus className="h-4 w-4" />
            New Novel Series
          </button>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      {showCreateForm ? (
        <form
          onSubmit={handleCreateNovelSeries}
          className="adm-card p-4 grid gap-3 sm:grid-cols-3 items-end"
        >
          <div>
            <label className="adm-label" htmlFor="novel-new-title">
              Light Novel Title *
            </label>
            <input
              id="novel-new-title"
              required
              value={newNovelTitle}
              onChange={(e) => setNewNovelTitle(e.target.value)}
              placeholder="e.g. Shadow Slave (Web Novel)"
              className="adm-input"
            />
          </div>
          <div>
            <label className="adm-label" htmlFor="novel-new-author">
              Author
            </label>
            <input
              id="novel-new-author"
              value={newNovelAuthor}
              onChange={(e) => setNewNovelAuthor(e.target.value)}
              placeholder="Author name"
              className="adm-input"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={creatingNovel}
              className="adm-btn adm-btn-primary"
            >
              {creatingNovel ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Create Novel Series
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="adm-btn adm-btn-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2.5 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Checking hosted Light Novel catalog…</span>
        </div>
      ) : novels.length === 0 ? (
        <EmptyWorkspaceState
          icon={<BookOpen className="h-5 w-5" />}
          title="No Light Novel series published yet"
          description="Your live Supabase catalog currently hosts 20 comic series (10 Manhwa, 5 Manga, 5 Manhua) and 0 Novel series. Create a Novel series first so prose chapters stay cleanly separated from comic manifests."
          action={
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="adm-btn adm-btn-primary"
            >
              <FolderPlus className="h-4 w-4" />
              Create First Novel Series
            </button>
          }
        />
      ) : (
        <form
          onSubmit={handleSaveNovelChapter}
          className="grid gap-5 lg:grid-cols-[320px_1fr]"
        >
          <div className="adm-card p-4 space-y-4 self-start">
            <div>
              <label className="adm-label" htmlFor="novel-series-select">
                Novel Series (type = novel)
              </label>
              <select
                id="novel-series-select"
                value={selectedNovelId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedNovelId(nextId);
                  const found = novels.find((n) => n.id === nextId);
                  if (found) {
                    setChapterNumber(
                      String(
                        (found.maxPublishedChapter ?? found.chapterCount ?? 0) +
                          1
                      )
                    );
                  }
                }}
                className="adm-select"
              >
                {novels.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title} ({n.chapterCount} chs)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="adm-label" htmlFor="novel-ch-num">
                  Chapter #
                </label>
                <input
                  id="novel-ch-num"
                  type="number"
                  step="0.1"
                  required
                  value={chapterNumber}
                  onChange={(e) => setChapterNumber(e.target.value)}
                  className="adm-input adm-tabular"
                />
              </div>
              <div>
                <label className="adm-label" htmlFor="novel-stage">
                  Release Stage
                </label>
                <select
                  id="novel-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as any)}
                  className="adm-select"
                >
                  <option value="qc">Draft (QC — Default)</option>
                  <option value="raw">Draft (Raw)</option>
                  <option value="published">Publish Immediately</option>
                </select>
              </div>
            </div>

            <div>
              <label className="adm-label" htmlFor="novel-ch-title">
                Chapter Title
              </label>
              <input
                id="novel-ch-title"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="e.g. Epilogue: First Nightmare"
                className="adm-input"
              />
            </div>

            <label className="flex items-center gap-2 text-[13px] text-[var(--adm-text-secondary)]">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
              />
              <span>Replace existing chapter &amp; snapshot revision</span>
            </label>

            {activeNovel ? (
              <div className="pt-2 border-t border-[var(--adm-border-subtle)] flex items-center justify-between text-[13px]">
                <Link
                  href={adminHref(`/admin/series/${activeNovel.id}`, hostname)}
                  className="text-[var(--adm-accent)] hover:underline"
                >
                  Series Workspace →
                </Link>
                <a
                  href={publicReaderHref(`/title/${activeNovel.slug}`, hostname)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--adm-text-secondary)] hover:text-[var(--adm-text-primary)]"
                >
                  Public Page ↗
                </a>
              </div>
            ) : null}
          </div>

          <div className="adm-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="adm-subsection-title">Chapter Prose Editor</h2>
                <p className="adm-meta adm-tabular">
                  {wordCount.toLocaleString()} words · ~{estMinutes} min read ·{" "}
                  {prose.length.toLocaleString()} chars
                </p>
              </div>
              <label className="adm-btn adm-btn-secondary adm-btn-sm cursor-pointer">
                <FileUp className="h-3.5 w-3.5" />
                Import .DOCX / .MD / .TXT
                <input
                  type="file"
                  accept=".docx,.md,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleDocxUpload(f);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
            </div>

            <textarea
              rows={18}
              value={prose}
              onChange={(e) => setProse(e.target.value)}
              placeholder="Write or import chapter prose here. Paragraph breaks are preserved cleanly in the public Novel Reader…"
              className="adm-textarea font-sans leading-relaxed"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="adm-btn adm-btn-primary"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : stage === "published" ? (
                  <Send className="h-4 w-4" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {stage === "published"
                  ? "Publish Novel Chapter"
                  : "Save Draft Chapter"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
