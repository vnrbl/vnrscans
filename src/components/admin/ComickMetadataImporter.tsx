"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  Globe,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { revalidateCatalog, seriesCacheTags } from "@/lib/catalog-revalidate";
import type { MetadataProviderSource } from "@/lib/series-metadata-import";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface ComickMetadataImporterProps {
  seriesId?: string;
  seriesTitle?: string;
  slug?: string;
  /** When true, applies directly to Supabase `series`, `series_genres`, and `series_tags` */
  directSaveToDb?: boolean;
  onMetadataImported?: (metadata: {
    title: string;
    description: string;
    alternativeTitles: string;
    author: string;
    artist: string;
    genres: string[];
    tags: string[];
    type: "manhwa" | "manhua" | "manga" | "novel";
    status: "ongoing" | "completed" | "hiatus";
    releaseYear: number | null;
  }) => void;
  onApplied?: () => void;
}

interface CandidateItem {
  atsuId: string | null;
  comickHid: string | null;
  comickSlug: string | null;
  anilistId?: number | null;
  mangabakaId?: number | null;
  title: string;
  englishTitle: string | null;
  otherNames: string[];
  authors: string[];
  type: "manhwa" | "manhua" | "manga" | "novel";
  status: "ongoing" | "completed" | "hiatus";
  releaseYear: number | null;
  synopsisPreview: string;
  sources: MetadataProviderSource[];
}

interface FullExtractedMeta {
  atsuId: string | null;
  comickHid: string | null;
  comickSlug: string | null;
  anilistId?: number | null;
  malId?: number | null;
  mangabakaId?: number | null;
  trackerLinks?: Record<string, string>;
  coverGalleryUrls?: string[];
  anime?: { exists: boolean; start?: string | null; end?: string | null } | null;
  totalChapters?: number | null;
  finalVolume?: number | null;
  publisher?: string | null;
  originalLanguage?: string | null;
  title: string;
  alternativeTitles: string;
  altTitlesList: string[];
  description: string;
  author: string;
  artist: string;
  genres: string[];
  tags: string[];
  type: "manhwa" | "manhua" | "manga" | "novel";
  status: "ongoing" | "completed" | "hiatus";
  releaseYear: number | null;
  sources: MetadataProviderSource[];
}

