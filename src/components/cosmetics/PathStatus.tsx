"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { ancestor, realmAt, tiers, type Progress, type RankSummary } from "@/lib/cosmetics/path";
import { currentSeason } from "@/lib/cosmetics/seasons";

export async function pathRequest(
  uid: string,
  claim?: { edition: string; season: number },
): Promise<Progress> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || session.user.id !== uid) throw Error("Sign in again.");
  const response = await fetch("/api/cosmetics/path", {
    method: claim ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: claim ? JSON.stringify(claim) : undefined,
  });
  const body = (await response.json()) as Progress & { error?: string };
  if (!response.ok) throw Error(body.error || "Request failed");
  return body;
}
export function usePathStatus() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cultivation", user?.id, currentSeason()],
    enabled: !!user,
    queryFn: () => pathRequest(user!.id),
    refetchInterval: 60000,
    staleTime: 10000,
    retry: 1,
  });
}
export function RankBadge({ status }: { status: RankSummary }) {
  const earnedRealm = realmAt(status.level);
  const rank = status.tier > 0 ? tiers[status.tier - 1] : undefined;
  const badgeEditionId = status.admin ? ancestor.id : (rank?.id ?? earnedRealm.id);
  return (
    <Link
      href="/cultivation"
      className="inline-flex max-w-full items-center gap-2 rounded-xl border border-current/15 px-3 py-2 text-sm"
    >
      <img
        src={"/cosmetics/svg/p-" + badgeEditionId + "-achievement_badge.svg"}
        width="42"
        height="42"
        alt=""
      />
      <span>
        <strong className="block">
          S{status.season} · {rank ? `${rank.name} · Tier ${status.tier}` : "Unranked"}
        </strong>
        <span className="text-xs">
          {status.admin
            ? `${ancestor.name} (Staff) · Lv. ${status.level}`
            : `${earnedRealm.name} · Lv. ${status.level}`}
        </span>
      </span>
    </Link>
  );
}
export function MyRank() {
  const { data } = usePathStatus();
  return data ? (
    <RankBadge status={data} />
  ) : (
    <Link href="/cultivation">View your cultivation path</Link>
  );
}
