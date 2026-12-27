"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  KeyRound,
  Loader2,
  MonitorSmartphone,
  Plug,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  TrackerBrandLogo,
  type TrackerProviderId,
} from "@/components/series/ExternalTrackerLogos";

type ProviderId = "discord" | "anilist" | "comick" | "mal" | "mangabaka" | "toraka";
type ConflictMode = "RemoteWins" | "LocalWins";

interface ProviderState {
  connected: boolean;
  username?: string;
  lastSync?: string;
  syncEnabled: boolean;
  conflictMode: ConflictMode;
  syncComments: boolean;
}

interface IntegrationsState {
  providers: Record<ProviderId, ProviderState>;
  revokedApps: string[];
}

interface ProviderConfig {
  id: ProviderId;
  name: string;
  initial: string;
  color: string;
  description: string;
  syncLabel: string;
  supportsListImport: boolean;
  supportsComments: boolean;
}

const PROVIDERS: ProviderConfig[] = [
  {
    id: "discord",
    name: "Discord",
    initial: "D",
    color: "#5865F2",
    description: "Link your Discord account for profile presence and server role sync.",
    syncLabel: "Sync profile presence & roles",
    supportsListImport: false,
    supportsComments: false,
  },
  {
    id: "anilist",
    name: "AniList",
    initial: "A",
    color: "#02A9FF",
    description: "Two-way reading progress sync with your AniList manga lists.",
    syncLabel: "Sync reading progress",
    supportsListImport: true,
    supportsComments: false,
  },
  {
    id: "comick",
    name: "Comick",
    initial: "C",
    color: "#F59E0B",
    description: "Import bookmarks and keep chapter progress aligned with Comick.",
    syncLabel: "Sync reading progress",
    supportsListImport: true,
    supportsComments: false,
  },
  {
    id: "mal",
    name: "MyAnimeList",
    initial: "M",
    color: "#2E51A2",
    description: "Mirror your manga list status and chapters with MyAnimeList.",
    syncLabel: "Sync reading progress",
    supportsListImport: true,
    supportsComments: false,
  },
  {
    id: "mangabaka",
    name: "MangaBaka",
    initial: "B",
    color: "#8B5CF6",
    description: "Keep your library, list status and ratings in sync with MangaBaka.",
    syncLabel: "Sync library & ratings",
    supportsListImport: true,
    supportsComments: false,
  },
  {
    id: "toraka",
    name: "Toraka",
    initial: "T",
    color: "#F97316",
    description: "Sync Toraka comments and reviews with your MommyScans activity.",
    syncLabel: "Sync reading progress",
    supportsListImport: false,
    supportsComments: true,
  },
];

const STORAGE_KEY = "vnr_profile_integrations_v1";

function defaultProviderState(connected = false): ProviderState {
  return {
    connected,
    username: undefined,
    lastSync: undefined,
    syncEnabled: true,
    conflictMode: "RemoteWins",
    syncComments: true,
  };
}

function defaultState(): IntegrationsState {
  const demo = !isSupabaseConfigured();
  const now = new Date().toISOString();
  const providers = {} as Record<ProviderId, ProviderState>;
  for (const p of PROVIDERS) {
    providers[p.id] = defaultProviderState(demo && p.id === "discord");
  }
  if (demo) {
    providers.discord.username = "vnrbl0";
    providers.discord.lastSync = now;
  }
  return { providers, revokedApps: [] };
}

function mergeState(raw: any): IntegrationsState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  if (raw.providers && typeof raw.providers === "object") {
    for (const p of PROVIDERS) {
      const incoming = raw.providers[p.id];
      if (!incoming || typeof incoming !== "object") continue;
      const fallback = base.providers[p.id];
      base.providers[p.id] = {
        connected: Boolean(incoming.connected),
        username: typeof incoming.username === "string" ? incoming.username : undefined,
        lastSync: typeof incoming.lastSync === "string" ? incoming.lastSync : undefined,
        syncEnabled:
          typeof incoming.syncEnabled === "boolean" ? incoming.syncEnabled : fallback.syncEnabled,
        conflictMode:
          incoming.conflictMode === "LocalWins" || incoming.conflictMode === "RemoteWins"
            ? incoming.conflictMode
            : "RemoteWins",
        syncComments:
          typeof incoming.syncComments === "boolean"
            ? incoming.syncComments
            : fallback.syncComments,
      };
    }
  }
  base.revokedApps = Array.isArray(raw.revokedApps)
    ? raw.revokedApps.filter((x: unknown): x is string => typeof x === "string")
    : [];
  return base;
}

