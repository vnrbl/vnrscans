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
import { loadLocalRoles, type DiscordRole } from "@/lib/roles-store";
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
  const { user } = useAuth();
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
      saveAdminProfile({ avatarUrl });
      appendAdminActivity("Updated Admin Staff avatar");
      toast.success("Staff avatar updated");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload staff avatar");
    }
  };

  useEffect(() => {
    setRoles(loadLocalRoles().slice(0, 4));
  }, []);

  useEffect(() => {
    setAlias(profile.staffAlias);
    setTitle(profile.staffTitle);
    setDepartment(profile.department);
    setDiscordHandle(profile.discordHandle);
    setStaffBio(profile.staffBio);
    setCreditSignature(profile.creditSignature);
    setAccentColor(profile.accentColor);
  }, [profile]);

  const handleSave = async () => {
    const nextStaff = {
      staffAlias: alias.trim() || "Group Lead",
      staffTitle: title.trim() || "Staff Member",
      department,
      discordHandle: discordHandle.trim(),
      staffBio: staffBio.trim(),
      creditSignature: creditSignature.trim(),
      accentColor,
    };
    saveAdminProfile(nextStaff);
    if (isSupabaseConfigured() && user?.id) {
      try {
        await supabase
          .from("profiles")
          .update({
            staff_profile: nextStaff,
            bio: nextStaff.staffBio || null,
            social_discord: nextStaff.discordHandle || null,
            accent_color: nextStaff.accentColor || "#a855f7",
          })
          .eq("user_id", user.id);
      } catch (err: any) {
        toast.error(err?.message || "Could not sync staff profile to database");
        return;
      }
    }
    appendAdminActivity("Updated Admin Staff Profile card");
    toast.success("Admin staff profile saved");
  };

  const sessionLabel = !isSupabaseConfigured()
    ? "Demo Group Lead Session (admin@demo.local)"
    : user?.email || "Authenticated Staff Session";

  return (
    <div className="space-y-6">
      {/* Staff Identity Hero Card (Separate from Reader /profile) */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[var(--surface-1)]">
        <div className="relative h-36 sm:h-44 w-full overflow-hidden">
          <img
            src={liveSettings.heroBannerUrl || "/brand/mommyscans-hero.jpg"}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover object-top opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-1)] via-[var(--surface-1)]/55 to-transparent" />
          <div className="absolute top-3 right-3">
            <Badge
              variant="outline"
              className="border-purple-400/40 bg-black/60 backdrop-blur-md text-purple-200 font-mono text-[10px]"
            >
              <Shield className="mr-1 h-3 w-3" />
              Admin / Staff Profile Only
            </Badge>
          </div>
        </div>

        <div className="relative px-5 sm:px-6 pb-5 -mt-10 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <div className="relative group">
              <div
                className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl border-4 border-[var(--surface-1)] text-xl font-black text-white shadow-xl"
                style={{
                  background: `linear-gradient(135deg, ${accentColor}, #14141f)`,
                }}
              >
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={alias}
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
                      saveAdminProfile({ avatarUrl: "" });
                      toast.success("Staff avatar removed");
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
