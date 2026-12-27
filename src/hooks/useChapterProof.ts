import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// No background heartbeat. Checkpoints require a trusted foreground user interaction on the active chapter.
export function useChapterProof(
  user: string | undefined,
  chapter: string | undefined,
  page: number,
  count: number,
  pageId: string | undefined,
) {
  const cache = useQueryClient();
  const currentPage = useRef(pageId);
  currentPage.current = pageId;
  const startPage = useRef<string | undefined>(undefined);
  const middlePage = useRef<string | undefined>(undefined);
  const progress = useRef(0);
  const ratio = count > 0 ? (page + 1) / count : 0;
  progress.current = ratio;

  // Latch valid start & middle page IDs as the reader scrolls through the chapter
  useEffect(() => {
    startPage.current = undefined;
    middlePage.current = undefined;
  }, [chapter]);

  useEffect(() => {
    if (!pageId || count <= 0) return;
    const topLimit = Math.max(2, Math.ceil(count * 0.35));
    if (page + 1 <= topLimit && !startPage.current) {
      startPage.current = pageId;
    }
    if (page + 1 >= Math.ceil(count * 0.4)) {
      const upperBand = count >= 4 ? Math.ceil(count * 0.8) : count;
      if (page + 1 <= upperBand || !middlePage.current) {
        middlePage.current = pageId;
      }
    }
  }, [page, count, pageId]);

  useEffect(() => {
    if (!user || !chapter || !/^[-a-f0-9]{36}$/i.test(chapter)) return;
    let stage: "open" | "middle" | "finish" | "recorded" = "open";
    let busy = false;
    let last = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let hadTrustedInteraction = false;
    const abort = new AbortController();

    const clearRetry = () => {
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    async function sendCheckpoint() {
      if (
        !hadTrustedInteraction ||
        document.hidden ||
        busy ||
        stage === "recorded" ||
        Date.now() - last < 2200
      ) {
        return;
      }
      const fraction =
        progress.current ||
        scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      if ((stage === "middle" && fraction < 0.4) || (stage === "finish" && fraction < 0.9)) {
        return;
      }

      const chosenPageKey =
        stage === "open"
          ? (startPage.current ?? currentPage.current ?? null)
          : stage === "middle"
            ? (middlePage.current ?? currentPage.current ?? null)
            : (currentPage.current ?? null);

      busy = true;
      last = Date.now();
      clearRetry();
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session || session.user.id !== user) return;
        const res = await fetch("/api/cosmetics/checkpoint", {
          method: "POST",
          signal: abort.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + session.access_token,
          },
          body: JSON.stringify({ chapter, step: stage, page_key: chosenPageKey }),
        });
        if (!res.ok) return;
        const { state, earned, qi } = (await res.json()) as {
          state: string;
          earned?: string[];
          qi?: number;
        };
        if (abort.signal.aborted) return;
        if (qi) toast.success("Chapter verified · +" + qi + " Qi");
        if (state === "recorded") {
          for (const key of [
            "cultivation",
            "profile",
            "profile-statistics",
            "my-profile-verified-summary",
            "profile-real-bookmarks",
            "profile-real-history",
            "profile-real-activity",
            "public-profile-stats-v2",
            "user-stats",
            "xp-history",
            "christmas-event-hub",
            "collection-preview",
            "prestige-boards",
            "outfit",
            "public-cosmetics",
            "cosmetics",
          ]) {
            void cache.invalidateQueries({ queryKey: [key] });
          }
        }
        if (earned?.length) {
          window.dispatchEvent(new CustomEvent("cosmetics-earned", { detail: earned }));
        }

        if (state === "recorded" || state === "ineligible" || state === "unavailable") {
          stage = "recorded";
        } else if (state === "open") {
          stage = "middle";
          // If reader already scrolled past 40%, re-check once the 6s gate matures while tab stays visible
          if (
            (progress.current ||
              scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) >= 0.4
          ) {
            retryTimer = setTimeout(() => void sendCheckpoint(), 6200);
          }
        } else if (state === "middle") {
          stage = "finish";
          if (
            (progress.current ||
              scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) >= 0.9
          ) {
            retryTimer = setTimeout(() => void sendCheckpoint(), 6500);
          }
        } else if (state === "restart") {
          stage = "open";
        } else if (state === "wait") {
          // Timing gate not yet elapsed while reader is actively reading in foreground; schedule one bounded follow-up
          retryTimer = setTimeout(() => void sendCheckpoint(), 4500);
        }
      } catch {
        /* A subsequent interaction retries the same stage. */
      } finally {
        busy = false;
      }
    }

    function onInteraction(event: Event) {
      if (!event.isTrusted || document.hidden || stage === "recorded") return;
      hadTrustedInteraction = true;
      void sendCheckpoint();
    }

    for (const key of ["wheel", "touchmove", "pointerup", "keydown", "keyup", "touchend"]) {
      window.addEventListener(key, onInteraction, { passive: true, signal: abort.signal });
    }
    return () => {
      clearRetry();
      abort.abort();
    };
  }, [user, chapter, cache]);
}
