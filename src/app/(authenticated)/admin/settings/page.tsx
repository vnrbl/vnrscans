"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Globe,
  Image as ImageIcon,
  LayoutTemplate,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import {
  TEMPLATE_CONFIG,
  getAllCuratedThemes,
  getAllLegacyThemes,
  migrateThemeKey,
  type SiteColorThemeKey,
  type SiteFooterVariant,
  type SiteNavbarVariant,
} from "@/config/template";
import {
  FOOTER_VARIANT_OPTIONS,
  NAVBAR_VARIANT_OPTIONS,
  SITE_FOOTER_EVENT,
  SITE_NAVBAR_EVENT,
  getActiveFooterVariant,
  getActiveNavbarVariant,
  persistAdminFooterVariant,
  persistAdminNavbarVariant,
} from "@/lib/site-layout-store";
import {
  persistLiveSiteSettings,
  resetLiveSiteSettings,
  useLiveSiteSettings,
  type LiveSiteSettings,
  type RegistrationMode,
} from "@/lib/site-settings-store";
import { appendAdminActivity } from "@/lib/admin-profile-store";
import { HeroSceneStudioPanel } from "@/components/admin/HeroSceneStudioPanel";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";

type AdminSettingsTab =
  | "identity"
  | "layout"
  | "features"
  | "workflow"
  | "security";

const TABS: Array<{
  id: AdminSettingsTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "identity", label: "Identity & Artwork", desc: "Name, hero, footer & BG", icon: Globe },
  { id: "layout", label: "Layout & Theme", desc: "Navbar, footer & sections", icon: LayoutTemplate },
  { id: "features", label: "Features & Reader", desc: "Modules & image policy", icon: SlidersHorizontal },
  { id: "workflow", label: "Workflow & Webhooks", desc: "Discord & chapter credits", icon: Webhook },
  { id: "security", label: "Maintenance & Security", desc: "Lockout, slowmode & cache", icon: ShieldAlert },
];

