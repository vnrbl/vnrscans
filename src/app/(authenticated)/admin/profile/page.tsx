"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Clock,
  ExternalLink,
  Save,
  Shield,
  Trash2,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { processAvatarFile } from "@/lib/avatar-upload";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { uploadAdminMedia } from "@/lib/admin-db";
import {
  DEFAULT_AVATAR_FRAME,
  DEFAULT_BANNER_FRAME,
  PROFILE_SYNC_EVENT,
  loadLocalProfilePrefs,
  loadLocalRoles,
  saveLocalProfilePrefs,
  type AvatarShape,
  type DiscordRole,
  type MediaFraming,
} from "@/lib/roles-store";
import { AvatarMedia } from "@/components/profile/AvatarMedia";
import {
  appendAdminActivity,
  saveAdminProfile,
  useAdminProfile,
  type StaffDepartment,
} from "@/lib/admin-profile-store";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

const DEPARTMENTS: StaffDepartment[] = [
  "Management",
  "Translation",
  "Proofreading",
  "Cleaning/Redraw",
  "Typesetting",
  "Quality Check",
];

export default function AdminProfilePage() {
  const { user, customRoles } = useAuth();
  const profile = useAdminProfile();
  const liveSettings = useLiveSiteSettings();
  const [roles, setRoles] = useState<DiscordRole[]>([]);
  const [alias, setAlias] = useState(profile.staffAlias);
  const [title, setTitle] = useState(profile.staffTitle);
  const [department, setDepartment] = useState<StaffDepartment>(profile.department);
  const [discordHandle, setDiscordHandle] = useState(profile.discordHandle);
  const [staffBio, setStaffBio] = useState(profile.staffBio);
  const [creditSignature, setCreditSignature] = useState(profile.creditSignature);
  const [accentColor, setAccentColor] = useState(profile.accentColor);
  const [syncedAvatar, setSyncedAvatar] = useState<string>(profile.avatarUrl || "");
  const [syncedAvatarFrame, setSyncedAvatarFrame] = useState<MediaFraming>(DEFAULT_AVATAR_FRAME);
  const [syncedAvatarShape, setSyncedAvatarShape] = useState<AvatarShape>("rounded");
  const [syncedBanner, setSyncedBanner] = useState<string>(liveSettings.heroBannerUrl || "/brand/mommyscans-hero.jpg");
  const [syncedBannerFrame, setSyncedBannerFrame] = useState<MediaFraming>(DEFAULT_BANNER_FRAME);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleStaffAvatarUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      let avatarUrl: string;
      if (isSupabaseConfigured() && user?.id) {
        const uploaded = await uploadAdminMedia(file, `avatars/${user.id}`);
        avatarUrl = uploaded.url;
        await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("user_id", user.id);
      } else {
        avatarUrl = await processAvatarFile(file);
      }
      setSyncedAvatar(avatarUrl);
      saveAdminProfile({ avatarUrl });
      saveLocalProfilePrefs({ ...loadLocalProfilePrefs(), avatarUrl });
      appendAdminActivity("Updated synced Reader & Admin avatar");
      toast.success("Avatar updated & synced to Reader Profile");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload staff avatar");
    }
  };

  useEffect(() => {
    if (customRoles.length > 0) {
      setRoles(
        customRoles.slice(0, 4).map((r) => ({
          id: r.id,
          name: r.name,
          color: r.color,
          position: r.position,
          hoist: r.hoist,
          mentionable: false,
          description: "",
          permissions: r.permissions as unknown as DiscordRole["permissions"],
        }))
      );
      return;
    }
    setRoles(loadLocalRoles().slice(0, 4));
  }, [customRoles]);

  // Hydrate & stay bidirectionally synced with live Reader Profile (public.profiles)
  useEffect(() => {
    const syncFromLocal = () => {
      const lp = loadLocalProfilePrefs();
      if (lp.displayName) setAlias(lp.displayName);
      if (lp.avatarUrl !== undefined) setSyncedAvatar(lp.avatarUrl || "");
      if (lp.avatarFrame) setSyncedAvatarFrame(lp.avatarFrame);
      if (lp.avatarShape) setSyncedAvatarShape(lp.avatarShape);
      if (lp.bannerUrl) setSyncedBanner(lp.bannerUrl);
      if (lp.bannerFrame) setSyncedBannerFrame(lp.bannerFrame);
      if (lp.bio) setStaffBio(lp.bio);
      if (lp.discordHandle) setDiscordHandle(lp.discordHandle);
      if (lp.accentHex) setAccentColor(lp.accentHex);
    };
    syncFromLocal();
    window.addEventListener(PROFILE_SYNC_EVENT, syncFromLocal);

    let cancelled = false;
    if (isSupabaseConfigured() && user?.id) {
      void supabase
        .from("profiles")
        .select("username, display_name, bio, avatar_url, banner_url, accent_color, avatar_framing, cover_framing, avatar_shape, social_discord, staff_profile")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled || !data) return;
          const sp = (data.staff_profile && typeof data.staff_profile === "object"
            ? data.staff_profile
            : {}) as Record<string, any>;
          const resolvedAlias = data.display_name || sp.staffAlias || data.username || "Group Lead";
          const resolvedBio = data.bio || sp.staffBio || "";
          const resolvedDiscord = data.social_discord || sp.discordHandle || "";
          const resolvedAccent = data.accent_color || sp.accentColor || "#a855f7";
          const resolvedAvatar = data.avatar_url || "";
          const resolvedBanner = data.banner_url || liveSettings.heroBannerUrl || "/brand/mommyscans-hero.jpg";

          setAlias(resolvedAlias);
          setStaffBio(resolvedBio);
          setDiscordHandle(resolvedDiscord);
          setAccentColor(resolvedAccent);
          setSyncedAvatar(resolvedAvatar);
          setSyncedBanner(resolvedBanner);
          if (data.avatar_framing && typeof data.avatar_framing === "object") {
            setSyncedAvatarFrame({ ...DEFAULT_AVATAR_FRAME, ...(data.avatar_framing as Partial<MediaFraming>) });
          }
          if (data.cover_framing && typeof data.cover_framing === "object") {
            setSyncedBannerFrame({ ...DEFAULT_BANNER_FRAME, ...(data.cover_framing as Partial<MediaFraming>) });
          }
          if (data.avatar_shape === "circle" || data.avatar_shape === "rounded") {
            setSyncedAvatarShape(data.avatar_shape);
          }
          if (sp.staffTitle) setTitle(sp.staffTitle);
          if (sp.department) setDepartment(sp.department as StaffDepartment);
          if (sp.creditSignature) setCreditSignature(sp.creditSignature);

          saveAdminProfile({
            staffAlias: resolvedAlias,
            avatarUrl: resolvedAvatar,
            staffBio: resolvedBio,
            discordHandle: resolvedDiscord,
            accentColor: resolvedAccent,
            ...(sp.staffTitle ? { staffTitle: sp.staffTitle } : {}),
            ...(sp.department ? { department: sp.department } : {}),
            ...(sp.creditSignature ? { creditSignature: sp.creditSignature } : {}),
          });
        });
    }
    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_SYNC_EVENT, syncFromLocal);
    };
  }, [user?.id, liveSettings.heroBannerUrl]);

  const handleSave = async () => {
    const nextStaff = {
      staffAlias: alias.trim() || "Group Lead",
      staffTitle: title.trim() || "Staff Member",
      department,
      discordHandle: discordHandle.trim(),
      staffBio: staffBio.trim(),
      creditSignature: creditSignature.trim(),
      accentColor,
      avatarUrl: syncedAvatar,
    };
    saveAdminProfile(nextStaff);
    const lp = loadLocalProfilePrefs();
    saveLocalProfilePrefs({
      ...lp,
      displayName: nextStaff.staffAlias,
      bio: nextStaff.staffBio,
      discordHandle: nextStaff.discordHandle,
      accentHex: nextStaff.accentColor,
      avatarUrl: syncedAvatar,
    });
    if (isSupabaseConfigured() && user?.id) {
      try {
        const { error } = await supabase
          .from("profiles")
          .update({
            display_name: nextStaff.staffAlias,
            staff_profile: nextStaff,
            bio: nextStaff.staffBio || null,
            social_discord: nextStaff.discordHandle || null,
            accent_color: nextStaff.accentColor || "#a855f7",
          })
          .eq("user_id", user.id);
        if (error) throw error;
      } catch (err: any) {
        toast.error(err?.message || "Could not sync staff profile to database");
        return;
      }
    }
    appendAdminActivity("Updated synced Admin & Reader Profile");
    toast.success("Profile saved & synced with Reader Profile!");
  };

  const sessionLabel = !isSupabaseConfigured()
    ? "Demo Group Lead Session (admin@demo.local)"
    : user?.email || "Authenticated Staff Session";

  return (
    <div className="space-y-6">
      {/* Staff Identity Hero Card (Synced with Reader /profile) */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[var(--surface-1)]">
        <div className="relative h-36 sm:h-44 w-full overflow-hidden">
          {syncedBanner.startsWith("linear-gradient") ? (
            <div className="h-full w-full" style={{ backgroundImage: syncedBanner }} />
          ) : (
            <img
              src={syncedBanner}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover opacity-55"
              style={{
                objectPosition: `${syncedBannerFrame.x}% ${syncedBannerFrame.y}%`,
                transform: syncedBannerFrame.zoom !== 1 ? `scale(${syncedBannerFrame.zoom})` : undefined,
                transformOrigin: `${syncedBannerFrame.x}% ${syncedBannerFrame.y}%`,
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-1)] via-[var(--surface-1)]/55 to-transparent" />
          <div className="absolute top-3 right-3">
            <Badge
              variant="outline"
              className="border-primary/40 bg-black/60 backdrop-blur-md text-primary font-mono text-[10px]"
            >
              <Shield className="mr-1 h-3 w-3" />
              Synced with Reader Profile
            </Badge>
          </div>
        </div>

        <div className="relative px-5 sm:px-6 pb-5 -mt-10 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <div className="relative group">
              <div
                className={`grid h-20 w-20 place-items-center overflow-hidden border-4 border-[var(--surface-1)] text-xl font-black text-white shadow-xl ${
                  syncedAvatarShape === "circle" ? "rounded-full" : "rounded-2xl"
                }`}
                style={{
                  background: `linear-gradient(135deg, ${accentColor}, #14141f)`,
                }}
              >
                {syncedAvatar ? (
                  <AvatarMedia
                    src={syncedAvatar}
                    alt={alias}
                    framing={syncedAvatarFrame}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (alias || "MS").slice(0, 2).toUpperCase()
                )}
              </div>
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Upload staff avatar"
                className="absolute inset-1 flex items-center justify-center rounded-xl bg-black/60 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              >
                <Camera className="h-5 w-5" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleStaffAvatarUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="pb-1">
              <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight">
                {alias}
              </h1>
              <p className="text-xs text-neutral-300">
                {title} • {department}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {roles.map((role) => (
                  <span
                    key={role.id}
                    className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/40 px-2 py-0.5 text-[10px] font-medium text-neutral-200"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: role.color }}
                    />
                    {role.name}
                  </span>
                ))}
                {profile.avatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setSyncedAvatar("");
                      saveAdminProfile({ avatarUrl: "" });
                      saveLocalProfilePrefs({ ...loadLocalProfilePrefs(), avatarUrl: "" });
                      if (isSupabaseConfigured() && user?.id) {
                        void supabase.from("profiles").update({ avatar_url: null }).eq("user_id", user.id);
                      }
                      toast.success("Avatar removed & synced");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-950/30 px-2 py-0.5 text-[10px] text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                    Reset Avatar
                  </button>
                )}
              </div>
            </div>
          </div>

          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 hover:bg-white/10 px-3 py-1.5 text-xs text-neutral-300 hover:text-white transition-colors"
          >
            Open Reader Profile
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Editable Staff Card */}
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserCog className="h-4 w-4 text-purple-400" />
            <h2 className="text-base font-bold text-white">Staff Identity &amp; Credits</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Staff Display Alias</Label>
              <Input
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Staff Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Scanlation Department</Label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as StaffDepartment)}
                className="h-10 w-full rounded-md border border-white/15 bg-black/40 px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept} className="bg-[var(--surface-1)]">
                    {dept}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Discord Handle</Label>
              <Input
                value={discordHandle}
                onChange={(e) => setDiscordHandle(e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-neutral-300">Staff Bio</Label>
            <Input
              value={staffBio}
              onChange={(e) => setStaffBio(e.target.value)}
              className="bg-black/40 border-white/15"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-neutral-300">Chapter Credit Signature</Label>
            <Input
              value={creditSignature}
              onChange={(e) => setCreditSignature(e.target.value)}
              className="bg-black/40 border-white/15"
            />
            <div className="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-neutral-300">
              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 mr-2">
                Credit Preview:
              </span>
              {creditSignature || "Translated by MommyScans Staff"}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
            <label className="inline-flex items-center gap-2.5 text-xs text-neutral-300 cursor-pointer">
              <span>Staff Badge Accent</span>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-7 w-7 rounded border border-white/20 bg-transparent cursor-pointer"
              />
              <span className="font-mono text-[11px] uppercase text-neutral-400">
                {accentColor}
              </span>
            </label>

            <Button onClick={handleSave} size="sm" className="text-xs">
              <Save className="mr-1.5 h-3.5 w-3.5" />
              Save Staff Profile
            </Button>
          </div>
        </div>

        {/* Notifications + Session + Recent Admin Activity */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Staff Preferences</h3>
            <div className="flex items-center justify-between text-xs">
              <div>
                <div className="font-medium text-white">Show in Public Chapter Credits</div>
                <div className="text-neutral-400">Display your alias on translated chapters</div>
              </div>
              <Switch
                checked={profile.showInPublicCredits}
                onCheckedChange={(v) => saveAdminProfile({ showInPublicCredits: v })}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <div>
                <div className="font-medium text-white">Alert on Open Reports</div>
                <div className="text-neutral-400">Highlight flagged comments in Admin Studio</div>
              </div>
              <Switch
                checked={profile.notifyOnReports}
                onCheckedChange={(v) => saveAdminProfile({ notifyOnReports: v })}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <div>
                <div className="font-medium text-white">Alert on New Uploads</div>
                <div className="text-neutral-400">Track fresh staff chapter submissions</div>
              </div>
              <Switch
                checked={profile.notifyOnNewUploads}
                onCheckedChange={(v) => saveAdminProfile({ notifyOnNewUploads: v })}
              />
            </div>
            <div className="pt-3 border-t border-white/10 text-[11px] font-mono text-neutral-400">
              Active Session: <span className="text-white">{sessionLabel}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Clock className="h-4 w-4 text-purple-400" />
              Recent Admin Activity
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {profile.recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="rounded-lg border border-white/[0.07] bg-black/30 px-3 py-2 text-xs"
                >
                  <div className="text-neutral-200">{act.action}</div>
                  <div className="text-[10px] font-mono text-neutral-500 mt-0.5">
                    {new Date(act.timestamp).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
