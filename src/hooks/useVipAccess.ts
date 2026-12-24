"use client";

import { useQuery } from "@tanstack/react-query";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";

export interface VipAccessState {
  isVip: boolean;
  vipTier: string | null;
  vipExpiresAt: string | null;
  isLoading: boolean;
}

function isFutureOrLifetime(expiresAt: string | null | undefined, billingCycle?: string | null): boolean {
  if (billingCycle === "lifetime") return true;
  if (!expiresAt) return true;
  const ts = new Date(expiresAt).getTime();
  return Number.isFinite(ts) && ts > Date.now();
}

export function useVipAccess(): VipAccessState {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: roleLoading } = useIsAdmin();

  const q = useQuery({
    queryKey: ["my-vip-access", user?.id],
    queryFn: async () => {
      if (!user?.id || !isSupabaseConfigured()) {
        return {
          is_vip: false,
          vip_tier: null as string | null,
          vip_expires_at: null as string | null,
        };
      }

      const [profileRes, subsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("is_vip, vip_tier, vip_expires_at")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("vip_subscriptions")
          .select("plan_id, billing_cycle, status, expires_at")
          .eq("user_id", user.id)
          .eq("status", "active")
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

      const prof = profileRes.data;
      const activeSub = (subsRes.data ?? []).find((sub: any) =>
        isFutureOrLifetime(sub?.expires_at, sub?.billing_cycle)
      );

      const profileVipActive = Boolean(
        prof?.is_vip && isFutureOrLifetime(prof?.vip_expires_at, null)
      );

      if (profileVipActive) {
        return {
          is_vip: true,
          vip_tier: (prof?.vip_tier as string | null) ?? (activeSub?.plan_id as string | null) ?? "vip",
          vip_expires_at: (prof?.vip_expires_at as string | null) ?? null,
        };
      }

      if (activeSub) {
        return {
          is_vip: true,
          vip_tier: (activeSub.plan_id as string | null) ?? (prof?.vip_tier as string | null) ?? "vip",
          vip_expires_at:
            activeSub.billing_cycle === "lifetime"
              ? null
              : ((activeSub.expires_at as string | null) ?? null),
        };
      }

      return {
        is_vip: false,
        vip_tier: null as string | null,
        vip_expires_at: null as string | null,
      };
    },
    enabled: Boolean(user?.id) && isSupabaseConfigured(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  if (isAdmin) {
    return {
      isVip: true,
      vipTier: q.data?.vip_tier ?? "founder",
      vipExpiresAt: null,
      isLoading: false,
    };
  }

  const expiresAt = q.data?.vip_expires_at ?? null;
  const notExpired = isFutureOrLifetime(expiresAt, null);
  const isVip = Boolean(user?.id && q.data?.is_vip && notExpired);

  return {
    isVip,
    vipTier: isVip ? (q.data?.vip_tier ?? "vip") : null,
    vipExpiresAt: isVip ? expiresAt : null,
    isLoading: authLoading || roleLoading || (Boolean(user?.id) && q.isLoading),
  };
}