function loadLocalState(): IntegrationsState {
  if (typeof window === "undefined") return defaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return mergeState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

function formatLastSync(iso?: string): string {
  if (!iso) return "Never synced";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never synced";
  const diffSec = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
        checked
          ? "border-purple-400/60 bg-purple-600"
          : "border-white/15 bg-white/[0.08]"
      }`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
          checked ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

export function ProfileIntegrationsContent() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<IntegrationsState>(() => defaultState());
  const [hydrated, setHydrated] = useState(false);
  const [pendingUnlink, setPendingUnlink] = useState<ProviderId | null>(null);
  const [importingId, setImportingId] = useState<ProviderId | null>(null);
  const [syncingId, setSyncingId] = useState<ProviderId | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<string | null>(null);
  const [mbModalOpen, setMbModalOpen] = useState(false);
  const [mbTokenInput, setMbTokenInput] = useState("");
  const [mbConnecting, setMbConnecting] = useState(false);
  const [mbOauthConfigured, setMbOauthConfigured] = useState(false);

  const getSessionBearer = async (): Promise<string | null> => {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token ?? null;
  };

  // Hydrate from Supabase + verify live MangaBaka vault status; falls back to localStorage seamlessly.
  useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    setState(loadLocalState());

    // Show toast if returning from OAuth 2.0 PKCE callback
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const mbResult = sp.get("mangabaka");
      if (mbResult === "connected") {
        toast.success("MangaBaka account connected via OAuth 2.0");
        window.history.replaceState({}, "", window.location.pathname);
      } else if (mbResult === "error") {
        toast.error(sp.get("reason") || "MangaBaka OAuth sign-in failed");
        window.history.replaceState({}, "", window.location.pathname);
      }
    }

    if (userId && isSupabaseConfigured() && !userId.startsWith("demo-")) {
      (async () => {
        try {
          const token = await getSessionBearer();
          const [{ data, error }, mbRes] = await Promise.all([
            (supabase.from("profile_integrations") as any)
              .select("state")
              .eq("user_id", userId)
              .maybeSingle(),
            fetch("/api/integrations/mangabaka", {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            })
              .then((r) => r.json() as Promise<any>)
              .catch(() => null),
          ]);
          let merged = !error && data?.state ? mergeState(data.state) : loadLocalState();
          if (mbRes) {
            setMbOauthConfigured(Boolean(mbRes.oauthConfigured));
            merged = {
              ...merged,
              providers: {
                ...merged.providers,
                mangabaka: {
                  ...merged.providers.mangabaka,
                  connected: Boolean(mbRes.connected),
                  username: mbRes.username || merged.providers.mangabaka.username,
                  lastSync: mbRes.lastSync || merged.providers.mangabaka.lastSync,
                },
              },
            };
          }
          if (!cancelled) setState(merged);
        } catch {
          // Table may not be migrated yet; local state still works.
        }
        if (!cancelled) setHydrated(true);
      })();
    } else {
      setHydrated(true);
    }
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
    if (userId && isSupabaseConfigured() && !userId.startsWith("demo-")) {
      const timer = window.setTimeout(async () => {
        try {
          const token = await getSessionBearer();
          if (token) {
            await fetch("/api/integrations/mangabaka", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ action: "save_state", state }),
            });
          } else {
            await (supabase.from("profile_integrations") as any).upsert(
              { user_id: userId, state, updated_at: new Date().toISOString() },
              { onConflict: "user_id" }
            );
          }
        } catch {}
      }, 500);
      return () => window.clearTimeout(timer);
    }
  }, [state, hydrated, userId]);

  const updateProvider = (id: ProviderId, patch: Partial<ProviderState>) => {
    setState((prev) => ({
      ...prev,
      providers: {
        ...prev.providers,
        [id]: { ...prev.providers[id], ...patch },
      },
    }));
  };

  const connectedCount = useMemo(
    () => PROVIDERS.filter((p) => state.providers[p.id].connected).length,
    [state]
  );

  const suggestedUsername = useMemo(() => {
    const meta = (user?.user_metadata || {}) as Record<string, any>;
    const name =
      (typeof meta.username === "string" && meta.username) ||
      (typeof meta.preferred_username === "string" && meta.preferred_username) ||
      (typeof user?.email === "string" && user.email.split("@")[0]) ||
      "reader";
    return String(name).replace(/^@/, "").slice(0, 32);
  }, [user]);

  const handleConnect = (provider: ProviderConfig) => {
    if (provider.id === "mangabaka") {
      if (!userId || userId.startsWith("demo-")) {
        toast.info("Sign in to your MommyScans account to link MangaBaka.");
        return;
      }
      setMbTokenInput("");
      setMbModalOpen(true);
      return;
    }
    updateProvider(provider.id, {
      connected: true,
      username: suggestedUsername || "reader",
      lastSync: new Date().toISOString(),
    });
    toast.success(`${provider.name} saved (preview)`, {
      description: "Saved in your profile settings. Live two-way API sync is active on MangaBaka.",
    });
  };

  const handleConnectMangaBakaPat = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanToken = mbTokenInput.trim();
    if (!cleanToken.startsWith("mb-")) {
      toast.error("Enter a valid MangaBaka Personal Access Token starting with mb-");
      return;
    }
    try {
      setMbConnecting(true);
      const bearer = await getSessionBearer();
      if (!bearer) throw new Error("Sign in first to connect MangaBaka.");
      const res = await fetch("/api/integrations/mangabaka", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({ action: "connect_pat", token: cleanToken }),
      });
      const json = (await res.json()) as any;
      if (!res.ok) throw new Error(json?.error || "Failed to connect MangaBaka token");

      updateProvider("mangabaka", {
        connected: true,
        username: json.username,
        lastSync: json.lastSync,
      });
      setMbTokenInput("");
      setMbModalOpen(false);
      toast.success(`Connected to MangaBaka as @${json.username}`, {
        description: "Token verified against api.mangabaka.org and stored encrypted server-side.",
      });
    } catch (err: any) {
      toast.error(err?.message || "Could not connect MangaBaka");
    } finally {
      setMbConnecting(false);
    }
  };

  const handleStartMangaBakaOAuth = async () => {
    try {
      setMbConnecting(true);
      const bearer = await getSessionBearer();
      if (!bearer) throw new Error("Sign in first to connect MangaBaka.");
      const res = await fetch("/api/integrations/mangabaka/oauth/start", {
        method: "POST",
        headers: { Authorization: `Bearer ${bearer}` },
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json?.authorizeUrl) {
        throw new Error(json?.error || "OAuth start failed");
      }
      window.location.href = json.authorizeUrl;
    } catch (err: any) {
      toast.error(err?.message || "Could not start MangaBaka OAuth");
      setMbConnecting(false);
    }
  };

  const handleUnlink = async (provider: ProviderConfig) => {
    if (pendingUnlink !== provider.id) {
      setPendingUnlink(provider.id);
      window.setTimeout(
        () => setPendingUnlink((cur) => (cur === provider.id ? null : cur)),
        3200
      );
      return;
    }
    if (provider.id === "mangabaka") {
      try {
        const bearer = await getSessionBearer();
        if (bearer) {
          await fetch("/api/integrations/mangabaka", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${bearer}`,
            },
            body: JSON.stringify({ action: "unlink" }),
          });
        }
      } catch {}
    }
    updateProvider(provider.id, {
      connected: false,
      username: undefined,
      lastSync: undefined,
      conflictMode: "RemoteWins",
    });
    setPendingUnlink(null);
    toast.success(`${provider.name} unlinked`);
  };

  const handleSyncNow = async (provider: ProviderConfig) => {
    if (syncingId) return;
    setSyncingId(provider.id);
    if (provider.id === "mangabaka") {
      try {
        const bearer = await getSessionBearer();
        if (!bearer) throw new Error("Sign in required.");
        const res = await fetch("/api/integrations/mangabaka", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${bearer}`,
          },
          body: JSON.stringify({
            action: "sync_now",
            conflictMode: state.providers.mangabaka.conflictMode,
          }),
        });
        const json = (await res.json()) as any;
        if (!res.ok) throw new Error(json?.error || "Sync failed");
        updateProvider("mangabaka", { lastSync: json.lastSync || new Date().toISOString() });
        toast.success("Synced with MangaBaka", {
          description: json.pushWarning
            ? `Pulled ${json.pulledCount} series (${json.pushWarning}).`
            : `Pulled ${json.pulledCount} · Pushed ${json.pushedCount} library entries.`,
        });
      } catch (err: any) {
        toast.error(err?.message || "MangaBaka sync failed");
      } finally {
        setSyncingId(null);
      }
      return;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 850));
    updateProvider(provider.id, { lastSync: new Date().toISOString() });
    setSyncingId(null);
    toast.success("Sync settings saved (preview)", {
      description: `No data was sent to ${provider.name} yet.`,
    });
  };

  const handleImportList = async (provider: ProviderConfig) => {
    if (importingId) return;
    setImportingId(provider.id);
    if (provider.id === "mangabaka") {
      try {
        const bearer = await getSessionBearer();
        if (!bearer) throw new Error("Sign in required.");
        const res = await fetch("/api/integrations/mangabaka", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${bearer}`,
          },
          body: JSON.stringify({
            action: "import_list",
            conflictMode: state.providers.mangabaka.conflictMode,
          }),
        });
        const json = (await res.json()) as any;
        if (!res.ok) throw new Error(json?.error || "Import failed");
        updateProvider("mangabaka", { lastSync: json.lastSync || new Date().toISOString() });
        toast.success(
          `Imported ${json.importedCount} matched series from MangaBaka`,
          {
            description:
              json.remoteTotal > 0
                ? `${json.importedCount} of ${json.remoteTotal} MangaBaka entries matched MommyScans titles.`
                : "Your MangaBaka library is currently empty.",
          }
        );
      } catch (err: any) {
        toast.error(err?.message || "MangaBaka list import failed");
      } finally {
        setImportingId(null);
      }
      return;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
    updateProvider(provider.id, { lastSync: new Date().toISOString() });
    setImportingId(null);
    toast.success("Import request saved (preview)", {
      description: `No list was imported from ${provider.name} yet.`,
    });
  };

  const connectedApps = useMemo(() => {
    const apps: Array<{
      id: string;
      name: string;
      detail: string;
      provider?: ProviderConfig;
    }> = [
      {
        id: "web-reader",
        name: "MommyScans Web Reader",
        detail: "This browser · Active session",
      },
    ];
    for (const p of PROVIDERS) {
      const ps = state.providers[p.id];
      if (!ps.connected) continue;
      apps.push({
        id: `provider-${p.id}`,
        name: `${p.name} Link`,
        detail: `Preview link as @${ps.username || "reader"} · Last saved ${formatLastSync(ps.lastSync)}`,
        provider: p,
      });
    }
    return apps.filter((app) => !state.revokedApps.includes(app.id));
  }, [state]);

  const handleRevokeApp = (appId: string, provider?: ProviderConfig) => {
    if (pendingRevoke !== appId) {
      setPendingRevoke(appId);
      window.setTimeout(
        () => setPendingRevoke((cur) => (cur === appId ? null : cur)),
        3200
      );
      return;
    }
    if (provider) {
      updateProvider(provider.id, {
        connected: false,
        username: undefined,
        lastSync: undefined,
      });
    } else {
      setState((prev) => ({
        ...prev,
        revokedApps: Array.from(new Set([...prev.revokedApps, appId])),
      }));
    }
    setPendingRevoke(null);
    toast.success("Access revoked");
  };

  return (
    <div className="min-h-screen pb-24">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to profile
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-xl sm:text-2xl font-black text-white">
              <Plug className="h-5 w-5 text-purple-300" />
              Integrations
            </h1>
            <p className="mt-1 text-xs text-neutral-400">
              Connect your reading trackers and sync services. {connectedCount} of {PROVIDERS.length} connected.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Secured with account linking
          </span>
        </div>

        <div className="rounded-2xl border border-teal-400/25 bg-teal-500/10 px-4 py-3 text-xs leading-relaxed text-teal-100">
          <span className="font-bold">Live two-way sync active on MangaBaka:</span>{" "}
          Link your real MangaBaka account via Personal Access Token (<code className="font-mono">mb-...</code>)
          or OAuth 2.0 + PKCE to import your reading list and sync chapter progress. Other tracker cards store
          preferences locally until OAuth credentials are enabled.
        </div>

        <div className="space-y-3">
          {PROVIDERS.map((provider) => {
            const ps = state.providers[provider.id];
            const isUnlinking = pendingUnlink === provider.id;
            const isImporting = importingId === provider.id;
            const isSyncing = syncingId === provider.id;
            const controlsDimmed = !ps.connected;

            return (
              <section
                key={provider.id}
                className={`rounded-2xl border bg-[#121218] p-4 transition-colors sm:p-5 ${
                  ps.connected ? "border-purple-500/30" : "border-white/10"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] text-foreground shadow-inner"
                      style={{
                        background: `linear-gradient(135deg, ${provider.color}26, ${provider.color}10)`,
                      }}
                    >
                      {provider.id === "discord" ? (
                        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden="true">
                          <path
                            d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.01.06.02.09.01 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02ZM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12Zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12Z"
                            fill="#5865F2"
                          />
                        </svg>
                      ) : (
                        <TrackerBrandLogo
                          providerId={provider.id as TrackerProviderId}
                          className="h-[22px] w-[22px]"
                        />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-white sm:text-base">
                          {provider.name}
                        </h2>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${
                            ps.connected
                              ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                              : "border-white/12 bg-white/[0.04] text-neutral-400"
                          }`}
                        >
                          {ps.connected ? "Connected" : "Not connected"}
                        </span>
                      </div>
                      <p className="mt-1 max-w-xl text-xs leading-relaxed text-neutral-400">
                        {provider.description}
                      </p>
                      {ps.connected && (
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-neutral-400">
                          <span className="text-neutral-200">@{ps.username || "reader"}</span>
                          <span>Last sync: {formatLastSync(ps.lastSync)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {ps.connected ? (
                      <>
                        {ps.syncEnabled && (
                          <button
                            type="button"
                            onClick={() => void handleSyncNow(provider)}
                            disabled={isSyncing}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-neutral-200 transition-colors hover:bg-white/[0.1] disabled:opacity-50 cursor-pointer"
                          >
                            {isSyncing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            Sync now
                          </button>
                        )}
                        {provider.supportsListImport && (
                          <button
                            type="button"
                            onClick={() => void handleImportList(provider)}
                            disabled={isImporting}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-neutral-200 transition-colors hover:bg-white/[0.1] disabled:opacity-50 cursor-pointer"
                          >
                            {isImporting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            {isImporting ? "Importing..." : "Import list"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUnlink(provider)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            isUnlinking
                              ? "border-rose-400/50 bg-rose-600 text-white"
                              : "border-rose-400/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                          }`}
                        >
                          <Unplug className="h-3.5 w-3.5" />
                          {isUnlinking ? "Confirm unlink" : "Unlink"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleConnect(provider)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 px-4 py-1.5 text-[11px] font-bold text-white shadow transition-colors hover:bg-purple-500 cursor-pointer"
                      >
                        <Plug className="h-3.5 w-3.5" />
                        Connect
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className={`mt-4 grid gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-3 sm:grid-cols-2 ${
                    controlsDimmed ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-neutral-200">
                        {provider.syncLabel}
                      </div>
                      <p className="mt-0.5 text-[11px] text-neutral-500">
                        Automatically push changes when you read or update your library.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={ps.syncEnabled}
                      onChange={(next) => updateProvider(provider.id, { syncEnabled: next })}
                      disabled={!ps.connected}
                      label={`${provider.name} sync`}
                    />
                  </div>

                  {provider.supportsComments ? (
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-neutral-200">
                          Sync comments &amp; reviews
                        </div>
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          Mirror Toraka comments and reviews with your MommyScans activity.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={ps.syncComments}
                        onChange={(next) =>
                          updateProvider(provider.id, { syncComments: next })
                        }
                        disabled={!ps.connected}
                        label={`${provider.name} comment and review sync`}
                      />
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-neutral-200">
                          Conflict handling
                        </div>
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          Choose what wins when progress differs on both sides.
                        </p>
                      </div>
                    </div>
                  )}

                  {!provider.supportsComments && (
                    <div className="sm:col-span-2">
                      <div className="inline-flex w-full rounded-xl border border-white/10 bg-black/30 p-1 sm:w-auto">
                        {(
                          [
                            {
                              id: "RemoteWins" as ConflictMode,
                              label: "Keep remote",
                              hint: "Remote progress wins conflicts",
                            },
                            {
                              id: "LocalWins" as ConflictMode,
                              label: "Overwrite remote",
                              hint: "Local MommyScans progress overwrites remote",
                            },
                          ] as const
                        ).map((mode) => {
                          const active = ps.conflictMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              disabled={!ps.connected}
                              onClick={() =>
                                updateProvider(provider.id, { conflictMode: mode.id })
                              }
                              title={mode.hint}
                              className={`flex-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed sm:flex-none ${
                                active
                                  ? "bg-purple-600 text-white shadow"
                                  : "text-neutral-400 hover:text-white"
                              }`}
                            >
                              {mode.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <section className="rounded-2xl border border-white/10 bg-[#121218] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <MonitorSmartphone className="h-4 w-4 text-purple-300" />
                Connected Apps
              </h2>
              <p className="mt-0.5 text-[11px] text-neutral-400">
                Apps and sessions that currently have access to your account.
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-mono font-semibold text-neutral-300">
              {connectedApps.length} active
            </span>
          </div>

          {connectedApps.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-white/10 bg-black/20 px-4 py-6 text-center text-xs text-neutral-400">
              No connected apps. Link a provider above to get started.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {connectedApps.map((app) => {
                const isConfirming = pendingRevoke === app.id;
                return (
                  <div
                    key={app.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/20 px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-neutral-200">
                        {app.provider ? (
                          app.provider.id === "discord" ? (
                            <Plug className="h-4 w-4 text-[#5865F2]" />
                          ) : (
                            <TrackerBrandLogo
                              providerId={app.provider.id as TrackerProviderId}
                              className="h-[18px] w-[18px]"
                            />
                          )
                        ) : (
                          <MonitorSmartphone className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-neutral-100">
                          {app.name}
                        </div>
                        <div className="truncate text-[11px] font-mono text-neutral-500">
                          {app.detail}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeApp(app.id, app.provider)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isConfirming
                          ? "border-rose-400/50 bg-rose-600 text-white"
                          : "border-white/12 bg-white/[0.04] text-neutral-300 hover:bg-rose-500/10 hover:text-rose-200"
                      }`}
                    >
                      {isConfirming ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Unplug className="h-3.5 w-3.5" />
                      )}
                      {isConfirming ? "Confirm revoke" : "Revoke"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Live MangaBaka Account Linking Modal (PAT + OAuth 2.0 PKCE) */}
      <Dialog open={mbModalOpen} onOpenChange={setMbModalOpen}>
        <DialogContent className="sm:max-w-md border border-[var(--border)] bg-[var(--surface-1)] text-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <TrackerBrandLogo providerId="mangabaka" className="h-5 w-5" />
              <span>Connect MangaBaka</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Link your MangaBaka library for real 1-click list import and two-way chapter progress sync.
              Your token is encrypted server-side with AES-256-GCM and never exposed in the browser.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            {mbOauthConfigured && (
              <div className="space-y-2">
                <Button
                  type="button"
                  disabled={mbConnecting}
                  onClick={() => void handleStartMangaBakaOAuth()}
                  className="w-full gap-2 font-semibold cursor-pointer"
                >
                  {mbConnecting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>Sign in with MangaBaka (OAuth 2.0 + PKCE)</span>
                </Button>
                <div className="relative py-1 text-center text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  or use personal access token
                </div>
              </div>
            )}

            <form onSubmit={(e) => void handleConnectMangaBakaPat(e)} className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="mb-pat-input" className="font-semibold text-foreground flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-primary" />
                    <span>Personal Access Token</span>
                  </label>
                  <a
                    href="https://mangabaka.org/developers/guides/authenticate-with-a-token"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    <span>Get mb-... token</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <Input
                  id="mb-pat-input"
                  type="password"
                  autoComplete="off"
                  placeholder="mb-..."
                  value={mbTokenInput}
                  onChange={(e) => setMbTokenInput(e.target.value)}
                  className="font-mono text-xs bg-[var(--surface-2)] border-[var(--border)]"
                />
                <p className="text-[11px] text-muted-foreground">
                  Sign in on mangabaka.org → Developer settings → Personal access tokens → New token.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMbModalOpen(false)}
                  className="text-xs cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={mbConnecting || !mbTokenInput.trim()}
                  className="gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  {mbConnecting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Verify &amp; Connect</span>
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
