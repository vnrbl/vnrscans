import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// No heartbeat. Checkpoints require foreground interaction and the current chapter.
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
  const progress = useRef(0);
  progress.current = count ? (page + 1) / count : 0;
  useEffect(() => {
    if (!user || !chapter || !/^[-a-f0-9]{36}$/i.test(chapter)) return;
    let stage = "open",
      busy = false,
      last = 0;
    const abort = new AbortController();
    async function checkpoint(event: Event) {
      if (
        !event.isTrusted ||
        document.hidden ||
        busy ||
        stage === "recorded" ||
        Date.now() - last < 2500
      )
        return;
      const fraction =
        progress.current ||
        scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      if ((stage === "middle" && fraction < 0.4) || (stage === "finish" && fraction < 0.9)) return;
      busy = true;
      last = Date.now();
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
          body: JSON.stringify({ chapter, step: stage, page_key: currentPage.current ?? null }),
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
        if (earned?.length)
          window.dispatchEvent(new CustomEvent("cosmetics-earned", { detail: earned }));
        if (state === "recorded" || state === "ineligible" || state === "unavailable")
          stage = "recorded";
        else if (state === "open") stage = "middle";
        else if (state === "middle") stage = "finish";
        else if (state === "restart") stage = "open";
      } catch {
        /* A subsequent interaction retries the same stage. */
      } finally {
        busy = false;
      }
    }
    for (const key of ["wheel", "touchmove", "pointerup", "keydown", "keyup", "touchend"])
      window.addEventListener(key, checkpoint, { passive: true, signal: abort.signal });
    return () => abort.abort();
  }, [user, chapter, cache]);
}
