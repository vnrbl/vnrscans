"use client";

import "@/styles/admin-studio.css";
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoAdminSession } from "@/lib/demo-auth";
import { AdminApiError, adminApiFetch } from "@/lib/admin/api-client";
import { AdminThemeProvider } from "@/components/admin/enterprise/AdminThemeContext";
import { publicReaderHref } from "@/lib/admin-routing";

function MailAuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || "/mail";
  const [status, setStatus] = useState<"checking" | "authorized" | "denied">("checking");
  const isDemoMode = !isSupabaseConfigured();

  useEffect(() => {
    if (authLoading) return;
    if (isDemoMode) {
      if (isDemoAdminSession()) setStatus("authorized");
      else router.push(`/auth?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    if (!user) {
      const target =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname;
      router.push(`/auth?redirect=${encodeURIComponent(target)}`);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const me = await adminApiFetch<{ roles: string[] }>("/api/admin/me");
        if (cancelled) return;
        if (Array.isArray(me.roles) && me.roles.includes("admin")) {
          setStatus("authorized");
        } else {
          setStatus("denied");
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof AdminApiError && err.status === 401) {
          router.push("/auth");
        } else {
          setStatus("denied");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, isDemoMode, pathname, router]);

  if (authLoading || status === "checking") {
    return (
      <div className="adm-shell min-h-screen flex items-center justify-center bg-[var(--adm-bg-canvas)] text-[var(--adm-text-primary)]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--adm-accent)] border-t-transparent" />
          <p className="text-[13px] font-mono text-[var(--adm-text-secondary)]">
            Verifying mail.vnrscans.com administrator session…
          </p>
        </div>
      </div>
    );
  }

  if (status === "denied") {
    return (
      <div className="adm-shell min-h-screen flex items-center justify-center bg-[var(--adm-bg-canvas)] p-6 text-[var(--adm-text-primary)]">
        <div className="adm-card max-w-md w-full p-6 space-y-4 text-center">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-red-500/10 text-red-400 border border-red-500/25">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-[18px] font-semibold">Domain Mail Restricted</h1>
            <p className="text-[13.5px] text-[var(--adm-text-secondary)] leading-relaxed">
              Only verified MommyScans administrators can read or dispatch emails from{" "}
              <span className="adm-mono">@vnrscans.com</span> mailboxes.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <a
              href={publicReaderHref("/home")}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              Return to Reader
            </a>
            <button
              type="button"
              onClick={() => router.push("/auth")}
              className="adm-btn adm-btn-primary adm-btn-sm"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function MailWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminThemeProvider>
      <MailAuthGate>{children}</MailAuthGate>
    </AdminThemeProvider>
  );
}
