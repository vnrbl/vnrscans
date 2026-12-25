"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Sparkles,
  User,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { supabase, REMEMBER_ME_KEY, isSupabaseConfigured } from "@/integrations/supabase/client";
import { DEMO_ADMIN_CREDENTIALS, signInDemoAdmin } from "@/lib/demo-auth";
import { useAuth, signInAsGuest } from "@/hooks/useAuth";
import { SITE_NAME } from "@/lib/brand";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { BrandLogo } from "@/components/BrandLogo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import "@/styles/admin-studio.css";
import { isSafeInternalRedirect } from "@/lib/security";
import { isAdminHostname, publicReaderHref } from "@/lib/admin-routing";
import { useIsAdminHost } from "@/components/Providers";

type AuthTab = "signin" | "signup";

const LOCAL_SHOWCASE_ART = [
  "/brand/characters-2k/roxana-2k.jpg",
  "/brand/characters-2k/medea-2k.jpg",
  "/brand/characters-2k/penelope-2k.jpg",
  "/brand/characters-2k/chahaein-2k.png",
  "/brand/characters-2k/cailin-2k.jpg",
  "/brand/characters-2k/yuri-2k.jpg",
  "/brand/characters-2k/yoosangah-2k.jpg",
  "/brand/characters-2k/bibidong-2k.jpg",
  "/brand/manhwa-2k/hero-killer-v1.jpg",
];

const FEATURE_HIGHLIGHTS = [
  {
    title: "Explore titles",
    description: "Curated Manhwa, Manga, Manhua & Novels",
    icon: BookOpen,
    color: "text-primary",
    bg: "bg-primary/15 border-primary/25",
  },
  {
    title: "Join the community",
    description: "Discord-style roles, comments & badges",
    icon: Users,
    color: "text-[var(--accent-secondary)]",
    bg: "bg-[color-mix(in_srgb,var(--accent-secondary)_16%,transparent)] border-[color-mix(in_srgb,var(--accent-secondary)_30%,transparent)]",
  },
  {
    title: "Get instant updates",
    description: "New chapter drops & progress sync",
    icon: Bell,
    color: "text-[var(--accent-highlight)]",
    bg: "bg-[color-mix(in_srgb,var(--accent-highlight)_16%,transparent)] border-[color-mix(in_srgb,var(--accent-highlight)_30%,transparent)]",
  },
  {
    title: "Instant discovery",
    description: "3D Fate Roll & custom reading lists",
    icon: Sparkles,
    color: "text-sky-300",
    bg: "bg-sky-500/15 border-sky-400/25",
  },
];

function GoogleGlyph() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.3l3.2 2.4C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 4.8z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.3l-3-2.4c-.8.6-1.9 1.1-3.4 1.1-2.6 0-4.7-1.7-5.5-4.1l-3.3 2.5c1.5 3.1 4.9 5.2 8.8 5.2z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3.1l3 2.4c1.8-1.6 2.8-4.1 2.8-7.8z"
      />
    </svg>
  );
}

function DiscordGlyph() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0 text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

