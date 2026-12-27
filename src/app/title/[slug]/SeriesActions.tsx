"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Focus,
  Gauge,
  Heart,
  Images,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { LiveSeriesEditor } from "@/components/admin/LiveSeriesEditor";
import { ExternalTrackerLogos } from "@/components/series/ExternalTrackerLogos";
import { SeriesFollowersStack } from "@/components/series/SeriesFollowersStack";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { uploadMediaFile } from "@/lib/media-upload";
import { revalidateCatalog, seriesCacheTags } from "@/lib/catalog-revalidate";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { XP_AMOUNTS } from "@/lib/xp";
import { clearLocalSeriesReadingPosition } from "@/lib/reading-position";
import {
  LIBRARY_NOTIFY_LABELS,
  normalizeNotifyMode,
  normalizeShelfStatus,
  readGuestShelvesMap,
  upsertGuestShelfEntry,
  type LibraryNotifyMode,
  type LibraryShelfStatus,
} from "@/lib/personal-library";

const isVideoUrl = (url: string) => {
  if (!url) return false;
  const cleanUrl = url.toLowerCase().split("?")[0];
  return cleanUrl.endsWith(".mp4");
};

export interface SeriesActionsProps {
  slug: string;
  seriesId: string;
  coverUrl: string | null;
  title: string;
  alternativeTitles?: string | null;
  seriesType?: string | null;
  seriesStatus?: string | null;
  releaseYear?: number | string | null;
  authorName?: string | null;
  seriesRank?: number | null;
  ratingAverage?: number | null;
  ratingsCount?: number;
  followersCount?: number;
  viewCount?: number | null;
  uniqueChapterCount?: number;
  earliestChapterNumber?: number | null;
  seriesRecord?: any;
  readChapterSlug: string | undefined;
  readChapterHref?: string;
  readButtonText: string;
  resumeSubtitle?: string | null;
  readChapterNumber?: number | null;
  latestChapterSlug?: string;
  latestChapterNumber?: number | null;
  hasChapters: boolean;
  onJumpToMoments?: () => void;
}

