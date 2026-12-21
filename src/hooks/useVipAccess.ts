"use client";

import { useQuery } from "@tanstack/react-query";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface VipAccessState {
  isVip: boolean;
  vipTier: string | null;
  vipExpiresAt: string | null;
  isLoading: boolean;
}

export function useVipAccess(): VipAccessState {
  const { user, loading: authLoading } = useAuth();

  const q = useQuery({
    queryKey: ["my-vip-access", user?.id],
    queryFn: async () => {
      if (!user?.id || !isSupabaseConfigured()) {
        return { is_vip: false, vip_tier: null as string | null, vip_expires_at: null as string | null };
      }
      const { data, error } = await supabase
        .from("profiles")
        .select("is_vip, vip_tier, vip_expires_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error || !data) {
        return { is_vip: false, vip_tier: null as string | null, vip_expires_at: null as string | null };
      }
      return data;
    },
    enabled: Boolean(user?.id) && isSupabaseConfigured(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const expiresAt = q.data?.vip_expires_at ?? null;
  const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
  const isVip = Boolean(user?.id && q.data?.is_vip && notExpired);

  return {
    isVip,
    vipTier: isVip ? (q.data?.vip_tier ?? null) : null,
    vipExpiresAt: isVip ? expiresAt : null,
    isLoading: authLoading || (Boolean(user?.id) && q.isLoading),
  };
}
