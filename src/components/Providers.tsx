"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useContext, useState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter, useSelectedLayoutSegments } from "next/navigation";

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

const Footer = dynamic(
  () => import("@/components/Footer").then((m) => m.Footer),
  { ssr: true }
);
import { Toaster } from "@/components/ui/sonner";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { WebVitalsReporter } from "@/components/perf/WebVitalsReporter";
import { isAdminLayoutPath, isReaderLayoutPath } from "@/lib/layout";
import { isAdminHostname } from "@/lib/admin-routing";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ReaderSettingsProvider } from "@/contexts/ReaderSettingsContext";
import { AuthProvider } from "@/hooks/useAuth";
import { NavigationProgress } from "@/components/NavigationProgress";
import { KnitWovenTrim } from "@/components/knit/KnitSurface";

import { ProcessingTaskProvider } from "@/contexts/ProcessingTaskContext";

const ChristmasThemeOverlay = dynamic(
  () =>
    import("@/components/ChristmasThemeOverlay").then(
      (m) => m.ChristmasThemeOverlay
    ),
  { ssr: false }
);

const PathWelcome = dynamic(
  () => import("./cosmetics/PathWelcome").then((m) => m.PathWelcome),
  { ssr: false }
);

const ReadingRewards = dynamic(
  () => import("./cosmetics/RewardDialog").then((m) => m.ReadingRewards),
  { ssr: false }
);

const GlobalDiceRollModal = dynamic(
  () => import("@/components/DiceRollOverlay").then((m) => m.GlobalDiceRollModal),
  { ssr: false }
);

const CommandSearchModal = dynamic(
  () => import("@/components/CommandSearchModal").then((m) => m.CommandSearchModal),
  { ssr: false }
);

const PwaInstallPrompt = dynamic(
  () => import("@/components/PwaInstallPrompt").then((m) => m.PwaInstallPrompt),
  { ssr: false }
);

const AdminHostContext = createContext<boolean>(false);

export function useIsAdminHost(): boolean {
  return useContext(AdminHostContext);
}

export function AuthRouteShell({
  isAdminHost,
  children,
}: {
  isAdminHost: boolean;
  children: ReactNode;
}) {
  return (
    <AdminHostContext.Provider value={isAdminHost}>
      {isAdminHost ? (
        <>
          <NavigationProgress />
          <main id="main-content" tabIndex={-1} className="outline-none min-h-screen">
            {children}
          </main>
          <Toaster />
        </>
      ) : (
        <SmoothScrollProvider>
          <PathWelcome />
          <ReadingRewards />
          <ChristmasThemeOverlay snowfall />
          <NavigationProgress />
          <WebVitalsReporter />
          <main id="main-content" tabIndex={-1} className="outline-none">
            {children}
          </main>
          <Toaster />
          <CommandSearchModal />
          <PwaInstallPrompt />
        </SmoothScrollProvider>
      )}
    </AdminHostContext.Provider>
  );
}

export function Providers({
  children,
  initialIsAdminHost = false,
}: {
  children: ReactNode;
  initialIsAdminHost?: boolean;
}) {
  const segments = useSelectedLayoutSegments();
  const isAdminRouteTree =
    initialIsAdminHost || segments.includes("admin") || segments.includes("mail");
  const isAuthRouteTree = segments[0] === "auth";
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
    <AdminHostContext.Provider value={isAdminRouteTree}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider>
            <ReaderSettingsProvider>
              <ProcessingTaskProvider>
                <AppShell
                  initialIsAdminHost={isAdminRouteTree}
                  isAuthRouteTree={isAuthRouteTree}
                >
                  {children}
                </AppShell>
              </ProcessingTaskProvider>
            </ReaderSettingsProvider>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </AdminHostContext.Provider>
  );
}

