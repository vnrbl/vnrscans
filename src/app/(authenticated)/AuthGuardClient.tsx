"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoAdminSession } from "@/lib/demo-auth";

export function AuthGuardClient({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const demoAllowed = !isSupabaseConfigured() && isDemoAdminSession();

  useEffect(() => {
    if (!loading && !user && !demoAllowed) {
      const target =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname || "/";
      router.push(`/auth?redirect=${encodeURIComponent(target)}`);
    }
  }, [user, loading, demoAllowed, pathname, router]);

  if (loading || (!user && !demoAllowed)) {
    return (
      <div className="flex h-[50vh] items-center justify-center" suppressHydrationWarning>
        <div
          className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent"
          suppressHydrationWarning
        />
      </div>
    );
  }

  return <>{children}</>;
}