export const SeriesActions = React.memo(function SeriesActions({
  slug,
  seriesId,
  coverUrl,
  title,
  alternativeTitles,
  seriesType,
  seriesStatus,
  releaseYear,
  authorName,
  seriesRank,
  ratingAverage,
  ratingsCount = 0,
  followersCount = 0,
  viewCount = 0,
  uniqueChapterCount = 0,
  seriesRecord,
  readChapterSlug,
  readChapterHref,
  readButtonText,
  resumeSubtitle = null,
  readChapterNumber = null,
  latestChapterSlug,
  latestChapterNumber = null,
  hasChapters,
  onJumpToMoments,
}: SeriesActionsProps) {
  const { user } = useAuth();
  const { isAdmin, isMod, isUploader } = useIsAdmin();
  const canManageCovers = isAdmin || isMod || isUploader;
  const qc = useQueryClient();

  const [activeCoverIdx, setActiveCoverIdx] = React.useState(0);
  const [isGalleryOpen, setIsGalleryOpen] = React.useState(false);
  const [galleryIdx, setGalleryIdx] = React.useState(0);
  const [activeView, setActiveView] = React.useState<"grid" | "lightbox">("grid");
  const [newCoverUrlInput, setNewCoverUrlInput] = React.useState("");
  const [showUrlAddBar, setShowUrlAddBar] = React.useState(false);
  const [isUploadingCover, setIsUploadingCover] = React.useState(false);
  const coverFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [localBookmarkStatus, setLocalBookmarkStatus] = React.useState<string>("none");
  const [localNotifyMode, setLocalNotifyMode] = React.useState<LibraryNotifyMode>("all");
  const [hasLocalHistory, setHasLocalHistory] = React.useState(false);

  // Direct typeable numeric score input (0–10, zero dropdowns or number lists)
  const scoreInputId = React.useId();
  const [rateDraft, setRateDraft] = React.useState<string>("");
  const [rateDirty, setRateDirty] = React.useState(false);

  React.useEffect(() => {
    try {
      const guestEntry = readGuestShelvesMap()[seriesId];
      const bm = guestEntry?.shelfStatus || normalizeShelfStatus(localStorage.getItem(`mommyscans_bookmark_${slug}`));
      setLocalBookmarkStatus(user ? "none" : bm || "none");
      setLocalNotifyMode(guestEntry?.notifyMode || "all");
      const last = localStorage.getItem(`vnr-last-read-${user?.id ?? "guest"}:${slug}`);
      const readList = user ? null : localStorage.getItem(`mommyscans_read_chapters_${seriesId}`);
      setHasLocalHistory(Boolean(last || (readList && readList !== "[]")));
    } catch {}
  }, [slug, seriesId, user]);

  const handleClearHistory = async () => {
    try {
      clearLocalSeriesReadingPosition(slug, user?.id ?? "guest");
      if (!user) {
        localStorage.removeItem(`mommyscans_read_chapters_${seriesId}`);
      } else {
        const { error } = await supabase
          .from("reading_history")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", seriesId);
        if (error) throw error;
        void qc.invalidateQueries({ queryKey: ["reading-history", slug, user.id] });
        void qc.invalidateQueries({ queryKey: ["unified-personal-library"] });
        void qc.invalidateQueries({ queryKey: ["home-reading-history"] });
      }
      setHasLocalHistory(false);
      toast.success("Resume position cleared for this series");
    } catch (err: any) {
      toast.error(err?.message || "Could not clear reading history");
    }
  };

  const toDbReadingStatus = (val?: string): LibraryShelfStatus => {
    return normalizeShelfStatus(val) ?? "plan_to_read";
  };

  const handleLocalBookmarkChange = (val: string) => {
    const normalized = val === "none" ? "none" : toDbReadingStatus(val);
    setLocalBookmarkStatus(normalized);
    if (!user) {
      upsertGuestShelfEntry({
        seriesId,
        slug,
        shelfStatus: normalized === "none" ? null : normalized,
      });
    } else {
      if (normalized === "none") {
        if (isFollowing.data) {
          toggleFollow.mutate(undefined);
        }
        return;
      }
      setStatus.mutate(normalized);
      return;
    }
    const labelMap: Record<string, string> = {
      none: "Removed from shelf",
      reading: "Moved to Reading",
      on_hold: "Moved to On Hold",
      plan_to_read: "Moved to Plan to Read",
      completed: "Moved to Completed",
      dropped: "Moved to Dropped",
    };
    toast.success(labelMap[normalized] || "Shelf updated");
  };

  // Fetch all cover images from series_covers
  const chapterCoversQuery = useQuery({
    queryKey: ["series", "covers", seriesId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("series_covers")
        .select("image_url")
        .eq("series_id", seriesId)
        .order("position", { ascending: true });
      if (error) throw error;
      return (data || []).map((row: any) => row.image_url as string);
    },
    staleTime: 1000 * 60 * 2,
  });

  // Primary cover (coverUrl from series.cover_url) is ALWAYS index 0
  const allCovers = React.useMemo(() => {
    const list: string[] = [];
    if (coverUrl) list.push(coverUrl);
    (chapterCoversQuery.data || []).forEach((img: string) => {
      if (img && !list.includes(img)) {
        list.push(img);
      }
    });
    return list;
  }, [coverUrl, chapterCoversQuery.data]);

  // Keep activeCoverIdx pointing at index 0 (Primary Cover) whenever primary cover changes
  React.useEffect(() => {
    setActiveCoverIdx(0);
  }, [coverUrl]);

  React.useEffect(() => {
    if (!isGalleryOpen || activeView !== "lightbox" || allCovers.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setGalleryIdx((prev) => (prev - 1 + allCovers.length) % allCovers.length);
      } else if (e.key === "ArrowRight") {
        setGalleryIdx((prev) => (prev + 1) % allCovers.length);
      } else if (e.key === "Escape") {
        setActiveView("grid");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isGalleryOpen, activeView, allCovers.length]);

  // Admin / Uploader: Set Primary Cover in Supabase (persists globally for all visitors)
  const setPrimaryCoverMutation = useMutation({
    mutationFn: async (selectedUrl: string) => {
      if (!user || !canManageCovers) throw new Error("Admin or Uploader permission required");

      const existingRows = chapterCoversQuery.data || [];
      let nextPos = existingRows.length;

      // Preserve old primary cover in series_covers if it wasn't recorded there yet
      if (coverUrl && !existingRows.includes(coverUrl)) {
        await supabase.from("series_covers").insert({
          series_id: seriesId,
          image_url: coverUrl,
          position: nextPos++,
        });
      }
      // Ensure selected cover is also recorded in series_covers
      if (!existingRows.includes(selectedUrl) && selectedUrl !== coverUrl) {
        await supabase.from("series_covers").insert({
          series_id: seriesId,
          image_url: selectedUrl,
          position: 0,
        });
      }

      const { error } = await supabase
        .from("series")
        .update({ cover_url: selectedUrl, updated_at: new Date().toISOString() })
        .eq("id", seriesId);
      if (error) throw error;
      return selectedUrl;
    },
    onSuccess: (selectedUrl) => {
      qc.setQueryData(["series", "detail", slug], (old: any) =>
        old ? { ...old, cover_url: selectedUrl } : old
      );
      void revalidateCatalog(seriesCacheTags(slug));
      qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
      qc.invalidateQueries({ queryKey: ["series", "covers", seriesId] });
      qc.invalidateQueries({ queryKey: ["series"] });
      setActiveCoverIdx(0);
      toast.success("Primary series cover updated for all readers");
    },
    onError: (err: any) => {
      toast.error(`Could not set primary cover: ${err.message}`);
    },
  });

  // Admin / Uploader: Add a new cover (file upload or URL) to series_covers
  const addCoverToGallery = async (urlToAdd: string, makePrimary = false) => {
    const clean = urlToAdd.trim();
    if (!clean) return;
    if (!user || !canManageCovers) {
      toast.error("Admin or Uploader permission required");
      return;
    }
    try {
      const existing = chapterCoversQuery.data || [];
      if (!existing.includes(clean)) {
        const { error } = await supabase.from("series_covers").insert({
          series_id: seriesId,
          image_url: clean,
          position: existing.length,
        });
        if (error) throw error;
      }
      if (makePrimary || !coverUrl) {
        await setPrimaryCoverMutation.mutateAsync(clean);
      } else {
        void revalidateCatalog(seriesCacheTags(slug));
        qc.invalidateQueries({ queryKey: ["series", "covers", seriesId] });
        toast.success("Cover added to gallery");
      }
      setNewCoverUrlInput("");
      setShowUrlAddBar(false);
    } catch (err: any) {
      toast.error(`Failed to add cover: ${err?.message || "Unknown error"}`);
    }
  };

  const handleUploadCoverFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      setIsUploadingCover(true);
      const { url } = await uploadMediaFile(file, { prefix: "covers" });
      await addCoverToGallery(url, !coverUrl);
    } catch (err: any) {
      toast.error(err?.message || "Cover upload failed");
    } finally {
      setIsUploadingCover(false);
      if (coverFileInputRef.current) coverFileInputRef.current.value = "";
    }
  };

  // Delete Cover Mutation (Admin / Uploader)
  const deleteCoverMutation = useMutation({
    mutationFn: async (urlToDelete: string) => {
      if (!user || !canManageCovers) throw new Error("Unauthorized");
      const { error: deleteErr } = await supabase
        .from("series_covers")
        .delete()
        .eq("series_id", seriesId)
        .eq("image_url", urlToDelete);
      if (deleteErr) throw deleteErr;

      if (coverUrl === urlToDelete) {
        const remainingCovers = allCovers.filter((c) => c !== urlToDelete);
        const nextCover = remainingCovers.length > 0 ? remainingCovers[0] : null;
        const { error: updateErr } = await supabase
          .from("series")
          .update({ cover_url: nextCover })
          .eq("id", seriesId);
        if (updateErr) throw updateErr;
      }
    },
    onSuccess: (_, urlToDelete) => {
      toast.success("Cover removed from gallery");
      void revalidateCatalog(seriesCacheTags(slug));
      qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
      qc.invalidateQueries({ queryKey: ["series", "covers", seriesId] });
      qc.invalidateQueries({ queryKey: ["series"] });

      const nextCovers = allCovers.filter((c) => c !== urlToDelete);
      if (activeCoverIdx >= nextCovers.length) {
        setActiveCoverIdx(Math.max(0, nextCovers.length - 1));
      }
      if (galleryIdx >= nextCovers.length) {
        setGalleryIdx(Math.max(0, nextCovers.length - 1));
      }
    },
    onError: (err: any) => {
      toast.error(`Delete failed: ${err.message}`);
    },
  });

  const isFollowing = useQuery({
    queryKey: ["following", slug, user?.id],
    queryFn: async () => {
      if (!user) return false;
      const { data } = await supabase
        .from("user_library")
        .select("id")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .maybeSingle();
      return !!data;
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 2,
  });

  const libraryStatus = useQuery({
    queryKey: ["library-status", slug, user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("user_library")
        .select("reading_status")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .maybeSingle();
      return normalizeShelfStatus(data?.reading_status) ?? null;
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 2,
  });

  const notifyModeQ = useQuery({
    queryKey: ["library-notify", slug, user?.id],
    queryFn: async () => {
      if (!user) return localNotifyMode;
      const { data, error } = await (supabase.from("user_library") as any)
        .select("notify_mode")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .maybeSingle();
      if (error) return "all" as LibraryNotifyMode;
      return normalizeNotifyMode(data?.notify_mode);
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 2,
  });

  const myRating = useQuery({
    queryKey: ["rating", slug, user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("ratings")
        .select("rating")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .maybeSingle();
      return data?.rating ?? null;
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 2,
  });

  const isFavorited = useQuery({
    queryKey: ["is-favorited", seriesId, user?.id],
    queryFn: async () => {
      if (!user) {
        try {
          const favs = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
          return favs.includes(seriesId);
        } catch {
          return false;
        }
      }
      const { data, error } = await supabase
        .from("bookmarks")
        .select("id")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .maybeSingle();
      if (error) return false;
      return !!data;
    },
    staleTime: 1000 * 30,
  });

  const toggleFavorite = useMutation({
    mutationFn: async () => {
      if (!user) {
        try {
          const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
          const already = favs.includes(seriesId);
          const next = already ? favs.filter((id) => id !== seriesId) : [...favs, seriesId];
          localStorage.setItem("vnr_favorites", JSON.stringify(next));
          return { favorited: !already };
        } catch {
          throw new Error("Could not update favorites");
        }
      }

      if (isFavorited.data) {
        const { error } = await supabase
          .from("bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", seriesId);
        if (error) throw error;
        return { favorited: false };
      } else {
        const { error } = await supabase
          .from("bookmarks")
          .insert({ user_id: user.id, series_id: seriesId });
        if (error) throw error;
        return { favorited: true };
      }
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["is-favorited", seriesId, user?.id] });
      const previousValue = qc.getQueryData(["is-favorited", seriesId, user?.id]);
      qc.setQueryData(["is-favorited", seriesId, user?.id], (old: boolean | undefined) => !old);
      return { previousValue };
    },
    onSuccess: (res) => {
      if (res?.favorited) toast.success("Added to Favorites");
      else toast.info("Removed from Favorites");
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousValue !== undefined) {
        qc.setQueryData(["is-favorited", seriesId, user?.id], context.previousValue);
      }
      toast.error(err.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["is-favorited", seriesId] });
      qc.invalidateQueries({ queryKey: ["library", "favorites"] });
      qc.invalidateQueries({ queryKey: ["library", "all"] });
    },
  });

  const toggleFollow = useMutation({
    mutationFn: async (initialStatus?: LibraryShelfStatus) => {
      if (!user) throw new Error("Sign in to follow");
      if (isFollowing.data) {
        const { error } = await supabase
          .from("user_library")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", seriesId);
        if (error) throw error;
        return { wasFollowing: true };
      }
      const nextSt = initialStatus ?? "plan_to_read";
      const rpcRes = await (supabase.rpc as any)("upsert_library_entry", {
        _series_id: seriesId,
        _reading_status: nextSt,
        _notify_mode: "all",
        _mark_seen_chapter: null,
      });
      if (rpcRes.error) {
        const { error } = await (supabase.from("user_library") as any).upsert(
          {
            user_id: user.id,
            series_id: seriesId,
            reading_status: nextSt,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,series_id" }
        );
        if (error) throw error;
      }
      return { wasFollowing: false };
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["following", slug, user?.id] });
      await qc.cancelQueries({ queryKey: ["followers-count", slug] });
      const previousValue = qc.getQueryData<boolean>(["following", slug, user?.id]);
      const previousCount = qc.getQueryData<number>(["followers-count", slug]);
      const nextFollowing = !previousValue;
      qc.setQueryData(["following", slug, user?.id], nextFollowing);
      if (typeof previousCount === "number") {
        qc.setQueryData(
          ["followers-count", slug],
          Math.max(0, previousCount + (nextFollowing ? 1 : -1))
        );
      }
      return { previousValue, previousCount };
    },
    onSuccess: (result) => {
      if (result?.wasFollowing) toast.success("Unfollowed");
      else toast.success(`Following — +${XP_AMOUNTS.follow_series} Qi gathered`);
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousValue !== undefined) {
        qc.setQueryData(["following", slug, user?.id], context.previousValue);
      }
      if (context?.previousCount !== undefined) {
        qc.setQueryData(["followers-count", slug], context.previousCount);
      }
      toast.error(err.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["following", slug] });
      qc.invalidateQueries({ queryKey: ["library-status", slug] });
      qc.invalidateQueries({ queryKey: ["library"] });
      qc.invalidateQueries({ queryKey: ["followers-count", slug] });
      qc.invalidateQueries({ queryKey: ["series-followers", seriesId] });
      qc.invalidateQueries({ queryKey: ["series-live-stats", seriesId] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
      qc.invalidateQueries({ queryKey: ["xp-history"] });
    },
  });

  const rate = useMutation({
    mutationFn: async (rating: number | null) => {
      if (!user) throw new Error("Sign in to rate");
      if (rating === null) {
        const { error } = await supabase
          .from("ratings")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", seriesId);
        if (error) throw error;
        return null;
      }
      const clamped = Math.round(Math.max(0.5, Math.min(10, rating)) * 2) / 2;
      const { error } = await supabase
        .from("ratings")
        .upsert(
          { user_id: user.id, series_id: seriesId, rating: clamped },
          { onConflict: "user_id,series_id" } as any
        );
      if (error) throw error;
      return clamped;
    },
    onSuccess: (saved) => {
      setRateDirty(false);
      setRateDraft(saved === null ? "" : String(saved));
      qc.invalidateQueries({ queryKey: ["rating", slug] });
      qc.invalidateQueries({ queryKey: ["series-ratings-summary", seriesId] });
      qc.invalidateQueries({ queryKey: ["reader-verdict", seriesId] });
      qc.invalidateQueries({ queryKey: ["series-live-stats", seriesId] });
      qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["xp-history"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
      toast.success(saved === null ? "Rating removed" : `Rated ${saved}/10`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: async (status: LibraryShelfStatus) => {
      if (!user) throw new Error("Sign in to set status");
      const rpcRes = await (supabase.rpc as any)("upsert_library_entry", {
        _series_id: seriesId,
        _reading_status: status,
        _notify_mode: null,
        _mark_seen_chapter: null,
      });
      if (rpcRes.error) {
        const { error } = await (supabase.from("user_library") as any).upsert(
          {
            user_id: user.id,
            series_id: seriesId,
            reading_status: status,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,series_id" }
        );
        if (error) throw error;
      }
      return status;
    },
    onMutate: async (nextStatus) => {
      await qc.cancelQueries({ queryKey: ["library-status", slug, user?.id] });
      await qc.cancelQueries({ queryKey: ["following", slug, user?.id] });
      const prevStatus = qc.getQueryData(["library-status", slug, user?.id]);
      const prevFollowing = qc.getQueryData(["following", slug, user?.id]);
      qc.setQueryData(["library-status", slug, user?.id], nextStatus);
      qc.setQueryData(["following", slug, user?.id], true);
      return { prevStatus, prevFollowing };
    },
    onSuccess: (saved) => {
      const names: Record<LibraryShelfStatus, string> = {
        reading: "Reading",
        on_hold: "On Hold",
        plan_to_read: "Plan to Read",
        completed: "Completed",
        dropped: "Dropped",
      };
      toast.success(`Moved to ${names[saved]}`);
    },
    onError: (e: Error, _vars, ctx) => {
      if (ctx) {
        qc.setQueryData(["library-status", slug, user?.id], ctx.prevStatus);
        qc.setQueryData(["following", slug, user?.id], ctx.prevFollowing);
      }
      toast.error(`Could not update shelf (${e.message}) — rolled back`);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["library-status", slug] });
      qc.invalidateQueries({ queryKey: ["following", slug] });
      qc.invalidateQueries({ queryKey: ["library"] });
      qc.invalidateQueries({ queryKey: ["unified-personal-library"] });
    },
  });

  const setNotifyMode = useMutation({
    mutationFn: async (mode: LibraryNotifyMode) => {
      if (!user) {
        setLocalNotifyMode(mode);
        upsertGuestShelfEntry({ seriesId, slug, notifyMode: mode });
        return mode;
      }
      const rpcRes = await (supabase.rpc as any)("upsert_library_entry", {
        _series_id: seriesId,
        _reading_status: null,
        _notify_mode: mode,
        _mark_seen_chapter: null,
      });
      if (rpcRes.error) {
        const { error } = await (supabase.from("user_library") as any).upsert(
          {
            user_id: user.id,
            series_id: seriesId,
            notify_mode: mode,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,series_id" }
        );
        if (error) throw error;
      }
      return mode;
    },
    onMutate: async (mode) => {
      if (!user) return {};
      await qc.cancelQueries({ queryKey: ["library-notify", slug, user.id] });
      const prevMode = qc.getQueryData(["library-notify", slug, user.id]);
      qc.setQueryData(["library-notify", slug, user.id], mode);
      return { prevMode };
    },
    onSuccess: (mode) => {
      toast.success(`Release alerts: ${LIBRARY_NOTIFY_LABELS[mode]}`);
    },
    onError: (e: Error, _vars, ctx) => {
      if (user && ctx?.prevMode !== undefined) {
        qc.setQueryData(["library-notify", slug, user.id], ctx.prevMode);
      }
      toast.error(`Could not update release alerts (${e.message}) — rolled back`);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["library-notify", slug] });
      qc.invalidateQueries({ queryKey: ["following", slug] });
      qc.invalidateQueries({ queryKey: ["library-status", slug] });
      qc.invalidateQueries({ queryKey: ["unified-personal-library"] });
    },
  });

  const openCoversModal = () => {
    setActiveView("grid");
    setIsGalleryOpen(true);
  };

  React.useEffect(() => {
    if (!rateDirty) {
      setRateDraft(myRating.data != null ? String(Number(myRating.data)) : "");
    }
  }, [myRating.data, rateDirty]);

  const handleCommitRate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user) {
      toast.info("Sign in to score this series");
      return;
    }
    const trimmed = rateDraft.trim().replace(",", ".");
    if (!trimmed) {
      if (myRating.data != null) rate.mutate(null);
      else setRateDirty(false);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
      toast.error("Type a score between 0 and 10");
      return;
    }
    if (parsed === 0) {
      if (myRating.data != null) rate.mutate(null);
      else {
        setRateDraft("");
        setRateDirty(false);
      }
      return;
    }
    rate.mutate(parsed);
  };

  const safeCoverIdx = Math.max(0, Math.min(Math.max(0, allCovers.length - 1), activeCoverIdx));

  return (
    <aside className="w-full shrink-0 sm:mx-0 sm:sticky sm:top-20 sm:w-[220px] lg:w-[232px]">
      {/* Mobile (<sm): Poster + Title lockup side-by-side. Desktop (sm+): atsu.moe Cover Poster. */}
      <div className="grid grid-cols-[118px_minmax(0,1fr)] gap-3.5 items-center sm:block">
        <div className="space-y-1.5">
          <div
            onClick={() => {
              if (allCovers.length > 0 || canManageCovers) openCoversModal();
            }}
            className="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--surface-1)] shadow-xl transition-all duration-200 relative group cursor-pointer"
          >
            {allCovers.length > 0 ? (
              <div className="relative aspect-[2/3] w-full bg-black/60 overflow-hidden flex items-center justify-center">
                {isVideoUrl(allCovers[safeCoverIdx]) ? (
                  <video
                    src={allCovers[safeCoverIdx]}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="relative z-10 w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={allCovers[safeCoverIdx]}
                    alt={title}
                    fill
                    priority
                    unoptimized
                    sizes="(max-width: 640px) 132px, 232px"
                    className="relative z-10 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    referrerPolicy="no-referrer"
                  />
                )}

                {/* atsu.moe Top-Right Cover Count Badge (1/N) */}
                <span
                  data-no-snow
                  className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/15 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-white tabular-nums shadow"
                  title="See all covers"
                >
                  <Images className="h-3 w-3 opacity-85" />
                  <span>
                    {safeCoverIdx + 1}/{allCovers.length}
                  </span>
                </span>

                {/* Bottom Hover / Tap "See all covers" Overlay Pill */}
                <span className="absolute inset-x-2 bottom-2 z-20 hidden sm:flex items-center justify-center gap-1.5 rounded-lg bg-black/75 backdrop-blur-sm border border-white/15 py-1.5 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Images className="h-3.5 w-3.5" />
                  <span>See all covers</span>
                </span>

                {allCovers.length > 1 && (
                  <>
                    <button
                      type="button"
                      data-no-snow
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActiveCoverIdx((prev) => (prev - 1 + allCovers.length) % allCovers.length);
                      }}
                      className="absolute left-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/75 backdrop-blur border border-white/10 text-white hover:bg-black/90 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all z-20"
                      aria-label="Previous cover"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      data-no-snow
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActiveCoverIdx((prev) => (prev + 1) % allCovers.length);
                      }}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/75 backdrop-blur border border-white/10 text-white hover:bg-black/90 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all z-20"
                      aria-label="Next cover"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="flex aspect-[2/3] flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                <BookOpen className="h-10 w-10" />
                {canManageCovers && (
                  <span className="text-xs font-medium">Add Covers</span>
                )}
              </div>
            )}
          </div>

          {/* Explicit See All Covers Link Bar (Always accessible on mobile & desktop) */}
          {(allCovers.length > 0 || canManageCovers) && (
            <button
              type="button"
              data-no-snow
              onClick={openCoversModal}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 hover:bg-[var(--surface-2)] py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-foreground cursor-pointer transition-colors"
            >
              <Images className="h-3 w-3 text-primary shrink-0" />
              <span>
                See all covers ({allCovers.length})
              </span>
            </button>
          )}
        </div>

        {/* Mobile-only Title, Origin Flag, Author & Clean Stats Lockup beside Cover (No Manhwa/Completed/Year top pills!) */}
        <div className="min-w-0 space-y-1.5 sm:hidden">
          {seriesRecord && (
            <div className="flex items-center justify-end">
              <LiveSeriesEditor series={seriesRecord} slug={slug} />
            </div>
          )}

          <div className="flex items-center gap-2 min-w-0">
            <SeriesOriginFlag
              type={seriesType}
              alternativeTitles={alternativeTitles}
              size="sm"
            />
            <p
              aria-hidden="true"
              style={{ textWrap: "balance" }}
              className="font-display text-[clamp(1.375rem,5.4vw,1.75rem)] font-bold leading-[1.12] tracking-[-0.015em] text-foreground line-clamp-3"
            >
              {title}
            </p>
          </div>

          {(authorName || alternativeTitles) && (
            <div className="space-y-0.5">
              {authorName && (
                <p className="type-meta font-medium text-[var(--text-secondary)] truncate">
                  by <span className="text-foreground font-semibold">{authorName}</span>
                </p>
              )}
              {alternativeTitles && (
                <p className="type-meta text-[var(--text-muted)] line-clamp-1">
                  {alternativeTitles}
                </p>
              )}
            </div>
          )}

          <div className="pt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 type-meta tabular-nums text-[var(--text-secondary)]">
            {seriesRank != null && (
              <span
                className="inline-flex items-center gap-1 font-mono font-bold"
                style={{ color: "var(--accent-highlight)" }}
              >
                <Trophy className="h-3.5 w-3.5" />#{seriesRank}
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-foreground">
              <Gauge className="h-3.5 w-3.5 text-primary" />
              {ratingsCount > 0 ? `${Number(ratingAverage || 0).toFixed(1)}/10` : "0/10"}
            </span>
            <Link
              href={`/title/${slug}/followers`}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span className="font-mono font-semibold text-foreground">
                {followersCount.toLocaleString()}
              </span>
            </Link>
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
              <span className="font-mono font-semibold text-foreground">
                {Number(viewCount || 0).toLocaleString()}
              </span>
            </span>
            {uniqueChapterCount > 0 && (
              <span className="font-mono text-[var(--text-secondary)]">
                {uniqueChapterCount} chs
              </span>
            )}
          </div>
        </div>
      </div>

      {/* atsu.moe Stacked Sidebar Controls */}
      <div className="mt-3 space-y-2">
        {/* 1. Primary 1-Click Chapter Resume / Start CTA */}
        {hasChapters && (readChapterHref || readChapterSlug) && (
          <div className="space-y-1">
            <Button
              asChild
              className="h-[42px] w-full justify-between bg-[var(--accent-primary)] type-control font-semibold tabular-nums hover:brightness-110 text-[var(--text-on-primary)] px-3.5 rounded-xl cursor-pointer transition-all"
            >
              <Link
                href={readChapterHref || `/title/${slug}/${readChapterSlug}`}
                data-testid="series-one-click-resume"
              >
                <span className="truncate">{readButtonText}</span>
                <BookOpen className="h-4 w-4 shrink-0 opacity-90" />
              </Link>
            </Button>
            {(resumeSubtitle ||
              (latestChapterSlug &&
                latestChapterNumber != null &&
                latestChapterNumber !== readChapterNumber) ||
              hasLocalHistory) && (
              <div
                data-no-snow
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-[11px] font-mono text-[var(--text-muted)] tabular-nums"
              >
                <span className="truncate min-w-0">
                  {resumeSubtitle ? (
                    resumeSubtitle
                  ) : latestChapterSlug &&
                    latestChapterNumber != null &&
                    latestChapterNumber !== readChapterNumber ? (
                    <Link
                      href={`/title/${slug}/${latestChapterSlug}`}
                      className="hover:text-foreground transition-colors"
                    >
                      Latest: Ch. {latestChapterNumber} →
                    </Link>
                  ) : null}
                </span>
                {(hasLocalHistory || Boolean(resumeSubtitle)) && (
                  <button
                    type="button"
                    onClick={() => void handleClearHistory()}
                    className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer transition-colors shrink-0"
                    title="Clear saved resume position for this series"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. Unified 5-Shelf Selector + Persisted Release Alerts + Favorite Row */}
        <div
          data-no-snow
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:block sm:space-y-2"
        >
          <Select
            value={
              user && isFollowing.data
                ? (libraryStatus.data ?? "reading")
                : localBookmarkStatus
            }
            onValueChange={handleLocalBookmarkChange}
          >
            <SelectTrigger
              data-testid="series-shelf-select"
              className="h-[42px] w-full rounded-xl border-[var(--border-default)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3.5 type-control font-medium text-[var(--text-primary)]"
            >
              <div className="flex w-full items-center justify-between gap-2 truncate pr-1">
                <SelectValue placeholder="Add to Shelf" />
                <Bookmark className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              </div>
            </SelectTrigger>
            <SelectContent className="bg-[var(--surface-1)] border-[var(--border-default)] text-[var(--text-primary)]">
              <SelectItem value="none">Add to Shelf</SelectItem>
              <SelectItem value="reading">Reading</SelectItem>
              <SelectItem value="on_hold">On Hold</SelectItem>
              <SelectItem value="plan_to_read">Plan to Read</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="dropped">Dropped</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {user ? (
              <Button
                variant="outline"
                className="hidden sm:inline-flex h-[42px] flex-1 min-w-0 justify-between rounded-xl border-[var(--border-default)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] font-medium text-[var(--text-primary)] type-control px-3 cursor-pointer"
                onClick={() => toggleFollow.mutate(undefined)}
              >
                <span className="truncate">{isFollowing.data ? "In Library" : "Follow"}</span>
                {isFollowing.data ? (
                  <UserCheck className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                ) : (
                  <UserPlus className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                )}
              </Button>
            ) : (
              <Button
                asChild
                variant="outline"
                className="hidden sm:inline-flex h-[42px] flex-1 min-w-0 justify-between rounded-xl border-[var(--border-default)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] font-medium text-[var(--text-primary)] type-control px-3 cursor-pointer"
              >
                <Link href="/library">
                  <span className="truncate">
                    {localBookmarkStatus !== "none" ? "Saved" : "Library"}
                  </span>
                  <BookOpen className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                </Link>
              </Button>
            )}

            {/* Persisted Release Notifications Control (Mobile & Desktop) */}
            {(() => {
              const activeNotify = user
                ? (notifyModeQ.data ?? "all")
                : localNotifyMode;
              const ActiveBell =
                activeNotify === "none"
                  ? BellOff
                  : activeNotify === "unread_only"
                    ? Bell
                    : BellRing;
              return (
                <Select
                  value={activeNotify}
                  onValueChange={(val) => setNotifyMode.mutate(val as LibraryNotifyMode)}
                >
                  <SelectTrigger
                    data-testid="series-notify-select"
                    aria-label={`Release notifications: ${LIBRARY_NOTIFY_LABELS[activeNotify]}`}
                    title={`Release notifications: ${LIBRARY_NOTIFY_LABELS[activeNotify]}`}
                    className="flex h-[42px] w-[42px] px-0 justify-center rounded-xl border-[var(--border-default)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] shrink-0 [&>svg:last-child]:hidden"
                  >
                    <ActiveBell
                      className={`h-4 w-4 ${
                        activeNotify === "none"
                          ? "text-[var(--text-muted)]"
                          : "text-[var(--accent-primary)]"
                      }`}
                    />
                  </SelectTrigger>
                  <SelectContent
                    align="end"
                    className="bg-[var(--surface-1)] border-[var(--border-default)] text-[var(--text-primary)]"
                  >
                    <SelectItem value="all">
                      <div className="flex items-center gap-2">
                        <BellRing className="h-4 w-4 text-[var(--accent-primary)]" />
                        <span>All chapter releases</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="unread_only">
                      <div className="flex items-center gap-2">
                        <Bell className="h-4 w-4 text-[var(--text-secondary)]" />
                        <span>Smart (when caught up)</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="none">
                      <div className="flex items-center gap-2">
                        <BellOff className="h-4 w-4 text-[var(--text-muted)]" />
                        <span>Muted</span>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              );
            })()}

            <Button
              variant="outline"
              onClick={() => toggleFavorite.mutate()}
              aria-label={isFavorited.data ? "Remove from favorites" : "Mark as favorite"}
              title={isFavorited.data ? "Favorited" : "Mark as Favorite"}
              data-testid="series-favorite-toggle"
              className={`h-[42px] w-[42px] shrink-0 rounded-xl p-0 transition-all duration-200 cursor-pointer ${
                isFavorited.data
                  ? "text-[var(--accent-primary)] border-[var(--accent-border)]"
                  : "border-[var(--border-default)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
              style={
                isFavorited.data
                  ? {
                      backgroundColor:
                        "color-mix(in srgb, var(--accent-primary) 14%, transparent)",
                    }
                  : undefined
              }
            >
              <Heart
                className={`h-4 w-4 transition-transform duration-200 ${
                  isFavorited.data ? "fill-current scale-110" : ""
                }`}
              />
            </Button>
          </div>
        </div>

        {/* 3. Pure Typeable Numeric Score Bar (Seamless recessed well — zero nested inner rectangle box!) */}
        <form
          data-no-snow
          onSubmit={handleCommitRate}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            const el = document.getElementById(scoreInputId) as HTMLInputElement | null;
            el?.focus();
          }}
          className="input-recessed flex h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 cursor-text"
        >
          <label
            htmlFor={scoreInputId}
            className="type-control font-medium text-[var(--text-primary)] select-none cursor-text shrink-0"
          >
            Score
          </label>
          <div className="flex items-center justify-end gap-1 min-w-0 flex-1">
            <input
              id={scoreInputId}
              data-inline-input="true"
              name="series_score"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={4}
              value={rateDraft}
              onFocus={() => {
                if (!user) {
                  toast.info("Sign in to score this series");
                }
              }}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9.,]/g, "");
                setRateDraft(cleaned);
                setRateDirty(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (e.nativeEvent.isComposing || (e as any).keyCode === 229) return;
                  handleCommitRate();
                } else if (e.key === "Escape") {
                  setRateDirty(false);
                  setRateDraft(myRating.data != null ? String(Number(myRating.data)) : "");
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
              placeholder="—"
              className="w-[44px] border-0 bg-transparent p-0 text-right text-xs font-mono font-semibold text-foreground placeholder:text-[var(--text-muted)] placeholder:font-normal focus:outline-none focus:ring-0 tabular-nums"
            />
            <span className="text-xs font-mono text-[var(--text-muted)] select-none shrink-0">
              /10
            </span>
            {rateDirty ? (
              <button
                type="submit"
                disabled={rate.isPending}
                title="Save score"
                aria-label="Save score"
                className="ml-1 grid h-6 w-6 place-items-center rounded-md bg-primary text-primary-foreground hover:opacity-90 cursor-pointer shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            ) : myRating.data != null ? (
              <button
                type="button"
                onClick={() => rate.mutate(null)}
                disabled={rate.isPending}
                title="Clear score"
                aria-label="Clear score"
                className="ml-1 grid h-6 w-6 place-items-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-destructive cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </form>

        {/* 4. atsu.moe Avatar-Stack Followers Pill (Icons + Avatars ONLY — zero "Followed by" / "TOP FOLLOWERS" words!) */}
        <SeriesFollowersStack
          seriesId={seriesId}
          seriesTitle={title}
          slug={slug}
          followersCount={followersCount}
          variant="sidebar"
        />

        {/* 5. atsu.moe Moments Quick Jump Row */}
        {onJumpToMoments && (
          <button
            type="button"
            data-no-snow
            onClick={onJumpToMoments}
            className="hidden sm:flex h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <span>Moments</span>
            <Focus className="h-4 w-4 text-[var(--text-muted)]" />
          </button>
        )}
      </div>

      {/* 6. atsu.moe 4-Column External Trackers SVG Icon Grid (Desktop sm+) */}
      <div className="hidden sm:block mt-3">
        <ExternalTrackerLogos
          title={title}
          slug={slug}
          seriesType={seriesType}
          seriesRecord={seriesRecord}
        />
      </div>

      {/* Covers & Illustrations Gallery + Admin/Uploader Primary Cover Manager */}
      <Dialog open={isGalleryOpen} onOpenChange={setIsGalleryOpen}>
        <DialogContent className="max-w-3xl border border-[var(--border)] bg-[var(--surface-1)] p-5 sm:p-6 text-foreground">
          <DialogHeader className="pb-3 border-b border-[var(--border)]">
            <DialogTitle className="text-base sm:text-lg font-bold flex flex-wrap items-center justify-between gap-3 pr-6">
              <div className="flex items-center gap-2">
                {activeView === "lightbox" && (
                  <button
                    type="button"
                    data-no-snow
                    onClick={() => setActiveView("grid")}
                    className="p-1 rounded-md hover:bg-[var(--surface-2)] text-muted-foreground hover:text-foreground transition-colors mr-1 cursor-pointer"
                    title="Back to Gallery Grid"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                )}
                <span>All Covers &amp; Volume Art</span>
                <span className="text-xs text-muted-foreground font-mono font-normal tabular-nums">
                  ({allCovers.length})
                </span>
              </div>

              {canManageCovers && (
                <div data-no-snow className="flex flex-wrap items-center gap-2">
                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    className="hidden"
                    onChange={(e) => void handleUploadCoverFile(e.target.files)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isUploadingCover}
                    onClick={() => coverFileInputRef.current?.click()}
                    className="h-8 gap-1.5 text-xs border-[var(--border)] bg-[var(--surface-2)] cursor-pointer"
                  >
                    {isUploadingCover ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Upload Cover</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowUrlAddBar((v) => !v)}
                    className="h-8 gap-1.5 text-xs border-[var(--border)] bg-[var(--surface-2)] cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Add URL</span>
                  </Button>
                </div>
              )}
            </DialogTitle>

            {canManageCovers && showUrlAddBar && (
              <div data-no-snow className="mt-3 flex flex-wrap items-center gap-2 pt-2">
                <Input
                  value={newCoverUrlInput}
                  onChange={(e) => setNewCoverUrlInput(e.target.value)}
                  placeholder="https://... paste volume or alternate cover URL"
                  className="h-9 flex-1 min-w-[200px] text-xs bg-[var(--surface-2)] border-[var(--border)]"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={!newCoverUrlInput.trim()}
                  onClick={() => void addCoverToGallery(newCoverUrlInput, false)}
                  className="h-9 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add to Gallery
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!newCoverUrlInput.trim()}
                  onClick={() => void addCoverToGallery(newCoverUrlInput, true)}
                  className="h-9 text-xs border-[var(--accent-border)] bg-[var(--accent-soft)] cursor-pointer"
                >
                  Add &amp; Set Primary
                </Button>
              </div>
            )}
          </DialogHeader>

          {allCovers.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No covers uploaded yet.
            </div>
          ) : activeView === "grid" ? (
            <div
              data-no-snow
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mt-3 overflow-y-auto max-h-[70vh] p-1"
            >
              {allCovers.map((url, idx) => {
                const isPrimary = url === coverUrl || (idx === 0 && !coverUrl);
                return (
                  <div
                    key={`${url}-${idx}`}
                    className={`group relative flex flex-col overflow-hidden rounded-xl border bg-[var(--surface-2)] transition-all ${
                      isPrimary
                        ? "border-primary ring-1 ring-primary/40"
                        : "border-[var(--border)] hover:border-[var(--accent-border)]"
                    }`}
                  >
                    <div
                      onClick={() => {
                        setGalleryIdx(idx);
                        setActiveView("lightbox");
                      }}
                      className="relative aspect-[2/3] w-full cursor-pointer overflow-hidden bg-black/50"
                    >
                      {isVideoUrl(url) ? (
                        <video
                          src={url}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <img
                          src={url}
                          alt={`${title} Cover ${idx + 1}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}

                      {isPrimary && (
                        <span className="absolute top-2 left-2 z-20 inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-primary-foreground shadow">
                          <CheckCircle2 className="h-3 w-3" />
                          Primary
                        </span>
                      )}

                      {canManageCovers && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm("Remove this cover from the gallery?")) {
                              deleteCoverMutation.mutate(url);
                            }
                          }}
                          className="absolute top-2 right-2 z-20 p-1.5 rounded-lg bg-black/70 hover:bg-red-600 text-white transition-colors cursor-pointer"
                          title="Delete cover"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {canManageCovers && (
                      <div className="p-2 border-t border-[var(--border)] bg-[var(--surface-1)] flex items-center justify-center">
                        {isPrimary ? (
                          <span className="text-[11px] font-semibold text-primary">
                            Active Primary Cover
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={setPrimaryCoverMutation.isPending}
                            onClick={() => setPrimaryCoverMutation.mutate(url)}
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-primary hover:text-primary-foreground hover:border-primary py-1 text-[11px] font-semibold text-foreground transition-colors cursor-pointer"
                          >
                            Set as Primary Cover
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div data-no-snow className="space-y-3 mt-3">
              <div className="relative aspect-[3/4] max-h-[60vh] w-full flex items-center justify-center bg-black/90 rounded-xl overflow-hidden border border-[var(--border)]">
                {isVideoUrl(allCovers[galleryIdx]) ? (
                  <video
                    src={allCovers[galleryIdx]}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="relative z-10 max-h-[60vh] max-w-full object-contain shadow-2xl"
                  />
                ) : (
                  <img
                    src={allCovers[galleryIdx]}
                    alt={`${title} Cover ${galleryIdx + 1}`}
                    className="relative z-10 max-h-[60vh] max-w-full object-contain shadow-2xl"
                  />
                )}

                {allCovers.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryIdx((prev) => (prev - 1 + allCovers.length) % allCovers.length)
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/75 hover:bg-black border border-white/15 text-white z-20 cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryIdx((prev) => (prev + 1) % allCovers.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/75 hover:bg-black border border-white/15 text-white z-20 cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono text-muted-foreground tabular-nums">
                  Cover {galleryIdx + 1} of {allCovers.length}
                  {allCovers[galleryIdx] === coverUrl ? " · Primary Cover" : ""}
                </span>

                {canManageCovers && allCovers[galleryIdx] !== coverUrl && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={setPrimaryCoverMutation.isPending}
                    onClick={() => setPrimaryCoverMutation.mutate(allCovers[galleryIdx])}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Set as Primary Cover
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </aside>
  );
});
