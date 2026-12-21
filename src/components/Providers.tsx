"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import dynamic from "next/dynamic";
import { Navbar } from "@/components/Navbar";
import { SimpleSidenav } from "@/components/SimpleSidenav";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { TEMPLATE_CONFIG, type SiteNavbarVariant } from "@/config/template";
import {
  SITE_NAVBAR_EVENT,
  getActiveNavbarVariant,
} from "@/lib/site-layout-store";
import { useLiveSiteSettings } from "@/lib/site-settings-store";

const AnnouncementBanner = dynamic(
  () => import("@/components/AnnouncementBanner").then((m) => m.AnnouncementBanner),
  { ssr: false }
);

const Footer = dynamic(
  () => import("@/components/Footer").then((m) => m.Footer),
  { ssr: true }
);
import { Toaster } from "@/components/ui/sonner";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { ChristmasThemeOverlay } from "@/components/ChristmasThemeOverlay";
import { GlobalDiceRollModal } from "@/components/DiceRollOverlay";
import { isReaderLayoutPath } from "@/lib/layout";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ReaderSettingsProvider } from "@/contexts/ReaderSettingsContext";
import { AuthProvider } from "@/hooks/useAuth";
import { NavigationProgress } from "@/components/NavigationProgress";

import { ProcessingTaskProvider } from "@/contexts/ProcessingTaskContext";

const CommandSearchModal = dynamic(
  () => import("@/components/CommandSearchModal").then((m) => m.CommandSearchModal),
  { ssr: false }
);

const PwaInstallPrompt = dynamic(
  () => import("@/components/PwaInstallPrompt").then((m) => m.PwaInstallPrompt),
  { ssr: false }
);

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5, // 5 minutes fresh data
            gcTime: 1000 * 60 * 30, // 30 minutes in memory cache
            retry: 1,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <ReaderSettingsProvider>
            <ProcessingTaskProvider>
              <AppShell>{children}</AppShell>
            </ProcessingTaskProvider>
          </ReaderSettingsProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const liveSettings = useLiveSiteSettings();
  const bare = isReaderLayoutPath(pathname) || pathname.startsWith("/auth");
  const lastAuthUserId = useRef<string | null | undefined>(undefined);
  const [navbarVariant, setNavbarVariant] = useState<SiteNavbarVariant>(
    TEMPLATE_CONFIG.defaultNavbar
  );

  const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

  useIsoLayoutEffect(() => {
    const syncNavbar = () => {
      const active = getActiveNavbarVariant();
      setNavbarVariant(active);
      document.documentElement.setAttribute("data-nav-variant", active);
    };
    syncNavbar();
    window.addEventListener(SITE_NAVBAR_EVENT, syncNavbar);
    window.addEventListener("storage", syncNavbar);
    return () => {
      window.removeEventListener(SITE_NAVBAR_EVENT, syncNavbar);
      window.removeEventListener("storage", syncNavbar);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      if (code && (pathname === "/" || pathname === "/auth" || pathname === "")) {
        router.push(`/auth/reset-password?code=${code}`);
      }
    }
  }, [pathname, router]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id ?? null;
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        lastAuthUserId.current = nextUserId;
        return;
      }

      if (lastAuthUserId.current === nextUserId && event !== "USER_UPDATED") {
        return;
      }

      lastAuthUserId.current = nextUserId;
      router.refresh();
    });
    return () => subscription.unsubscribe();
  }, [router]);

  if (bare) {
    return (
      <SmoothScrollProvider>
        <ChristmasThemeOverlay />
        <NavigationProgress />
        {children}
        <Toaster />
        <CommandSearchModal />
        <PwaInstallPrompt />
      </SmoothScrollProvider>
    );
  }

  const ambientBackdrop =
    liveSettings.enableAmbientBg && liveSettings.siteAmbientBgUrl ? (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <img
          src={liveSettings.siteAmbientBgUrl}
          alt=""
          className="h-full w-full object-cover object-top opacity-[0.18] saturate-110 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/75 via-background/88 to-background" />
      </div>
    ) : null;

  const maintenanceBanner = liveSettings.maintenanceMode ? (
    <div className="relative z-50 border-b border-amber-500/35 bg-amber-950/85 px-4 py-2 text-center text-xs font-medium text-amber-100 backdrop-blur-md">
      {liveSettings.maintenanceMessage}
    </div>
  ) : null;

  if (navbarVariant === "sidenav") {
    return (
      <SmoothScrollProvider>
        <div
          className="relative flex min-h-screen flex-col lg:flex-row bg-background"
          suppressHydrationWarning
        >
          {ambientBackdrop}
          <ChristmasThemeOverlay />
          <NavigationProgress />
          <div
            className="sticky top-0 z-40 h-14 lg:static lg:z-auto lg:h-auto lg:shrink-0"
            data-nav-chrome="sidenav"
          >
            <SimpleSidenav />
          </div>
          <div className="relative z-10 flex min-w-0 flex-1 flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
            {maintenanceBanner}
            <AnnouncementBanner />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
          <MobileBottomNav />
          <GlobalDiceRollModal />
          <Toaster />
          <PwaInstallPrompt />
        </div>
      </SmoothScrollProvider>
    );
  }

  return (
    <SmoothScrollProvider>
      <div className="relative flex min-h-screen flex-col bg-background" suppressHydrationWarning>
        {ambientBackdrop}
        <div className="relative z-10 flex min-h-screen flex-col">
          {maintenanceBanner}
          <ChristmasThemeOverlay />
          <NavigationProgress />
          <AnnouncementBanner />
          <div data-nav-chrome="spotlight">
            <Navbar />
          </div>
          <main className="flex-1 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
            {children}
          </main>
          <Footer />
        </div>
        <MobileBottomNav />
        <GlobalDiceRollModal />
        <Toaster />
        <PwaInstallPrompt />
      </div>
    </SmoothScrollProvider>
  );
}
