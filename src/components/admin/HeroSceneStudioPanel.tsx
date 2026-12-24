"use client";

import React, { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Film, Monitor, Smartphone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { SITE_COLOR_THEMES, type ResolvedThemeKey } from "@/config/themes";
import {
  HERO_THEME_SCENES,
  getAllHeroThemeScenes,
  isValidHeroMediaUrl,
  isValidSplineSceneUrl,
  resolveHeroSceneForTheme,
  type Hero3DEngineMode,
} from "@/config/hero-scenes";
import {
  persistLiveSiteSettings,
  useLiveSiteSettings,
} from "@/lib/site-settings-store";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";

export function HeroSceneStudioPanel() {
  const liveSettings = useLiveSiteSettings();
  const allScenes = useMemo(() => getAllHeroThemeScenes(), []);

  const [previewTheme, setPreviewTheme] = useState<ResolvedThemeKey>("obsidian");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");

  const [eyebrow, setEyebrow] = useState(liveSettings.heroEyebrow);
  const [headline, setHeadline] = useState(liveSettings.heroHeadline);
  const [subheadline, setSubheadline] = useState(liveSettings.heroSubheadline);
  const [featuredLimit, setFeaturedLimit] = useState<number>(
    Math.min(5, Math.max(3, Number(liveSettings.heroFeaturedLimit) || 5))
  );
  const [hero3dEngine, setHero3dEngine] = useState<Hero3DEngineMode>(
    liveSettings.hero3dEngine === "spline" || liveSettings.hero3dEngine === "video"
      ? liveSettings.hero3dEngine
      : "threejs"
  );
  const [heroSplineUrl, setHeroSplineUrl] = useState(
    liveSettings.heroSplineSceneUrl || ""
  );

  const [seasonalTheme, setSeasonalTheme] = useState(
    liveSettings.heroSeasonalSceneThemeId || ""
  );
  const [seasonalStart, setSeasonalStart] = useState(
    liveSettings.heroSeasonalStartsAt || ""
  );
  const [seasonalEnd, setSeasonalEnd] = useState(
    liveSettings.heroSeasonalEndsAt || ""
  );

  const [customDesktopPoster, setCustomDesktopPoster] = useState(
    liveSettings.heroCustomDesktopPosterUrl || ""
  );
  const [customMobilePoster, setCustomMobilePoster] = useState(
    liveSettings.heroCustomMobilePosterUrl || ""
  );
  const [customDesktopVideo, setCustomDesktopVideo] = useState(
    liveSettings.heroCustomDesktopVideoUrl || ""
  );
  const [customMobileVideo, setCustomMobileVideo] = useState(
    liveSettings.heroCustomMobileVideoUrl || ""
  );

  const previewScene = useMemo(
    () =>
      resolveHeroSceneForTheme(previewTheme, {
        seasonalSceneThemeId: seasonalTheme as ResolvedThemeKey | "",
        seasonalStartsAt: seasonalStart || null,
        seasonalEndsAt: seasonalEnd || null,
        customDesktopPosterUrl: customDesktopPoster || null,
        customMobilePosterUrl: customMobilePoster || null,
        customDesktopVideoUrl: customDesktopVideo || null,
        customMobileVideoUrl: customMobileVideo || null,
      }),
    [
      previewTheme,
      seasonalTheme,
      seasonalStart,
      seasonalEnd,
      customDesktopPoster,
      customMobilePoster,
      customDesktopVideo,
      customMobileVideo,
    ]
  );

  const activeVariant =
    previewDevice === "desktop" ? previewScene.desktop : previewScene.mobile;

  const handleSaveHeroCms = async () => {
    // Strictly validate any custom poster or video URLs before persisting
    if (customDesktopPoster.trim() && !isValidHeroMediaUrl(customDesktopPoster, "poster")) {
      toast.error("Desktop poster URL must be a valid HTTPS or /path .webp/.avif/.png/.jpg image");
      return;
    }
    if (customMobilePoster.trim() && !isValidHeroMediaUrl(customMobilePoster, "poster")) {
      toast.error("Mobile poster URL must be a valid HTTPS or /path .webp/.avif/.png/.jpg image");
      return;
    }
    if (customDesktopVideo.trim() && !isValidHeroMediaUrl(customDesktopVideo, "video")) {
      toast.error("Desktop video URL must be a valid HTTPS or /path .webm or .mp4 file");
      return;
    }
    if (customMobileVideo.trim() && !isValidHeroMediaUrl(customMobileVideo, "video")) {
      toast.error("Mobile video URL must be a valid HTTPS or /path .webm or .mp4 file");
      return;
    }
    if (heroSplineUrl.trim() && !isValidSplineSceneUrl(heroSplineUrl)) {
      toast.error(
        "Spline URL must be an HTTPS prod.spline.design/*.splinecode, my.spline.design/*, or /hero-scenes/*.splinecode path"
      );
      return;
    }
    if (hero3dEngine === "spline" && !heroSplineUrl.trim()) {
      toast.error("Paste a valid Spline.design scene URL or switch engine to Three.js 3D");
      return;
    }

    const res = await persistLiveSiteSettings({
      heroEyebrow: eyebrow.trim() || "Your next story awaits",
      heroHeadline: headline.trim() || "Beyond Every Page",
      heroSubheadline:
        subheadline.trim() ||
        "Explore high-resolution manhwa, manga, manhua, and serialized light novels — curated for everyday readers and synced across every screen.",
      heroFeaturedLimit: Math.min(5, Math.max(3, featuredLimit)),
      hero3dEngine,
      heroSplineSceneUrl: heroSplineUrl.trim(),
      heroSeasonalSceneThemeId: seasonalTheme,
      heroSeasonalStartsAt: seasonalStart.trim(),
      heroSeasonalEndsAt: seasonalEnd.trim(),
      heroCustomDesktopPosterUrl: customDesktopPoster.trim(),
      heroCustomMobilePosterUrl: customMobilePoster.trim(),
      heroCustomDesktopVideoUrl: customDesktopVideo.trim(),
      heroCustomMobileVideoUrl: customMobileVideo.trim(),
    });

    if (res.ok) {
      toast.success("Saved Living Archive Hero & Seasonal Scene configuration");
    } else {
      toast.error(res.error || "Saved locally (sign in as staff to sync DB)");
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--accent-text)]">
            <Film className="h-3.5 w-3.5" />
            <span>The Living Archive · Hero &amp; Scene Studio</span>
          </div>
          <h2 className="mt-1 text-base sm:text-lg font-bold text-foreground">
            Theme-Adaptive Scenes, Copy &amp; Festive Logo Caps
          </h2>
          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
            Theme background worlds are decoupled from featured series selection — updating featured manga/manhwa never overwrites any of the 19 theme worlds.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2">
          <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
          <div className="text-xs">
            <div className="font-semibold text-foreground">Christmas Cap on Site Logos</div>
            <div className="text-[11px] text-[var(--muted-foreground)]">
              Worn across navbar, sidebar, footer &amp; status
            </div>
          </div>
          <Switch
            checked={liveSettings.enableChristmasLogoCap !== false}
            onCheckedChange={(v) => {
              void persistLiveSiteSettings({ enableChristmasLogoCap: v });
              toast.success(
                v
                  ? "Site logos are wearing Christmas caps everywhere"
                  : "Removed Christmas caps from site logos"
              );
            }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left CMS Controls */}
        <div className="lg:col-span-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Editorial Eyebrow</Label>
              <Input
                value={eyebrow}
                onChange={(e) => setEyebrow(e.target.value)}
                className="bg-black/40 border-white/15 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">
                Curated Featured Count (3–5 titles)
              </Label>
              <select
                value={featuredLimit}
                onChange={(e) => setFeaturedLimit(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-white/15 bg-black/40 px-3 text-xs text-foreground"
              >
                <option value={3}>3 Editorially Selected Titles</option>
                <option value={4}>4 Editorially Selected Titles</option>
                <option value={5}>5 Editorially Selected Titles</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-neutral-300">Platform Hero Headline (H1)</Label>
            <Input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="bg-black/40 border-white/15 text-sm font-semibold"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-neutral-300">Supporting Copy</Label>
            <Input
              value={subheadline}
              onChange={(e) => setSubheadline(e.target.value)}
              className="bg-black/40 border-white/15 text-xs"
            />
          </div>

          {/* 3D Motion Engine (Three.js WebGL Orrery vs Spline.design vs Silent Video) */}
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-foreground">
              <span>Root Landing (/) 3D Motion Engine</span>
              <span className="font-mono text-[10px] text-[var(--accent-text)]">
                /home keeps 20-Series Deck
              </span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-400">Active Engine</Label>
                <select
                  value={hero3dEngine}
                  onChange={(e) => setHero3dEngine(e.target.value as Hero3DEngineMode)}
                  className="h-8 w-full rounded-md border border-white/15 bg-black/40 px-2 text-xs text-foreground"
                >
                  <option value="threejs">Three.js Interactive 3D Orrery (Default)</option>
                  <option value="spline">Spline.design 3D Scene (.splinecode / Embed)</option>
                  <option value="video">Cinematic Silent 6s Video Loop</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-400">
                  Spline.design URL (optional)
                </Label>
                <Input
                  value={heroSplineUrl}
                  onChange={(e) => setHeroSplineUrl(e.target.value)}
                  placeholder="https://prod.spline.design/.../scene.splinecode"
                  className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
                />
              </div>
            </div>
          </div>

          {/* Seasonal Default Scene Schedule */}
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <CalendarClock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Scheduled Seasonal Scene Override (Default Visitors)</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-400">Seasonal World</Label>
                <select
                  value={seasonalTheme}
                  onChange={(e) => setSeasonalTheme(e.target.value)}
                  className="h-8 w-full rounded-md border border-white/15 bg-black/40 px-2 text-xs text-foreground"
                >
                  <option value="">Follow Visitor Theme (19 Worlds)</option>
                  {allScenes.map((s) => (
                    <option key={s.themeId} value={s.themeId}>
                      {SITE_COLOR_THEMES[s.themeId].label} — {s.worldTitle}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-400">Starts At (ISO UTC)</Label>
                <Input
                  value={seasonalStart}
                  onChange={(e) => setSeasonalStart(e.target.value)}
                  placeholder="2026-12-15T00:00:00Z"
                  className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-400">Ends At (ISO UTC)</Label>
                <Input
                  value={seasonalEnd}
                  onChange={(e) => setSeasonalEnd(e.target.value)}
                  placeholder="2027-01-05T23:59:59Z"
                  className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
                />
              </div>
            </div>
          </div>

          {/* Validated Custom Media Overrides */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-neutral-400">
                Custom Desktop Poster (.webp/.avif, optional)
              </Label>
              <Input
                value={customDesktopPoster}
                onChange={(e) => setCustomDesktopPoster(e.target.value)}
                placeholder="/hero-scenes/obsidian/poster-desktop.webp"
                className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-neutral-400">
                Custom Mobile Poster (.webp/.avif, optional)
              </Label>
              <Input
                value={customMobilePoster}
                onChange={(e) => setCustomMobilePoster(e.target.value)}
                placeholder="/hero-scenes/obsidian/poster-mobile.webp"
                className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-neutral-400">
                Custom Desktop Loop (.webm/.mp4, optional)
              </Label>
              <Input
                value={customDesktopVideo}
                onChange={(e) => setCustomDesktopVideo(e.target.value)}
                placeholder="/hero-scenes/obsidian/loop-desktop.webm"
                className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-neutral-400">
                Custom Mobile Loop (.webm/.mp4, optional)
              </Label>
              <Input
                value={customMobileVideo}
                onChange={(e) => setCustomMobileVideo(e.target.value)}
                placeholder="/hero-scenes/obsidian/loop-mobile.webm"
                className="h-8 bg-black/40 border-white/15 font-mono text-[11px]"
              />
            </div>
          </div>

          <Button onClick={handleSaveHeroCms} size="sm" className="w-full sm:w-auto">
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
            Save Hero &amp; Scene Configuration
          </Button>
        </div>

        {/* Right Interactive 19-Theme Responsive Scene Inspector */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={previewTheme}
              onChange={(e) => setPreviewTheme(e.target.value as ResolvedThemeKey)}
              aria-label="Inspect theme hero world"
              className="h-8 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-foreground"
            >
              {allScenes.map((s) => (
                <option key={s.themeId} value={s.themeId}>
                  {SITE_COLOR_THEMES[s.themeId].label} → {s.worldTitle}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-white/10 bg-black/35 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  previewDevice === "desktop"
                    ? "bg-primary text-primary-foreground"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                <Monitor className="h-3 w-3" />
                Desktop (2:1)
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  previewDevice === "mobile"
                    ? "bg-primary text-primary-foreground"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                <Smartphone className="h-3 w-3" />
                Mobile (4:5)
              </button>
            </div>
          </div>

          <div
            className={`relative overflow-hidden rounded-xl border border-white/15 bg-black ${
              previewDevice === "desktop"
                ? "aspect-[2/1] w-full"
                : "aspect-[4/5] max-w-[260px] mx-auto"
            }`}
          >
            <video
              key={`${previewScene.sceneId}-${previewDevice}`}
              muted
              loop
              playsInline
              autoPlay
              poster={activeVariant.posterWebp}
              width={activeVariant.width}
              height={activeVariant.height}
              className="h-full w-full object-cover"
            >
              <source src={activeVariant.videoWebm} type="video/webm" />
              <source src={activeVariant.videoMp4} type="video/mp4" />
            </video>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 text-xs text-white">
              <div className="font-bold">{previewScene.worldTitle}</div>
              <div className="text-[11px] text-white/75 line-clamp-1">
                {previewScene.atmosphereNote}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-[11px] text-neutral-300 space-y-1 font-mono">
            <div>
              ID: <span className="text-white">{ HERO_THEME_SCENES[previewTheme].sceneId }</span> · Rev:{" "}
              <span className="text-emerald-300">{previewScene.revision}</span> · Loop:{" "}
              <span className="text-white">6.0s @ 24fps (0 audio)</span>
            </div>
            <div className="text-neutral-400 font-sans">
              Provenance: {previewScene.provenance}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