function AppShell({
  children,
  initialIsAdminHost,
  isAuthRouteTree,
}: {
  children: ReactNode;
  initialIsAdminHost: boolean;
  isAuthRouteTree: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const liveSettings = useLiveSiteSettings();
  const isAdminSurface = initialIsAdminHost || isAdminLayoutPath(pathname);
  const bare = isReaderLayoutPath(pathname);
  const lastAuthUserId = useRef<string | null | undefined>(undefined);
  const [navbarVariant, setNavbarVariant] = useState<SiteNavbarVariant>(
    TEMPLATE_CONFIG.defaultNavbar
  );
  // Only load the DiceRollOverlay chunk once the user actually opens it.
  const [diceModalLoaded, setDiceModalLoaded] = useState(false);

  useEffect(() => {
    const onOpenDice = () => setDiceModalLoaded(true);
    window.addEventListener("open-dice-roll", onOpenDice, { once: true });
    return () => window.removeEventListener("open-dice-roll", onOpenDice);
  }, []);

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

  // Auth routes delegate their outer chrome to src/app/auth/layout.tsx so
  // admin.vnrscans.com/auth and vnrscans.com/auth stay 100% SSR-synchronized
  // without forcing headers() onto public ISR/static pages.
  if (isAuthRouteTree) {
    return <>{children}</>;
  }

  // Isolated Enterprise Admin Studio shell: zero reader nav, zero seasonal overlays,
  // zero Lenis scroll interception, zero reader popups or promotional modals.
  if (isAdminSurface) {
    return (
      <>
        <NavigationProgress />
        <main id="main-content" tabIndex={-1} className="outline-none min-h-screen">
          {children}
        </main>
        <Toaster />
      </>
    );
  }

  // Content-first reader shell: strip non-reader chrome, welcome popups, seasonal overlays,
  // command palette, and PWA install prompts so chapter routes stay fast and distraction-free.
  if (bare) {
    return (
      <SmoothScrollProvider>
        <ReadingRewards />
        <NavigationProgress />
        <WebVitalsReporter />
        <main id="main-content" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Toaster />
      </SmoothScrollProvider>
    );
  }

  const ambientBgSrc =
    liveSettings.siteAmbientBgUrl &&
    !liveSettings.siteAmbientBgUrl.startsWith("/brand/mommyscans-footer-bg.jpg")
      ? liveSettings.siteAmbientBgUrl
      : "/brand/opt/mommyscans-footer-bg-960.webp";
  const isDefaultAmbient = ambientBgSrc.startsWith("/brand/opt/mommyscans-footer-bg-");

  const ambientBackdrop =
    liveSettings.enableAmbientBg && liveSettings.siteAmbientBgUrl ? (
      <div
        aria-hidden="true"
        data-site-ambient-backdrop="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{ contain: "strict", transform: "translateZ(0)" }}
      >
        <img
          src={ambientBgSrc}
          srcSet={
            isDefaultAmbient
              ? "/brand/opt/mommyscans-footer-bg-960.webp 960w, /brand/opt/mommyscans-footer-bg-1920.webp 1920w"
              : undefined
          }
          sizes="100vw"
          width={1920}
          height={1080}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          alt=""
          className="h-full w-full object-cover object-top opacity-[0.18]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/75 via-background/88 to-background" />
      </div>
    ) : null;

  if (navbarVariant === "sidenav") {
    return (
      <SmoothScrollProvider>
        <PathWelcome />
        <ReadingRewards />
        <div
          data-app-shell-root="true"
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
            <KnitWovenTrim />
            <main id="main-content" tabIndex={-1} className="flex-1 outline-none">{children}</main>
            <Footer />
          </div>
          <MobileBottomNav />
          <WebVitalsReporter />
          {diceModalLoaded && <GlobalDiceRollModal initialOpen />}
          <Toaster />
          <PwaInstallPrompt />
        </div>
      </SmoothScrollProvider>
    );
  }

  return (
    <SmoothScrollProvider>
      <PathWelcome />
      <ReadingRewards />
      <div
        data-app-shell-root="true"
        className="relative flex min-h-screen flex-col bg-background"
        suppressHydrationWarning
      >
        {ambientBackdrop}
        <div className="relative z-10 flex min-h-screen flex-col">
          <ChristmasThemeOverlay />
          <NavigationProgress />
          <div data-nav-chrome="spotlight">
            <Navbar />
            <KnitWovenTrim />
          </div>
          <main id="main-content" tabIndex={-1} className="flex-1 outline-none pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
            {children}
          </main>
          <Footer />
        </div>
        <MobileBottomNav />
        <WebVitalsReporter />
        {diceModalLoaded && <GlobalDiceRollModal initialOpen />}
        <Toaster />
        <PwaInstallPrompt />
      </div>
    </SmoothScrollProvider>
  );
}
