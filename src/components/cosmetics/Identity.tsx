"use client";
import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  BadgeRow,
  CommentDecorationCard,
  CosmeticTagChip,
  CosmeticTitleLine,
  Portrait,
  IdentityName,
} from "./CosmeticArt";
import type { EquippedCosmeticsState as Outfit } from "@/lib/cosmetics/catalog";

type Resolve = (v: Outfit | null) => void;
let queue = new Map<string, Resolve[]>();
function batch(id: string) {
  return new Promise<Outfit | null>((resolve) => {
    if (!queue.size)
      setTimeout(() => {
        const pending = queue;
        queue = new Map();
        const ids = [...pending.keys()];
        for (let n = 0; n < ids.length; n += 32) {
          const group = ids.slice(n, n + 32);
          const q = new URLSearchParams();
          for (const key of group) q.append("id", key);
          void fetch("/api/cosmetics/identities?" + q, { cache: "no-store" })
            .then((r) =>
              r.ok ? (r.json() as Promise<Record<string, Outfit>>) : ({} as Record<string, Outfit>),
            )
            .catch(() => ({}) as Record<string, Outfit>)
            .then((data) => {
              for (const key of group) pending.get(key)?.forEach((fn) => fn(data[key] ?? null));
            });
        }
      }, 10);
    queue.set(id, [...(queue.get(id) || []), resolve]);
  });
}
export function useOutfit(id?: string, personal = false) {
  return (
    useQuery<Outfit | null>({
      queryKey: ["outfit", id, personal],
      enabled: Boolean(id),
      staleTime: 15000, refetchInterval: 60000,
      queryFn: async () => {
        if (!id) return null;
        if (!personal) return batch(id);
        const { data } = await supabase.auth.getSession();
        if (!data.session || data.session.user.id !== id) return null;
        const r = await fetch("/api/cosmetics/me", {
          headers: { Authorization: "Bearer " + data.session.access_token },
          cache: "no-store",
        });
        return r.ok ? ((await r.json()) as { equipped: Outfit }).equipped : null;
      },
    }).data ?? undefined
  );
}
export function useRefreshIdentities() {
  const query = useQueryClient();
  return () => {
    for (const key of ["outfit", "public-cosmetics", "user-stats", "collection-preview"])
      void query.invalidateQueries({ queryKey: [key] });
  };
}
export function MemberPortrait({
  id,
  personal,
  staticOnly = false,
  ...props
}: Omit<React.ComponentProps<typeof Portrait>, "decorationId"> & {
  id?: string;
  personal?: boolean;
}) {
  const outfit = useOutfit(id, personal);
  return (
    <Portrait
      {...props}
      labels={outfit?.rankLabels}
      staticOnly={staticOnly}
      decorationId={outfit?.avatarDecorationId}
    />
  );
}
export function MemberName({
  id,
  name,
  rank = false,
  fullSigns = false,
}: {
  id?: string;
  name: string;
  rank?: boolean;
  fullSigns?: boolean;
}) {
  const outfit = useOutfit(id);
  return (
    <span className="folio-byline">
      <IdentityName outfit={outfit} compact name={name} />
      {fullSigns && <CosmeticTagChip labels={outfit?.rankLabels} tagId={outfit?.tagId} />}
      {fullSigns && <CosmeticTitleLine labels={outfit?.rankLabels} titleId={outfit?.titleId} />}
      {rank ? (
        outfit && (
          <BadgeRow
            size={fullSigns ? 28 : 24}
            outfit={{
              ...outfit,
              featuredBadgeIds: outfit.featuredBadgeIds.slice(0, fullSigns ? 3 : 1),
            }}
          />
        )
      ) : (
        <CosmeticTagChip labels={outfit?.rankLabels} tagId={outfit?.tagId} />
      )}
    </span>
  );
}
export function MemberCommentBox({
  userId,
  personal = false,
  fallbackColor,
  className,
  style,
  children,
}: {
  userId?: string;
  personal?: boolean;
  fallbackColor?: string | null;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const outfit = useOutfit(userId, personal);
  const untintedFallbackStyle =
    !outfit?.commentDecorationId &&
    !outfit?.profileFrameId &&
    fallbackColor &&
    !/^#?(8b5cf6|a855f7|7c3aed)$/i.test(fallbackColor.trim())
      ? ({
          borderLeft: `3px solid ${fallbackColor}`,
          ...style,
        } as React.CSSProperties)
      : style;
  return (
    <CommentDecorationCard
      outfit={outfit}
      className={className}
      style={untintedFallbackStyle}
    >
      {children}
    </CommentDecorationCard>
  );
}
