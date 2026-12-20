"use client";

import { useEffect, useState } from "react";

export type StaffDepartment =
  | "Management"
  | "Translation"
  | "Proofreading"
  | "Cleaning/Redraw"
  | "Typesetting"
  | "Quality Check";

export interface AdminActivityEntry {
  id: string;
  action: string;
  timestamp: string;
}

export interface AdminStaffProfile {
  staffAlias: string;
  avatarUrl?: string;
  staffTitle: string;
  department: StaffDepartment;
  staffBio: string;
  creditSignature: string;
  discordHandle: string;
  accentColor: string;
  showInPublicCredits: boolean;
  notifyOnReports: boolean;
  notifyOnNewUploads: boolean;
  recentActivity: AdminActivityEntry[];
}

export const ADMIN_PROFILE_STORAGE_KEY = "mommyscans_admin_staff_profile_v1";
export const ADMIN_PROFILE_EVENT = "mommyscans-admin-profile-change";

export const DEFAULT_ADMIN_PROFILE: AdminStaffProfile = {
  staffAlias: "Group Lead",
  avatarUrl: "",
  staffTitle: "Founder & Lead Translator",
  department: "Management",
  staffBio: "Overseeing MommyScans releases, scanlation quality, and staff workflows.",
  creditSignature: "Translated & QC'd by MommyScans Staff",
  discordHandle: "@mommyscans_lead",
  accentColor: "#a855f7",
  showInPublicCredits: true,
  notifyOnReports: true,
  notifyOnNewUploads: true,
  recentActivity: [
    {
      id: "init-1",
      action: "Initialized MommyScans Admin Studio",
      timestamp: new Date().toISOString(),
    },
  ],
};

export function loadAdminProfile(): AdminStaffProfile {
  if (typeof window === "undefined") return DEFAULT_ADMIN_PROFILE;
  try {
    const raw = window.localStorage.getItem(ADMIN_PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_PROFILE;
    const parsed = JSON.parse(raw) as Partial<AdminStaffProfile>;
    return {
      ...DEFAULT_ADMIN_PROFILE,
      ...parsed,
      recentActivity: Array.isArray(parsed.recentActivity)
        ? parsed.recentActivity
        : DEFAULT_ADMIN_PROFILE.recentActivity,
    };
  } catch {
    return DEFAULT_ADMIN_PROFILE;
  }
}

export function saveAdminProfile(
  partial: Partial<AdminStaffProfile>
): AdminStaffProfile {
  const next: AdminStaffProfile = {
    ...loadAdminProfile(),
    ...partial,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        ADMIN_PROFILE_STORAGE_KEY,
        JSON.stringify(next)
      );
      window.dispatchEvent(new Event(ADMIN_PROFILE_EVENT));
    } catch {}
  }
  return next;
}

export function appendAdminActivity(action: string): AdminStaffProfile {
  const current = loadAdminProfile();
  const entry: AdminActivityEntry = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    timestamp: new Date().toISOString(),
  };
  return saveAdminProfile({
    recentActivity: [entry, ...current.recentActivity].slice(0, 20),
  });
}

export function useAdminProfile(): AdminStaffProfile {
  const [profile, setProfile] = useState<AdminStaffProfile>(DEFAULT_ADMIN_PROFILE);

  useEffect(() => {
    const sync = () => setProfile(loadAdminProfile());
    sync();
    window.addEventListener(ADMIN_PROFILE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ADMIN_PROFILE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return profile;
}