export default function AuthPage() {
  const { user, isGuest } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AuthTab>("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const ssrIsAdminHost = useIsAdminHost();
  const [upgrading, setUpgrading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isAdminWorkspace, setIsAdminWorkspace] = useState<boolean>(ssrIsAdminHost);
  const [hostForLinks, setHostForLinks] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setHostForLinks(window.location.hostname);
    const detected =
      ssrIsAdminHost ||
      isAdminHostname(window.location.hostname) ||
      document.documentElement.getAttribute("data-admin-workspace") === "true" ||
      new URLSearchParams(window.location.search).get("workspace") === "admin";
    setIsAdminWorkspace(detected);
  }, [ssrIsAdminHost]);

  const isDemoMode = !isSupabaseConfigured();
  const defaultAuthDestination = isAdminWorkspace ? "/" : "/home";

  // Build 4 counter-drifting rows of cover & high-res portrait tiles
  const wallRows = useMemo(() => {
    const covers = DEMO_SERIES.map((s) => s.cover_url).filter(Boolean);
    const pool = [...covers, ...LOCAL_SHOWCASE_ART];
    return [0, 1, 2, 3].map((rowIdx) => {
      const shifted = pool.map((_, i) => pool[(i + rowIdx * 3) % pool.length]);
      return [...shifted, ...shifted];
    });
  }, []);

  const totalChapters = useMemo(() => {
    const count = DEMO_SERIES.reduce((sum, s) => sum + (s.chapters?.length || 0), 0);
    return count > 0 ? count : 25;
  }, []);

  const getSafeRedirect = (fallback: string) => {
    if (typeof window === "undefined") return fallback;
    try {
      const sp = new URLSearchParams(window.location.search);
      const raw = sp.get("redirect") || sp.get("returnTo") || sp.get("next");
      const safe = isSafeInternalRedirect(raw);
      if (safe && !safe.startsWith("/auth") && !safe.startsWith("/login")) {
        return safe;
      }
    } catch {}
    return fallback;
  };

  useEffect(() => {
    if (user && !isGuest) router.push(getSafeRedirect(defaultAuthDestination));
  }, [user, isGuest, router, defaultAuthDestination]);

  const onOAuthSignIn = async (provider: "google" | "discord") => {
    if (isDemoMode) {
      toast.info(
        "OAuth sign-in activates automatically once Supabase is configured in .env.local — use Demo Admin or Guest mode for local preview."
      );
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}${getSafeRedirect(defaultAuthDestination)}`,
      },
    });
    setLoading(false);
    if (error) toast.error(error.message);
  };

  const onUpgradeAccount = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUpgrading(true);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const password = String(fd.get("password"));
    const username = String(fd.get("username") || "");

    const { error } = await supabase.auth.updateUser({
      email,
      password,
      data: username ? { username } : undefined,
    });
    setUpgrading(false);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Account created! Check your email to verify — your reading progress is safe.");
    supabase.auth.getSession().then(({ data: sData }) => {
      const token = sData?.session?.access_token;
      if (!token) return;
      fetch("/api/notify-signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email, userId: user?.id, username }),
      }).catch(() => {});
    }).catch(() => {});
    router.push("/home");
  };

  const onSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const identifier = String(fd.get("email") || "");
    const password = String(fd.get("password") || "");

    if (isDemoMode) {
      const res = signInDemoAdmin(identifier, password);
      setLoading(false);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Signed in as Demo Admin");
      router.push(getSafeRedirect(isAdminWorkspace ? "/" : "/admin"));
      return;
    }

    if (typeof window !== "undefined") {
      window.localStorage.setItem(REMEMBER_ME_KEY, rememberMe ? "1" : "0");
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: identifier,
      password,
    });
    setLoading(false);
    if (error) toast.error(error.message);
    else toast.success("Welcome back");
  };

  const onQuickDemoAdminSignIn = () => {
    const res = signInDemoAdmin(
      DEMO_ADMIN_CREDENTIALS.email,
      DEMO_ADMIN_CREDENTIALS.password
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Signed in as Demo Admin");
    router.push("/admin");
  };

  const onSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const username = String(fd.get("username") || "");

    const { data, error } = await supabase.auth.signUp({
      email,
      password: String(fd.get("password")),
      options: {
        emailRedirectTo: window.location.origin,
        data: { username },
      },
    });
    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Check your email to verify your account");

    if (data?.user && data?.session?.access_token) {
      fetch("/api/notify-signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          email,
          userId: data.user.id,
          username,
        }),
      }).catch(() => {});
    }
  };

  const onGuestSignIn = async () => {
    setLoading(true);
    const error = await signInAsGuest();
    setLoading(false);
    if (error) {
      toast.error(`Guest sign-in unavailable: ${error}`);
      return;
    }
    toast.success("Reading as guest — progress is saved on this device");
    router.push("/home");
  };

  const onForgotPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password reset link sent to your email!");
      setShowForgotPassword(false);
    }
  };

  const switchTab = (tab: AuthTab) => {
    setActiveTab(tab);
    setShowForgotPassword(false);
  };

  const isSignUp = activeTab === "signup";
  const rightHeading = isGuest
    ? "Upgrade Account"
    : showForgotPassword
    ? "Reset Password"
    : isSignUp
    ? "Create Account"
    : "Welcome Back";
  const rightSubtitle = isGuest
    ? "Keep your reading progress forever across all devices."
    : showForgotPassword
    ? "We'll send a secure recovery link to your inbox."
    : isSignUp
    ? "It's free and takes less than a minute."
    : `Sign in to enter ${SITE_NAME}.`;

  if (isAdminWorkspace) {
    return (
      <div className="adm-shell min-h-[100svh] w-full bg-[var(--adm-bg-canvas)] text-[var(--adm-text-primary)] flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] space-y-6">
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <div>
                <h1 className="text-[18px] font-semibold text-[var(--adm-text-primary)] leading-tight">
                  {SITE_NAME} Studio
                </h1>
                <p className="text-[12px] text-[var(--adm-text-muted)] adm-mono">
                  admin.vnrscans.com · Staff Access
                </p>
              </div>
            </div>
            <a
              href={publicReaderHref("/home", hostForLinks)}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              Public Reader
            </a>
          </header>

          <div className="rounded-xl border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] p-6 shadow-lg space-y-5">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold text-[var(--adm-text-primary)]">
                {showForgotPassword ? "Reset staff password" : "Sign in to Content Studio"}
              </h2>
              <p className="text-[13px] text-[var(--adm-text-secondary)]">
                {showForgotPassword
                  ? "Enter your staff email to receive a password recovery link."
                  : "Requires verified Administrator, Moderator, or Uploader clearance."}
              </p>
            </div>

            {showForgotPassword ? (
              <form onSubmit={onForgotPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="studio-forgot-email" className="text-[13px] font-medium text-[var(--adm-text-primary)]">
                    Staff Email
                  </Label>
                  <Input
                    id="studio-forgot-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    placeholder="staff@vnrscans.com"
                    className="h-11 rounded-lg border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] text-sm text-[var(--adm-text-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="adm-btn adm-btn-primary w-full h-11 justify-center font-semibold cursor-pointer"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>Send Recovery Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="adm-btn adm-btn-ghost w-full justify-center text-xs cursor-pointer"
                >
                  Back to Studio Sign-In
                </button>
              </form>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onOAuthSignIn("google")}
                    className="adm-btn adm-btn-secondary h-10 justify-center gap-2 cursor-pointer"
                  >
                    <GoogleGlyph />
                    <span>Google</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onOAuthSignIn("discord")}
                    className="adm-btn adm-btn-secondary h-10 justify-center gap-2 cursor-pointer"
                  >
                    <DiscordGlyph />
                    <span>Discord</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-[var(--adm-border-subtle)]" />
                  <span className="text-xs font-mono text-[var(--adm-text-muted)]">
                    OR EMAIL
                  </span>
                  <span className="h-px flex-1 bg-[var(--adm-border-subtle)]" />
                </div>

                <form onSubmit={onSignIn} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="studio-signin-email" className="text-[13px] font-medium text-[var(--adm-text-primary)]">
                      Staff Email
                    </Label>
                    <Input
                      id="studio-signin-email"
                      name="email"
                      type={isDemoMode ? "text" : "email"}
                      autoComplete="username"
                      required
                      placeholder="admin@vnrscans.com"
                      className="h-11 rounded-lg border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] text-sm text-[var(--adm-text-primary)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="studio-signin-password" className="text-[13px] font-medium text-[var(--adm-text-primary)]">
                        Password
                      </Label>
                      <button
                        type="button"
                        onClick={() => setShowForgotPassword(true)}
                        className="text-xs font-medium text-[var(--adm-accent)] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="studio-signin-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        minLength={6}
                        placeholder="Enter password"
                        className="h-11 rounded-lg border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] pr-11 text-sm text-[var(--adm-text-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-[var(--adm-text-muted)] hover:text-[var(--adm-text-primary)] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <Checkbox
                      id="studio-remember-me"
                      aria-label="Remember session for 2 weeks"
                      checked={rememberMe}
                      onCheckedChange={(v) => setRememberMe(v === true)}
                    />
                    <Label
                      htmlFor="studio-remember-me"
                      className="cursor-pointer text-xs font-medium text-[var(--adm-text-secondary)] select-none"
                    >
                      Remember session for 2 weeks
                    </Label>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="adm-btn adm-btn-primary w-full h-11 justify-center font-semibold cursor-pointer"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>Sign In to Studio</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-[100svh] w-full overflow-x-clip bg-background text-foreground">
      {/* ─── Left Showcase Panel (Desktop Split-Screen 55%) ─── */}
      <aside
        aria-label={`${SITE_NAME} highlights`}
        className="relative hidden lg:flex lg:w-[55%] flex-col justify-between overflow-hidden border-r border-white/[0.08] bg-[var(--background)] p-10 xl:p-14"
      >
        {/* Tilted Counter-Drifting Cover & Portrait Mosaic Wall */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-24 flex flex-col justify-center gap-4 -rotate-12 scale-110 opacity-45"
        >
          {wallRows.map((row, rowIdx) => (
            <div
              key={rowIdx}
              className={`flex w-max gap-4 ${
                rowIdx % 2 === 0 ? "auth-wall-row-left" : "auth-wall-row-right"
              }`}
            >
              {row.map((src, tileIdx) => (
                <div
                  key={`${rowIdx}-${tileIdx}`}
                  className="h-[190px] w-[132px] xl:h-[220px] xl:w-[152px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-neutral-900 shadow-xl"
                >
                  <img
                    src={src}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Multi-Stop Editorial Scrims + Theme Accent Corner Wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(125deg, rgba(6,6,10,0.92) 0%, rgba(6,6,10,0.72) 48%, rgba(6,6,10,0.92) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 22% 18%, color-mix(in srgb, var(--accent-primary) 24%, transparent), transparent 68%), radial-gradient(ellipse 55% 45% at 82% 84%, color-mix(in srgb, var(--accent-highlight) 14%, transparent), transparent 70%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[var(--background)] to-transparent"
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            href="/home"
            className="inline-flex items-center gap-2 rounded-full transition-opacity hover:opacity-90"
          >
            <BrandLogo size="md" withWordmark />
          </Link>
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/45 px-3.5 py-1.5 text-xs font-medium text-neutral-300 backdrop-blur-md transition-colors hover:text-white"
          >
            <Compass className="h-3.5 w-3.5 text-primary" />
            Back to Home
          </Link>
        </div>

        {/* Middle Headline & Frosted Feature Highlights */}
        <div className="relative z-10 max-w-lg space-y-7 my-auto py-8">
          <div className="space-y-3">
            <h1 className="text-4xl xl:text-5xl font-black tracking-tight text-white leading-[1.05]">
              {isSignUp ? `Join ${SITE_NAME}.` : "Welcome back, Reader."}
            </h1>
            <p className="text-[15px] leading-relaxed text-neutral-300">
              {isSignUp
                ? "Start building your synced reading library with crisp HD scans."
                : "Pick up right where you left off across every chapter and device."}
            </p>
          </div>

          <ul className="hidden [@media(min-height:760px)]:block rounded-2xl border border-white/12 bg-[var(--surface-1)]/78 backdrop-blur-md p-5 space-y-3.5 shadow-2xl">
            {FEATURE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-center gap-3.5">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${item.bg}`}
                  >
                    <Icon className={`h-4 w-4 ${item.color}`} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white leading-tight">
                      {item.title}
                    </p>
                    <p className="text-xs text-neutral-400 leading-snug mt-0.5">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Bottom Platform Capability Row (Honest non-fabricated copy per BRAND.md) */}
        <div className="relative z-10 hidden [@media(min-height:660px)]:grid grid-cols-3 gap-6 max-w-md pt-4 border-t border-white/10">
          <div>
            <p className="text-2xl xl:text-3xl font-bold text-white tabular-nums">
              24
            </p>
            <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-neutral-400">
              Reader Themes
            </p>
          </div>
          <div>
            <p className="text-2xl xl:text-3xl font-bold text-white tabular-nums">
              Sync
            </p>
            <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-neutral-400">
              Cross-Device
            </p>
          </div>
          <div>
            <p className="text-2xl xl:text-3xl font-bold text-[var(--accent-highlight)] tabular-nums">
              HD
            </p>
            <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-neutral-400">
              Vertical Scans
            </p>
          </div>
        </div>
      </aside>

      {/* ─── Right Auth Column (45% Desktop / Full Mobile) ─── */}
      <div
        className="relative flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8 lg:px-10 overflow-y-auto overscroll-contain safe-area-top safe-area-bottom"
        style={{
          background:
            "radial-gradient(ellipse 85% 60% at 50% 6%, color-mix(in srgb, var(--accent-primary) 24%, transparent), var(--background) 68%)",
        }}
      >
        {/* Cozy Warm Pendant Glow on Tablet Viewports */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:block lg:hidden absolute inset-x-0 top-0 h-[360px]"
          style={{
            background:
              "radial-gradient(ellipse 52% 72% at 50% 10%, color-mix(in srgb, var(--accent-highlight) 20%, transparent), transparent 72%)",
          }}
        />

        <div className="relative z-10 w-full max-w-[432px] my-auto">
          {/* Mobile / Tablet Brand Emblem */}
          <div className="mb-6 flex justify-center lg:hidden">
            <Link href="/home" className="transition-opacity hover:opacity-90">
              <BrandLogo size="lg" withWordmark />
            </Link>
          </div>

          {/* Auth Title Header */}
          <div className="mb-5 flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="flex items-center gap-2.5">
              {isSignUp && !isGuest ? (
                <UserPlus className="h-6 w-6 text-[var(--accent-secondary)] shrink-0" />
              ) : (
                <LogIn className="h-6 w-6 text-primary shrink-0" />
              )}
              <h2 className="text-2xl font-bold tracking-[-0.015em] text-white">
                {rightHeading}
              </h2>
            </div>
            <p className="mt-1.5 text-sm text-neutral-400">{rightSubtitle}</p>
          </div>

          {/* Segmented Pill Tab Switcher (hidden for Guest Upgrade) */}
          {!isGuest && (
            <div
              role="tablist"
              aria-label="Account"
              className="mb-5 grid grid-cols-2 rounded-full border border-white/10 bg-[var(--surface-1)] p-1 shadow-inner"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "signin"}
                onClick={() => switchTab("signin")}
                className={`flex h-9 items-center justify-center gap-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === "signin"
                    ? "bg-[var(--surface-2)] text-foreground shadow-md ring-1 ring-primary/35"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                <LogIn className="h-3.5 w-3.5 text-primary" />
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "signup"}
                onClick={() => switchTab("signup")}
                className={`flex h-9 items-center justify-center gap-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === "signup"
                    ? "bg-[var(--surface-2)] text-foreground shadow-md ring-1 ring-[var(--accent-secondary)]/40"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                Sign Up
              </button>
            </div>
          )}

          {/* Main Elevated Auth Card */}
          <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/92 lg:bg-[var(--surface-1)] backdrop-blur-md lg:backdrop-blur-none p-5 sm:p-6 shadow-2xl">
            {isGuest ? (
              <>
                <div className="mb-5 rounded-xl border border-primary/30 bg-primary/10 p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">
                    Reading as Guest
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-300">
                    Add an email &amp; password to keep your progress forever and sync across devices.
                  </p>
                </div>
                <form onSubmit={onUpgradeAccount} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="upgrade-username" className="text-[13px] font-medium text-neutral-200">
                      Username
                    </Label>
                    <div className="group relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                      <Input
                        name="username"
                        required
                        minLength={3}
                        placeholder="Choose a username"
                        id="upgrade-username"
                        className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="upgrade-email" className="text-[13px] font-medium text-neutral-200">
                      Email Address
                    </Label>
                    <div className="group relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                      <Input
                        name="email"
                        type="email"
                        required
                        placeholder="hero@example.com"
                        id="upgrade-email"
                        className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="upgrade-password" className="text-[13px] font-medium text-neutral-200">
                      Password
                    </Label>
                    <div className="group relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                      <Input
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        placeholder="Min. 6 characters"
                        id="upgrade-password"
                        className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 pr-12 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-neutral-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={upgrading}
                    className="group h-12 w-full rounded-xl bg-primary text-primary-foreground hover:opacity-95 text-[15px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    style={{ boxShadow: "0 10px 28px var(--accent-glow)" }}
                  >
                    {upgrading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating account...
                      </>
                    ) : (
                      <>
                        Keep Progress &amp; Create Account
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : showForgotPassword ? (
              <form onSubmit={onForgotPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email" className="text-[13px] font-medium text-neutral-200">
                    Email Address
                  </Label>
                  <div className="group relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                    <Input
                      name="email"
                      type="email"
                      required
                      placeholder="hero@example.com"
                      id="forgot-email"
                      className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  id="forgot-submit-btn"
                  className="group h-12 w-full rounded-xl bg-primary text-primary-foreground hover:opacity-95 text-[15px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  style={{ boxShadow: "0 10px 28px var(--accent-glow)" }}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Send Recovery Link
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="flex w-full items-center justify-center gap-2 py-1 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Log In
                </button>
              </form>
            ) : (
              <>
                {/* 2-Column OAuth Buttons (KaynScans Style) */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onOAuthSignIn("google")}
                    className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-3 text-sm font-medium text-neutral-200 transition-all hover:bg-white/[0.07] hover:text-white cursor-pointer disabled:opacity-60"
                  >
                    <GoogleGlyph />
                    Google
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onOAuthSignIn("discord")}
                    className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-3 text-sm font-medium text-neutral-200 transition-all hover:bg-white/[0.07] hover:text-white cursor-pointer disabled:opacity-60"
                  >
                    <DiscordGlyph />
                    Discord
                  </button>
                </div>

                {/* Horizontal Rule Divider */}
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/10" />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                    OR CONTINUE WITH EMAIL
                  </span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                {activeTab === "signin" ? (
                  <form onSubmit={onSignIn} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="signin-email" className="text-[13px] font-medium text-neutral-200">
                        {isDemoMode ? "Email or Admin ID" : "Email Address"}
                      </Label>
                      <div className="group relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                        <Input
                          name="email"
                          type={isDemoMode ? "text" : "email"}
                          autoComplete="username"
                          required
                          placeholder={isDemoMode ? DEMO_ADMIN_CREDENTIALS.email : "hero@example.com"}
                          id="signin-email"
                          className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="signin-password" className="text-[13px] font-medium text-neutral-200">
                          Password
                        </Label>
                        <button
                          type="button"
                          onClick={() => setShowForgotPassword(true)}
                          className="text-xs font-medium text-primary hover:opacity-80 transition-opacity cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="group relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                        <Input
                          name="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          required
                          minLength={6}
                          placeholder="Enter your password"
                          id="signin-password"
                          className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 pr-12 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-neutral-400 hover:text-white transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <Checkbox
                        id="remember-me"
                        aria-label="Remember me for 2 weeks"
                        checked={rememberMe}
                        onCheckedChange={(v) => setRememberMe(v === true)}
                        className="border-white/25 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=checked]:border-primary"
                      />
                      <Label
                        htmlFor="remember-me"
                        className="cursor-pointer text-xs font-medium text-neutral-300 select-none"
                      >
                        Remember me for 2 weeks
                      </Label>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      id="signin-submit-btn"
                      className="group h-12 w-full rounded-xl bg-primary text-primary-foreground hover:opacity-95 text-[15px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      style={{ boxShadow: "0 10px 28px var(--accent-glow)" }}
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Enter {SITE_NAME}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>

                    {isDemoMode && (
                      <div className="mt-2 rounded-xl border border-primary/30 bg-primary/10 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase tracking-wider text-primary">
                            Demo Admin Access
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            Local preview only
                          </span>
                        </div>
                        <div className="space-y-1 font-mono text-[11px] text-neutral-200">
                          <div>
                            ID:{" "}
                            <span className="text-white select-all">
                              {DEMO_ADMIN_CREDENTIALS.email}
                            </span>{" "}
                            <span className="text-neutral-400">(or </span>
                            <span className="text-white select-all">
                              {DEMO_ADMIN_CREDENTIALS.username}
                            </span>
                            <span className="text-neutral-400">)</span>
                          </div>
                          <div>
                            Password:{" "}
                            <span className="text-white select-all">
                              {DEMO_ADMIN_CREDENTIALS.password}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={onQuickDemoAdminSignIn}
                          className="w-full rounded-lg border border-primary/40 bg-primary/20 hover:bg-primary/30 py-2 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          Sign in as Demo Admin
                        </button>
                      </div>
                    )}
                  </form>
                ) : (
                  <form onSubmit={onSignUp} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-username" className="text-[13px] font-medium text-neutral-200">
                        Username
                      </Label>
                      <div className="group relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                        <Input
                          name="username"
                          required
                          minLength={3}
                          placeholder="Choose a username"
                          id="signup-username"
                          className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="signup-email" className="text-[13px] font-medium text-neutral-200">
                        Email Address
                      </Label>
                      <div className="group relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                        <Input
                          name="email"
                          type="email"
                          required
                          placeholder="hero@example.com"
                          id="signup-email"
                          className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="signup-password" className="text-[13px] font-medium text-neutral-200">
                        Password
                      </Label>
                      <div className="group relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500 transition-colors group-focus-within:text-primary" />
                        <Input
                          name="password"
                          type={showSignUpPassword ? "text" : "password"}
                          required
                          minLength={6}
                          placeholder="Create a strong password"
                          id="signup-password"
                          className="h-12 rounded-xl border-white/12 bg-white/[0.04] pl-11 pr-12 text-sm text-white placeholder:text-neutral-500 focus-visible:bg-white/[0.06] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                          aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                          className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-neutral-400 hover:text-white transition-colors cursor-pointer"
                        >
                          {showSignUpPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      id="signup-submit-btn"
                      className="group h-12 w-full rounded-xl bg-primary text-primary-foreground hover:opacity-95 text-[15px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      style={{ boxShadow: "0 10px 28px var(--accent-glow)" }}
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Create Account
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {/* Below-Card Switch, Guest Entry & Legal Copy */}
          <div className="mt-5 space-y-3 text-center">
            {!isGuest && (
              <p className="text-xs sm:text-sm text-neutral-400">
                {activeTab === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() => switchTab(activeTab === "signin" ? "signup" : "signin")}
                  className="font-semibold text-primary hover:opacity-80 transition-opacity cursor-pointer"
                >
                  {activeTab === "signin" ? "Sign Up" : "Log In"}
                </button>
                <span className="mx-1.5 text-neutral-600">or</span>
                <button
                  type="button"
                  onClick={onGuestSignIn}
                  disabled={loading}
                  className="inline-flex items-center gap-1 font-semibold text-neutral-200 hover:text-white underline underline-offset-4 decoration-white/25 hover:decoration-primary transition-colors cursor-pointer disabled:opacity-60"
                >
                  <UserRound className="h-3.5 w-3.5 text-primary" />
                  Continue as Guest
                </button>
              </p>
            )}

            <p className="text-[11px] leading-relaxed text-neutral-500">
              By continuing, you agree to {SITE_NAME}&apos;s{" "}
              <Link href="/terms" className="underline underline-offset-2 hover:text-white transition-colors">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline underline-offset-2 hover:text-white transition-colors">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