export function ComickMetadataImporter({
  seriesId,
  seriesTitle,
  slug,
  directSaveToDb = false,
  onMetadataImported,
  onApplied,
}: ComickMetadataImporterProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const [query, setQuery] = useState(seriesTitle || "");
  const [searching, setSearching] = useState(false);
  const [loadingDetailsKey, setLoadingDetailsKey] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [preview, setPreview] = useState<FullExtractedMeta | null>(null);

  const [importSynopsis, setImportSynopsis] = useState(true);
  const [importAuthorArtist, setImportAuthorArtist] = useState(true);
  const [importAlternativeTitles, setImportAlternativeTitles] = useState(true);
  const [importGenresAndTags, setImportGenresAndTags] = useState(true);
  const [importStatusAndYear, setImportStatusAndYear] = useState(true);
  const [importOriginType, setImportOriginType] = useState(true);
  const [importTrackers, setImportTrackers] = useState(true);
  const [importVolumeCovers, setImportVolumeCovers] = useState(true);
  const [replaceTaxonomy, setReplaceTaxonomy] = useState(false);

  const getAccessToken = async (): Promise<string> => {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error("Sign in with an Admin or Uploader account first.");
    return token;
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      toast.info("Enter a series title or paste an atsu.moe / comick.dev / anilist.co URL");
      return;
    }
    try {
      setSearching(true);
      setPreview(null);
      const token = await getAccessToken();
      const res = await fetch("/api/admin/import-metadata", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "search", query: trimmed }),
      });
      const json = (await res.json()) as any;
      if (!res.ok) throw new Error(json?.error || "Search failed");
      const items: CandidateItem[] = json?.items || [];
      setCandidates(items);
      if (items.length === 0) {
        toast.info("No matches found on atsu.moe, comick.dev, or AniList for that query.");
      } else if (items.length === 1) {
        await handleSelectCandidate(items[0]);
      }
    } catch (err: any) {
      toast.error(err?.message || "Metadata search failed");
    } finally {
      setSearching(false);
    }
  };

  const candidateKeyOf = (item: CandidateItem) =>
    item.atsuId ||
    item.comickHid ||
    (item.mangabakaId ? `mb-${item.mangabakaId}` : "") ||
    (item.anilistId ? `ani-${item.anilistId}` : item.title);

  const enrichViaBrowserAnilist = async (
    base: FullExtractedMeta
  ): Promise<FullExtractedMeta> => {
    if (base.sources.includes("anilist.co") && base.author) return base;
    try {
      const hasId = Boolean(base.anilistId && base.anilistId > 0);
      const gqlQuery = hasId
        ? `query ($id: Int) { Media(id: $id, type: MANGA) { id title { romaji english native } synonyms genres tags { name rank isMediaSpoiler isGeneralSpoiler } staff(perPage: 16) { edges { role node { name { full } } } } } }`
        : `query ($search: String) { Media(search: $search, type: MANGA, sort: [SEARCH_MATCH, POPULARITY_DESC]) { id title { romaji english native } synonyms genres tags { name rank isMediaSpoiler isGeneralSpoiler } staff(perPage: 16) { edges { role node { name { full } } } } } }`;
      const variables = hasId ? { id: base.anilistId } : { search: base.title };
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: gqlQuery, variables }),
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return base;
      const json = (await res.json()) as any;
      const media = json?.data?.Media;
      if (!media) return base;

      // Verify title similarity when falling back to search
      if (!hasId) {
        const norm = (s: string) =>
          s.toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, "");
        const target = norm(base.title);
        const cands = [
          media.title?.english,
          media.title?.romaji,
          media.title?.native,
          ...(Array.isArray(media.synonyms) ? media.synonyms : []),
        ]
          .map((v: any) => norm(String(v || "")))
          .filter(Boolean);
        if (!cands.some((c: string) => c === target || (target.length >= 6 && (c.includes(target) || target.includes(c))))) {
          return base;
        }
      }

      const excludedRoleRe =
        /\b(translator|translation|lettering|letterer|touch-up|touchup|editing|editor|assistant|localization|proofread|logo|design|publisher|producer)\b/i;
      const writers: string[] = [];
      const artists: string[] = [];
      for (const edge of Array.isArray(media.staff?.edges) ? media.staff.edges : []) {
        const role = String(edge?.role || "").trim();
        const name = String(edge?.node?.name?.full || "").trim();
        if (!name || !role || excludedRoleRe.test(role)) continue;
        if (/\b(story|original creator|original story|author|writer|script)\b/i.test(role)) {
          if (!writers.some((w) => w.toLowerCase() === name.toLowerCase())) writers.push(name);
        }
        if (/\b(art|artist|illustration|illustrator)\b/i.test(role)) {
          if (!artists.some((a) => a.toLowerCase() === name.toLowerCase())) artists.push(name);
        }
      }

      const genreSet = new Map<string, string>();
      for (const g of [...base.genres, ...(Array.isArray(media.genres) ? media.genres : [])]) {
        const clean = String(g || "").trim();
        if (clean && !genreSet.has(clean.toLowerCase())) genreSet.set(clean.toLowerCase(), clean);
      }

      const aliasMap: Record<string, string> = {
        "super power": "Superpowers",
        "super powers": "Superpowers",
        dungeon: "Dungeons",
        necromancy: "Necromancer",
        "web comic": "Webtoon",
        "video game": "Game Elements",
        "video games": "Game Elements",
        "level system": "System",
      };
      const tagSet = new Map<string, string>();
      for (const t of base.tags) {
        const clean = String(t || "").trim();
        if (clean && !genreSet.has(clean.toLowerCase())) tagSet.set(clean.toLowerCase(), clean);
      }
      const aniTags = (Array.isArray(media.tags) ? media.tags : [])
        .filter((t: any) => t && !t.isMediaSpoiler && !t.isGeneralSpoiler && (t.rank ?? 50) >= 45)
        .sort((a: any, b: any) => Number(b?.rank ?? 0) - Number(a?.rank ?? 0));
      for (const t of aniTags) {
        const raw = String(t?.name || "").trim();
        if (!raw) continue;
        const mapped = aliasMap[raw.toLowerCase()] || raw;
        const k = mapped.toLowerCase();
        if (!genreSet.has(k) && !tagSet.has(k) && tagSet.size < 24) {
          tagSet.set(k, mapped);
        }
      }

      const altSet = new Set<string>(base.altTitlesList);
      for (const cand of [
        media.title?.english,
        media.title?.romaji,
        media.title?.native,
        ...(Array.isArray(media.synonyms) ? media.synonyms : []),
      ]) {
        const clean = String(cand || "").trim();
        if (clean && clean.toLowerCase() !== base.title.toLowerCase()) altSet.add(clean);
      }
      const mergedAlts = Array.from(altSet);
      const mergedSources: MetadataProviderSource[] = base.sources.includes("anilist.co")
        ? base.sources
        : [...base.sources, "anilist.co"];

      return {
        ...base,
        anilistId: Number(media.id) || base.anilistId || null,
        author: base.author || writers.join(", ") || artists.join(", "),
        artist: base.artist || artists.join(", ") || writers.join(", "),
        genres: Array.from(genreSet.values()),
        tags: Array.from(tagSet.values()),
        altTitlesList: mergedAlts,
        alternativeTitles: mergedAlts.join(" | "),
        sources: mergedSources,
      };
    } catch {
      return base;
    }
  };

  const handleSelectCandidate = async (item: CandidateItem) => {
    const key = candidateKeyOf(item);
    try {
      setLoadingDetailsKey(key);
      const token = await getAccessToken();
      const res = await fetch("/api/admin/import-metadata", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "details",
          atsuId: item.atsuId,
          comickHid: item.comickHid,
          comickSlug: item.comickSlug,
          anilistId: item.anilistId ?? null,
          mangabakaId: item.mangabakaId ?? null,
          title: item.title,
          releaseYear: item.releaseYear,
        }),
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json?.metadata) {
        throw new Error(json?.error || "Could not load full metadata");
      }
      const enriched = await enrichViaBrowserAnilist(json.metadata as FullExtractedMeta);
      setPreview(enriched);
    } catch (err: any) {
      toast.error(err?.message || "Failed to fetch full metadata");
    } finally {
      setLoadingDetailsKey(null);
    }
  };

  const handleApply = async () => {
    if (!preview) return;

    if (onMetadataImported) {
      onMetadataImported({
        title: preview.title,
        description: importSynopsis ? preview.description : "",
        alternativeTitles: importAlternativeTitles ? preview.alternativeTitles : "",
        author: importAuthorArtist ? preview.author : "",
        artist: importAuthorArtist ? preview.artist : "",
        genres: importGenresAndTags ? preview.genres : [],
        tags: importGenresAndTags ? preview.tags : [],
        type: preview.type,
        status: preview.status,
        releaseYear: importStatusAndYear ? preview.releaseYear : null,
      });
    }

    if (directSaveToDb && seriesId) {
      try {
        setApplying(true);
        const token = await getAccessToken();
        const res = await fetch("/api/admin/import-metadata", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "apply",
            seriesId,
            metadata: {
              atsuId: preview.atsuId,
              comickHid: preview.comickHid,
              comickSlug: preview.comickSlug,
              anilistId: preview.anilistId ?? null,
              malId: preview.malId ?? null,
              mangabakaId: preview.mangabakaId ?? null,
              trackerLinks: preview.trackerLinks,
              coverGalleryUrls: preview.coverGalleryUrls,
              anime: preview.anime ?? null,
              totalChapters: preview.totalChapters ?? null,
              finalVolume: preview.finalVolume ?? null,
              publisher: preview.publisher ?? null,
              originalLanguage: preview.originalLanguage ?? null,
              title: preview.title,
              alternativeTitles: preview.alternativeTitles,
              description: preview.description,
              author: preview.author,
              artist: preview.artist,
              genres: preview.genres,
              tags: preview.tags,
              type: preview.type,
              status: preview.status,
              releaseYear: preview.releaseYear,
            },
            selection: {
              importSynopsis,
              importAuthorArtist,
              importAlternativeTitles,
              importGenresAndTags,
              importStatusAndYear,
              importOriginType,
              importTrackers,
              importVolumeCovers,
              replaceTaxonomy,
            },
          }),
        });
        const json = (await res.json()) as any;
        if (!res.ok) throw new Error(json?.error || "Failed to save imported metadata");

        void revalidateCatalog(seriesCacheTags(slug));
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["series", "detail", slug] }),
          qc.invalidateQueries({ queryKey: ["series"] }),
          qc.invalidateQueries({ queryKey: ["browse-manhwa"] }),
          qc.invalidateQueries({ queryKey: ["genres"] }),
          qc.invalidateQueries({ queryKey: ["tags"] }),
        ]);
        router.refresh();

        const gCount = Number(json.genresLinked ?? 0);
        const tCount = Number(json.tagsLinked ?? 0);
        toast.success(
          importGenresAndTags
            ? `Imported metadata (${gCount} genres, ${tCount} tags linked)`
            : "Imported series metadata"
        );
        onApplied?.();
      } catch (err: any) {
        toast.error(err?.message || "Failed to apply metadata");
      } finally {
        setApplying(false);
      }
      return;
    }

    toast.success("Metadata filled into editor — click Save Changes to publish");
    onApplied?.();
  };

  return (
    <div data-no-snow className="space-y-3.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (e.nativeEvent.isComposing || (e as any).keyCode === 229) return;
                void handleSearch();
              }
            }}
            placeholder="Title or paste mangabaka.org/..., atsu.moe/..., comick.dev/..., or anilist.co/..."
            className="h-9 pl-9 text-xs bg-[var(--surface-2)] border-[var(--border)]"
          />
        </div>
        <Button
          type="button"
          size="sm"
          disabled={searching}
          onClick={() => void handleSearch()}
          className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
        >
          {searching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Globe className="h-3.5 w-3.5" />
          )}
          <span>Search</span>
        </Button>
      </div>

      {/* Candidate List */}
      {!preview && candidates.length > 0 && (
        <div className="max-h-60 overflow-y-auto space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2">
          {candidates.map((item, idx) => {
            const cKey = candidateKeyOf(item);
            const key = `${cKey}-${idx}`;
            const isLoading = loadingDetailsKey === cKey;
            return (
              <button
                key={key}
                type="button"
                disabled={Boolean(loadingDetailsKey)}
                onClick={() => void handleSelectCandidate(item)}
                className="flex w-full items-start justify-between gap-3 rounded-lg border border-transparent hover:border-[var(--accent-border)] hover:bg-[var(--surface-2)] p-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeriesOriginFlag
                      type={item.type}
                      alternativeTitles={item.otherNames.join(" | ")}
                      size="xs"
                    />
                    <span className="text-xs font-semibold text-foreground truncate">
                      {item.title}
                    </span>
                    {item.releaseYear && (
                      <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                        ({item.releaseYear})
                      </span>
                    )}
                    {item.sources.map((src) => (
                      <span
                        key={src}
                        className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
                      >
                        {src}
                      </span>
                    ))}
                  </div>
                  {item.otherNames.length > 0 && (
                    <p className="text-[11px] text-muted-foreground line-clamp-1">
                      {item.otherNames.slice(0, 4).join(" · ")}
                    </p>
                  )}
                  {item.synopsisPreview && (
                    <p className="text-[11px] text-muted-foreground/85 line-clamp-2">
                      {item.synopsisPreview}
                    </p>
                  )}
                </div>

                <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-medium text-foreground">
                  {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : "Preview"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Rich Extracted Metadata Preview */}
      {preview && (
        <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--surface-1)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <SeriesOriginFlag
                type={preview.type}
                alternativeTitles={preview.alternativeTitles}
                size="sm"
              />
              <span className="text-xs sm:text-sm font-bold text-foreground truncate">
                {preview.title}
              </span>
              {preview.sources.map((src) => (
                <span
                  key={src}
                  className="rounded border border-emerald-500/35 bg-emerald-950/30 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300"
                >
                  {src}
                </span>
              ))}
            </div>

            {candidates.length > 1 && (
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                ← Other matches ({candidates.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-2.5 space-y-0.5">
              <div className="text-[10px] font-mono uppercase text-muted-foreground">Author</div>
              <div className="font-medium text-foreground">{preview.author || "—"}</div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-2.5 space-y-0.5">
              <div className="text-[10px] font-mono uppercase text-muted-foreground">Artist</div>
              <div className="font-medium text-foreground">{preview.artist || "—"}</div>
            </div>
          </div>

          {(Object.keys(preview.trackerLinks || {}).length > 0 ||
            preview.anime?.exists ||
            preview.totalChapters ||
            (preview.coverGalleryUrls && preview.coverGalleryUrls.length > 0)) && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 px-2.5 py-2 text-[11px]">
              {Object.keys(preview.trackerLinks || {}).length > 0 && (
                <span className="rounded border border-teal-500/35 bg-teal-950/30 px-2 py-0.5 font-mono text-teal-200 tabular-nums">
                  {Object.keys(preview.trackerLinks || {}).length} direct tracker deep-links
                </span>
              )}
              {preview.totalChapters && (
                <span className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-muted-foreground tabular-nums">
                  {preview.totalChapters} total chs{preview.finalVolume ? ` · ${preview.finalVolume} vols` : ""}
                </span>
              )}
              {preview.anime?.exists && (
                <span className="rounded border border-sky-500/35 bg-sky-950/30 px-2 py-0.5 font-mono text-sky-200">
                  Anime{preview.anime.end ? `: ends ${preview.anime.end}` : " adapted"}
                </span>
              )}
              {preview.coverGalleryUrls && preview.coverGalleryUrls.length > 0 && (
                <span className="rounded border border-amber-500/35 bg-amber-950/30 px-2 py-0.5 font-mono text-amber-200 tabular-nums">
                  {preview.coverGalleryUrls.length} volume covers
                </span>
              )}
            </div>
          )}

          {preview.altTitlesList.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-mono uppercase text-muted-foreground">
                Other Language Names ({preview.altTitlesList.length})
              </div>
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {preview.altTitlesList.map((alt, i) => (
                  <span
                    key={`${alt}-${i}`}
                    className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {alt}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase text-muted-foreground">
              Genres ({preview.genres.length}) &amp; Tags ({preview.tags.length})
            </div>
            {preview.genres.length > 0 || preview.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                {preview.genres.map((g) => (
                  <span
                    key={`g-${g}`}
                    className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-foreground"
                  >
                    {g}
                  </span>
                ))}
                {preview.tags.slice(0, 24).map((t) => (
                  <span
                    key={`t-${t}`}
                    className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {t}
                  </span>
                ))}
                {preview.tags.length > 24 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground">
                    +{preview.tags.length - 24} more
                  </span>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                No genres or tags reported by external sources for this entry.
              </p>
            )}
          </div>

          {preview.description && (
            <div className="space-y-1">
              <div className="text-[10px] font-mono uppercase text-muted-foreground">Synopsis</div>
              <p className="max-h-28 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 p-2.5 text-xs text-muted-foreground whitespace-pre-line leading-relaxed">
                {preview.description}
              </p>
            </div>
          )}

          {/* Field Selection Checkboxes */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importSynopsis}
                onCheckedChange={(c) => setImportSynopsis(Boolean(c))}
              />
              <span>Synopsis</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importAuthorArtist}
                onCheckedChange={(c) => setImportAuthorArtist(Boolean(c))}
              />
              <span>Author &amp; Artist</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importAlternativeTitles}
                onCheckedChange={(c) => setImportAlternativeTitles(Boolean(c))}
              />
              <span>Other Lang Names</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importGenresAndTags}
                onCheckedChange={(c) => setImportGenresAndTags(Boolean(c))}
              />
              <span>Genres &amp; Tags</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importStatusAndYear}
                onCheckedChange={(c) => setImportStatusAndYear(Boolean(c))}
              />
              <span>Status &amp; Year</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importOriginType}
                onCheckedChange={(c) => setImportOriginType(Boolean(c))}
              />
              <span>Origin Flag</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={importTrackers}
                onCheckedChange={(c) => setImportTrackers(Boolean(c))}
              />
              <span>Tracker Deep Links</span>
            </label>
            {directSaveToDb && (preview.coverGalleryUrls?.length ?? 0) > 0 && (
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <Checkbox
                  checked={importVolumeCovers}
                  onCheckedChange={(c) => setImportVolumeCovers(Boolean(c))}
                />
                <span>Volume Covers ({preview.coverGalleryUrls?.length})</span>
              </label>
            )}
          </div>

          {directSaveToDb && importGenresAndTags && (
            <label className="flex items-center gap-2 pt-0.5 text-[11px] text-muted-foreground cursor-pointer select-none">
              <Checkbox
                checked={replaceTaxonomy}
                onCheckedChange={(c) => setReplaceTaxonomy(Boolean(c))}
              />
              <span>Replace existing genres/tags instead of merging</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={applying}
              onClick={() => void handleApply()}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer"
            >
              {applying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{directSaveToDb ? "Apply Metadata to Series" : "Fill into Editor"}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SeriesMetadataImportDialog({
  seriesId,
  seriesTitle,
  slug,
  triggerClassName,
  onApplied,
}: {
  seriesId: string;
  seriesTitle: string;
  slug: string;
  triggerClassName?: string;
  onApplied?: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          title="Import metadata from atsu.moe, comick.dev, or AniList"
          className={
            triggerClassName ||
            "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-[var(--surface-2)] px-3 text-xs font-semibold text-foreground transition-colors cursor-pointer"
          }
        >
          <Download className="h-3.5 w-3.5 text-primary" />
          <span>Import Metadata</span>
        </button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-1.25rem)] sm:max-w-2xl max-h-[90dvh] overflow-y-auto border border-[var(--border)] bg-[var(--surface-1)] p-5 text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Sparkles className="h-4 w-4 text-primary" />
            <span>Import Series Metadata (MangaBaka, atsu.moe, Comick &amp; AniList)</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Search by title or paste a <code className="font-mono">mangabaka.org/...</code>,{" "}
            <code className="font-mono">atsu.moe/manga/...</code>,{" "}
            <code className="font-mono">comick.dev/comic/...</code>, or{" "}
            <code className="font-mono">anilist.co/manga/...</code> link to import genres, tags,
            synopsis, creators, 8+ direct tracker links, and volume covers.
          </DialogDescription>
        </DialogHeader>

        <div className="pt-2">
          <ComickMetadataImporter
            seriesId={seriesId}
            seriesTitle={seriesTitle}
            slug={slug}
            directSaveToDb
            onApplied={() => {
              setOpen(false);
              onApplied?.();
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