export default function AdminSettingsPage() {
  const liveSettings = useLiveSiteSettings();
  const { updateSettings } = useReaderSettings();
  const [activeTab, setActiveTab] = useState<AdminSettingsTab>("identity");
  const [adminNavbar, setAdminNavbar] = useState<SiteNavbarVariant>(TEMPLATE_CONFIG.defaultNavbar);
  const [adminFooter, setAdminFooter] = useState<SiteFooterVariant>(TEMPLATE_CONFIG.defaultFooter);

  useEffect(() => {
    const syncNavbar = () => setAdminNavbar(getActiveNavbarVariant());
    const syncFooter = () => setAdminFooter(getActiveFooterVariant());
    syncNavbar();
    syncFooter();
    window.addEventListener(SITE_NAVBAR_EVENT, syncNavbar);
    window.addEventListener(SITE_FOOTER_EVENT, syncFooter);
    return () => {
      window.removeEventListener(SITE_NAVBAR_EVENT, syncNavbar);
      window.removeEventListener(SITE_FOOTER_EVENT, syncFooter);
    };
  }, []);

  const update = <K extends keyof LiveSiteSettings>(
    key: K,
    value: LiveSiteSettings[K],
    toastMessage?: string,
    activityLabel?: string
  ) => {
    void persistLiveSiteSettings({ [key]: value }).then((res) => {
      if (!res.ok && res.error) toast.error(res.error);
    });
    if (activityLabel) appendAdminActivity(activityLabel);
    if (toastMessage) toast.success(toastMessage);
  };

  const handlePurgeCache = () => {
    try {
      const keepKeys = new Set([
        "readerSettings",
        "template_demo_admin_session",
        "template_discord_roles_v1",
        "template_team_members_v1",
        "template_profile_prefs_v1",
        "mommyscans_admin_site_settings_v1",
        "mommyscans_admin_staff_profile_v1",
        "template_admin_site_navbar_v1",
        "template_admin_site_footer_v1",
      ]);
      const removeList: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && !keepKeys.has(k)) removeList.push(k);
      }
      removeList.forEach((k) => window.localStorage.removeItem(k));
      appendAdminActivity(`Purged ${removeList.length} cached client entries`);
      toast.success(`Purged ${removeList.length} cached entries`);
    } catch {
      toast.error("Failed to purge local cache");
    }
  };

  const handleResetAll = () => {
    resetLiveSiteSettings();
    appendAdminActivity("Reset live site settings to defaults");
    toast.success("Site settings restored to MommyScans defaults");
  };

  const handleTestWebhook = () => {
    if (!liveSettings.discordWebhookUrl.trim()) {
      toast.error("Enter a Discord Webhook URL first");
      return;
    }
    appendAdminActivity("Ran Discord release webhook preview");
    toast.success(
      "Webhook test preview prepared (connect a live backend secret to dispatch externally)."
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 backdrop-blur-md p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="editorial-eyebrow">Admin Only</span>
            <Badge
              variant="outline"
              className="border-purple-500/35 bg-purple-950/30 text-purple-200 font-mono text-[10px]"
            >
              <Lock className="mr-1 h-2.5 w-2.5" />
              Separate from User Settings
            </Badge>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Live Site Settings
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Changes apply immediately across {liveSettings.siteName} — no .env copy-pasting needed.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleResetAll}
          className="border-white/15 bg-black/40 text-xs"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          Reset Defaults
        </Button>
      </div>

      {/* Horizontal / Wrapped Tab Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                active
                  ? "border-purple-500/60 bg-purple-500/15 text-white shadow-sm"
                  : "border-white/10 bg-[var(--surface-1)]/80 text-neutral-400 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <t.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </div>
              <div className="mt-1 text-[11px] text-neutral-500 truncate">
                {t.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* TAB 1: IDENTITY & ARTWORK */}
      {activeTab === "identity" && (
        <div className="space-y-6">
          <HeroSceneStudioPanel />
          <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-white">Site Identity &amp; Links</h2>
              <p className="text-xs text-neutral-400">
                Updates navbar, sidenav, hero headline, and both footers live.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Site Name</Label>
                <Input
                  value={liveSettings.siteName}
                  onChange={(e) => update("siteName", e.target.value)}
                  className="bg-black/40 border-white/15"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Short Badge</Label>
                <Input
                  value={liveSettings.shortName}
                  maxLength={4}
                  onChange={(e) => update("shortName", e.target.value.toUpperCase())}
                  className="bg-black/40 border-white/15 uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Tagline</Label>
              <Input
                value={liveSettings.tagline}
                onChange={(e) => update("tagline", e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Footer Description</Label>
              <Input
                value={liveSettings.footerNote}
                onChange={(e) => update("footerNote", e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Contact Email</Label>
                <Input
                  value={liveSettings.contactEmail}
                  onChange={(e) => update("contactEmail", e.target.value)}
                  className="bg-black/40 border-white/15"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">DMCA Email</Label>
                <Input
                  value={liveSettings.dmcaEmail}
                  onChange={(e) => update("dmcaEmail", e.target.value)}
                  className="bg-black/40 border-white/15"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Discord Invite URL</Label>
                <Input
                  value={liveSettings.discordUrl}
                  onChange={(e) => update("discordUrl", e.target.value)}
                  placeholder="https://discord.gg/..."
                  className="bg-black/40 border-white/15"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Twitter / X URL</Label>
                <Input
                  value={liveSettings.twitterUrl}
                  onChange={(e) => update("twitterUrl", e.target.value)}
                  placeholder="https://x.com/..."
                  className="bg-black/40 border-white/15"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-white">Subtle Site Ambient Background</div>
                  <div className="text-xs text-neutral-400">
                    Blends your dark ensemble backdrop softly behind all non-reader pages.
                  </div>
                </div>
                <Switch
                  checked={liveSettings.enableAmbientBg}
                  onCheckedChange={(v) =>
                    update("enableAmbientBg", v, v ? "Ambient background enabled" : "Ambient background disabled")
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Hero Banner Artwork URL</Label>
                <Input
                  value={liveSettings.heroBannerUrl}
                  onChange={(e) => update("heroBannerUrl", e.target.value)}
                  className="bg-black/40 border-white/15 font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Footer &amp; Ambient BG Artwork URL</Label>
                <Input
                  value={liveSettings.footerBgUrl}
                  onChange={(e) => {
                    void persistLiveSiteSettings({
                      footerBgUrl: e.target.value,
                      siteAmbientBgUrl: e.target.value,
                    });
                  }}
                  className="bg-black/40 border-white/15 font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Live Artwork Previews */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <ImageIcon className="h-3.5 w-3.5 text-purple-400" />
                Live Hero Preview
              </div>
              <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-white/10 bg-black">
                <img
                  src={liveSettings.heroBannerUrl || "/brand/mommyscans-hero.jpg"}
                  alt="Hero preview"
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[var(--background)]/95 via-[var(--background)]/45 to-transparent" />
                <div className="absolute inset-y-0 left-0 flex flex-col justify-end p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-purple-300">
                    Manhwa • Manga • Manhua
                  </div>
                  <div className="text-lg font-black text-white leading-tight">
                    {liveSettings.siteName}
                  </div>
                  <div className="text-[11px] text-neutral-300 line-clamp-1">
                    {liveSettings.tagline}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <ImageIcon className="h-3.5 w-3.5 text-purple-400" />
                Live Footer &amp; Ambient BG Preview
              </div>
              <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-white/10 bg-[var(--background)]">
                <img
                  src={liveSettings.footerBgUrl || "/brand/mommyscans-footer-bg.jpg"}
                  alt="Footer background preview"
                  className="h-full w-full object-cover object-top opacity-65"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--background)] via-transparent to-[var(--background)]/40" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-neutral-300">
                  <span className="font-semibold text-white">{liveSettings.siteName}</span>
                  <span>{liveSettings.contactEmail}</span>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB 2: LAYOUT & GLOBAL THEME */}
      {activeTab === "layout" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold text-white">
                Global Navigation Layout (Admin Only)
              </Label>
              <Badge variant="outline" className="border-white/15 font-mono text-[10px] text-neutral-300">
                Locked for readers
              </Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {NAVBAR_VARIANT_OPTIONS.map((opt) => {
                const active = adminNavbar === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAdminNavbar(opt.id);
                      void persistAdminNavbarVariant(opt.id).then((res) => {
                        if (!res.ok && res.error) toast.error(res.error);
                      });
                      appendAdminActivity(`Switched global navbar to ${opt.label}`);
                      toast.success(`Global navbar switched to ${opt.label}`);
                    }}
                    className={`rounded-xl border p-4 text-left transition-all cursor-pointer space-y-1 ${
                      active
                        ? "border-purple-500/70 bg-purple-500/10 text-white"
                        : "border-white/10 bg-black/30 text-neutral-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{opt.label}</span>
                      {active && <Check className="h-4 w-4 text-purple-300" />}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500">{opt.source}</div>
                    <p className="text-xs text-neutral-400">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold text-white">
                Global Site Footer (Admin Only)
              </Label>
              <Badge variant="outline" className="border-white/15 font-mono text-[10px] text-neutral-300">
                Locked for readers
              </Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {FOOTER_VARIANT_OPTIONS.map((opt) => {
                const active = adminFooter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAdminFooter(opt.id);
                      void persistAdminFooterVariant(opt.id).then((res) => {
                        if (!res.ok && res.error) toast.error(res.error);
                      });
                      appendAdminActivity(`Switched global footer to ${opt.label}`);
                      toast.success(`Global footer switched to ${opt.label}`);
                    }}
                    className={`rounded-xl border p-4 text-left transition-all cursor-pointer space-y-1 ${
                      active
                        ? "border-purple-500/70 bg-purple-500/10 text-white"
                        : "border-white/10 bg-black/30 text-neutral-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{opt.label}</span>
                      {active && <Check className="h-4 w-4 text-purple-300" />}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500">{opt.source}</div>
                    <p className="text-xs text-neutral-400">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <Label className="text-sm font-semibold text-foreground">
              Default Site Color Theme
            </Label>
            {[
              { title: "Curated Themes (10)", list: getAllCuratedThemes() },
              { title: "Classic Themes (8)", list: getAllLegacyThemes() },
            ].map((group) => (
              <div key={group.title} className="space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
                  {group.title}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {group.list.map((t) => {
                    const active = migrateThemeKey(liveSettings.defaultColorTheme) === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                          update("defaultColorTheme", t.key as SiteColorThemeKey);
                          updateSettings({
                            themeMode: "custom",
                            colorTheme: t.key as SiteColorThemeKey,
                            customAccentHex: "",
                          });
                          appendAdminActivity(`Set default theme to ${t.label}`);
                          toast.success(`Applied ${t.label}`);
                        }}
                        className={`flex flex-col gap-2 rounded-xl border p-2 text-left text-xs transition-all cursor-pointer ${
                          active
                            ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)] bg-[var(--surface-2)] text-foreground"
                            : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div
                          className="flex items-center justify-between rounded-md border px-2 py-1.5"
                          style={{ backgroundColor: t.bg, borderColor: t.border }}
                        >
                          <span
                            className="text-[10px] font-semibold truncate"
                            style={{ color: t.fg }}
                          >
                            Aa
                          </span>
                          <span
                            className="h-2.5 w-6 rounded-sm"
                            style={{ backgroundColor: t.accentHex }}
                          />
                        </div>
                        <span className="flex items-center justify-between gap-1 px-0.5">
                          <span className="truncate font-medium">{t.label}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <Label className="text-sm font-semibold text-white">Homepage Sections</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { key: "showHeroBanner" as const, label: "Hero Showcase Banner", desc: "Display the MommyScans ensemble hero artwork" },
                { key: "showFollowedSection" as const, label: "Followed Updates", desc: "New chapters from followed series" },
                { key: "showLatestSection" as const, label: "Latest Releases Grid", desc: "Recently uploaded chapters feed" },
                { key: "showTrendingSection" as const, label: "Popular / Trending", desc: "Most-read manhwa, manga & manhua" },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3"
                >
                  <div className="pr-3">
                    <div className="text-xs font-semibold text-white">{row.label}</div>
                    <div className="text-[11px] text-neutral-400">{row.desc}</div>
                  </div>
                  <Switch
                    checked={liveSettings[row.key]}
                    onCheckedChange={(v) => update(row.key, v)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FEATURES & READER POLICY */}
      {activeTab === "features" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { key: "enableNovels" as const, label: "Light Novels Module", desc: "Show Novels links & admin writer tab" },
              { key: "enableRankings" as const, label: "Top Rankings Page", desc: "Enable /rankings discovery chart" },
              { key: "enableComments" as const, label: "Reader Comments", desc: "Allow threaded comments on series & chapters" },
              { key: "requireLoginToRead" as const, label: "Require Login to Read", desc: "Gate chapter pages behind member sign-in" },
              { key: "enableWatermark" as const, label: "Chapter Watermark Guard", desc: "Display subtle group attribution overlay" },
              {
                key: "enable30MinHold" as const,
                label: "30-Minute Early Access Hold",
                desc: "Hold fresh uploads briefly before public unlock",
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3.5"
              >
                <div className="pr-3">
                  <div className="text-sm font-medium text-white">{item.label}</div>
                  <div className="text-xs text-neutral-400">{item.desc}</div>
                </div>
                <Switch
                  checked={liveSettings[item.key]}
                  onCheckedChange={(v) => {
                    update(item.key, v, `${item.label} ${v ? "enabled" : "disabled"}`);
                    if (item.key === "enable30MinHold") {
                      updateSettings({ enable30MinHold: v });
                    }
                  }}
                />
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-white/10 grid gap-6 sm:grid-cols-2">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-white">Chapter WebP Quality</Label>
                <span className="font-mono text-purple-300">{liveSettings.webpQuality}%</span>
              </div>
              <Slider
                value={[liveSettings.webpQuality]}
                min={60}
                max={95}
                step={1}
                onValueChange={([v]) => update("webpQuality", v)}
              />
              <p className="text-[11px] text-neutral-500">
                Recommended: 80–85% for crisp lineart with ultra-fast loading.
              </p>
            </div>

            <div className="space-y-2.5">
              <Label className="text-xs text-white">Default Max Upload Page Width</Label>
              <div className="grid grid-cols-4 gap-2">
                {[800, 1080, 1280, 1600].map((w) => {
                  const active = liveSettings.maxImageWidth === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => update("maxImageWidth", w, `Max page width set to ${w}px`)}
                      className={`rounded-lg border py-2 text-xs font-mono transition-colors cursor-pointer ${
                        active
                          ? "border-purple-500 bg-purple-500/20 text-white"
                          : "border-white/10 bg-black/30 text-neutral-400 hover:text-white"
                      }`}
                    >
                      {w}px
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SCANLATION WORKFLOW & WEBHOOKS */}
      {activeTab === "workflow" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <Label className="text-sm text-white">Discord Release Webhook URL</Label>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                value={liveSettings.discordWebhookUrl}
                onChange={(e) => update("discordWebhookUrl", e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="bg-black/40 border-white/15 font-mono text-xs flex-1"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleTestWebhook}
                className="border-white/15 bg-white/5 text-xs shrink-0"
              >
                <Send className="mr-1.5 h-3.5 w-3.5" />
                Test Embed
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-white">Auto-Post Releases</div>
                <div className="text-xs text-neutral-400">
                  Announce newly published chapters to your Discord channel.
                </div>
              </div>
              <Switch
                checked={liveSettings.autoPostReleases}
                onCheckedChange={(v) => update("autoPostReleases", v)}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-white">Scheduled Auto-Publish</div>
                <div className="text-xs text-neutral-400">
                  Automatically release queued chapters at their scheduled time.
                </div>
              </div>
              <Switch
                checked={liveSettings.enableScheduledAutoPublish}
                onCheckedChange={(v) => update("enableScheduledAutoPublish", v)}
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <Label className="text-sm text-white">Default Chapter Credits Template</Label>
            <Input
              value={liveSettings.defaultCreditTemplate}
              onChange={(e) => update("defaultCreditTemplate", e.target.value)}
              className="bg-black/40 border-white/15 text-xs"
            />
            <div className="rounded-lg border border-purple-500/25 bg-purple-950/20 px-3 py-2 text-xs text-purple-200">
              <span className="font-mono text-[10px] uppercase tracking-wider text-purple-400 mr-2">
                Preview:
              </span>
              {liveSettings.defaultCreditTemplate}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MAINTENANCE & SECURITY */}
      {activeTab === "security" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-5">
          <div className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-amber-200">Maintenance Mode</div>
                <div className="text-xs text-amber-100/70">
                  Shows a site-wide maintenance notice banner while staff keep full access.
                </div>
              </div>
              <Switch
                checked={liveSettings.maintenanceMode}
                onCheckedChange={(v) =>
                  update(
                    "maintenanceMode",
                    v,
                    v ? "Maintenance mode activated" : "Maintenance mode disabled",
                    v ? "Enabled Maintenance Mode" : "Disabled Maintenance Mode"
                  )
                }
              />
            </div>
            <Input
              value={liveSettings.maintenanceMessage}
              onChange={(e) => update("maintenanceMessage", e.target.value)}
              className="bg-black/40 border-amber-500/25 text-xs"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-sm text-white">User Registration Policy</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["open", "invite", "closed"] as RegistrationMode[]).map((mode) => {
                  const active = liveSettings.registrationMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update("registrationMode", mode, `Registration set to ${mode}`)}
                      className={`rounded-lg border py-2 text-xs font-medium capitalize cursor-pointer transition-colors ${
                        active
                          ? "border-purple-500 bg-purple-500/20 text-white"
                          : "border-white/10 bg-black/30 text-neutral-400 hover:text-white"
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm text-white">Comment Slowmode</Label>
              <div className="grid grid-cols-4 gap-2">
                {([0, 10, 30, 60] as const).map((sec) => {
                  const active = liveSettings.commentSlowmodeSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => update("commentSlowmodeSec", sec, sec === 0 ? "Slowmode turned off" : `Slowmode set to ${sec}s`)}
                      className={`rounded-lg border py-2 text-xs font-mono cursor-pointer transition-colors ${
                        active
                          ? "border-purple-500 bg-purple-500/20 text-white"
                          : "border-white/10 bg-black/30 text-neutral-400 hover:text-white"
                      }`}
                    >
                      {sec === 0 ? "Off" : `${sec}s`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-white">Anti-Hotlink Protection</div>
              <div className="text-xs text-neutral-400">
                Block third-party sites from embedding your translated chapter scans.
              </div>
            </div>
            <Switch
              checked={liveSettings.antiHotlinkEnabled}
              onCheckedChange={(v) => update("antiHotlinkEnabled", v)}
            />
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handlePurgeCache}
              className="border-white/15 bg-white/5 text-xs"
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Purge Local Cache
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
