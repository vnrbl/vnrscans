/**
 * Shared Discord-Style Role, Team Member & Profile Preferences Store
 *
 * Keeps `/admin/permissions` (Role Studio), `/admin/users` (Member Control),
 * and `/profile` (Discord × atsu.moe Profile) synchronized in real time.
 * In Demo Mode changes persist cleanly to localStorage; when Supabase is
 * configured these defaults seed/augment the UI without blocking DB sync.
 */

export interface RolePermissions {
  manageSeries: boolean;
  uploadChapters: boolean;
  publishSchedule: boolean;
  moderateComments: boolean;
  banUsers: boolean;
  manageRoles: boolean;
  viewAnalytics: boolean;
  manageSettings: boolean;
}

export interface DiscordRole {
  id: string;
  name: string;
  color: string;
  position: number;
  hoist: boolean;
  mentionable: boolean;
  description: string;
  permissions: RolePermissions;
}

export type PresenceStatus = "online" | "idle" | "dnd" | "invisible";

export interface LocalMemberRecord {
  id: string;
  username: string;
  displayName: string;
  email: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string;
  customStatus: string;
  presence: PresenceStatus;
  roleIds: string[];
  isVip: boolean;
  isBanned: boolean;
  banReason?: string;
  level: number;
  streak: number;
  chaptersRead: number;
  joinedAt: string;
}

export interface MediaFraming {
  x: number; // 0..100 horizontal focal point %
  y: number; // 0..100 vertical focal point %
  zoom: number; // 1.0..2.5 scale
  dim?: number; // 0..60 cover backdrop dim % (cover only)
}

export type AvatarShape = "rounded" | "circle";

export const DEFAULT_AVATAR_FRAME: MediaFraming = { x: 50, y: 50, zoom: 1 };
export const DEFAULT_BANNER_FRAME: MediaFraming = { x: 50, y: 25, zoom: 1, dim: 22 };

export const READER_TITLE_PRESETS = [
  "Shadow Monarch",
  "Binge Sovereign",
  "Night Owl",
  "Day-One Reader",
  "Lore Keeper",
  "Scanlation Patron",
] as const;

export interface LocalProfilePrefs {
  displayName: string;
  avatarUrl?: string;
  avatarFrame?: MediaFraming;
  avatarShape?: AvatarShape;
  bio: string;
  pronouns?: string;
  readerTitle?: string;
  bannerUrl: string;
  bannerFrame?: MediaFraming;
  customStatus: string;
  presence: PresenceStatus;
  accentHex: string;
  pinnedSeriesSlugs: string[];
  discordHandle: string;
  instagramHandle?: string;
  twitterHandle: string;
  malUsername?: string;
  anilistUsername?: string;
  websiteUrl: string;
}

export const ROLE_COLOR_SWATCHES = [
  "#a855f7", // Royal Purple
  "#f43f5e", // Crimson Rose
  "#38bdf8", // Sky Blue
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#ec4899", // Blossom Pink
  "#6366f1", // Indigo
  "#eab308", // Gold
  "#14b8a6", // Teal
  "#94a3b8", // Slate
] as const;

export const BANNER_PRESETS = [
  {
    id: "solo-leveling",
    label: "Solo Leveling",
    url: "/demo-catalog/banners/solo-leveling.webp",
  },
  {
    id: "omniscient-reader",
    label: "Omniscient Reader",
    url: "/demo-catalog/banners/omniscient-reader.webp",
  },
  {
    id: "tower-of-god",
    label: "Tower of God",
    url: "/demo-catalog/banners/tower-of-god.webp",
  },
  {
    id: "estate-developer",
    label: "Estate Developer",
    url: "/demo-catalog/banners/the-greatest-estate-developer.webp",
  },
  {
    id: "blossoming-blade",
    label: "Blossoming Blade",
    url: "/demo-catalog/banners/return-of-the-blossoming-blade.webp",
  },
  {
    id: "obsidian-violet",
    label: "Obsidian Violet",
    url: "linear-gradient(135deg, #1b0b2e 0%, #4c1d95 45%, #09090f 100%)",
  },
] as const;

export const DEFAULT_DISCORD_ROLES: DiscordRole[] = [
  {
    id: "role-group-lead",
    name: "Group Lead",
    color: "#a855f7",
    position: 100,
    hoist: true,
    mentionable: true,
    description: "Owner of the scanlation group with unrestricted access.",
    permissions: {
      manageSeries: true,
      uploadChapters: true,
      publishSchedule: true,
      moderateComments: true,
      banUsers: true,
      manageRoles: true,
      viewAnalytics: true,
      manageSettings: true,
    },
  },
  {
    id: "role-admin",
    name: "Admin",
    color: "#f43f5e",
    position: 90,
    hoist: true,
    mentionable: true,
    description: "Full administrative control over catalog, users, and moderation.",
    permissions: {
      manageSeries: true,
      uploadChapters: true,
      publishSchedule: true,
      moderateComments: true,
      banUsers: true,
      manageRoles: true,
      viewAnalytics: true,
      manageSettings: true,
    },
  },
  {
    id: "role-moderator",
    name: "Moderator",
    color: "#38bdf8",
    position: 70,
    hoist: true,
    mentionable: true,
    description: "Manages community comments, reports, and user timeouts/bans.",
    permissions: {
      manageSeries: false,
      uploadChapters: false,
      publishSchedule: false,
      moderateComments: true,
      banUsers: true,
      manageRoles: false,
      viewAnalytics: true,
      manageSettings: false,
    },
  },
  {
    id: "role-translator",
    name: "Translator",
    color: "#10b981",
    position: 60,
    hoist: true,
    mentionable: false,
    description: "Translates raw Korean/Japanese/Chinese chapters into English.",
    permissions: {
      manageSeries: true,
      uploadChapters: true,
      publishSchedule: false,
      moderateComments: false,
      banUsers: false,
      manageRoles: false,
      viewAnalytics: false,
      manageSettings: false,
    },
  },
  {
    id: "role-typesetter",
    name: "Typesetter",
    color: "#f59e0b",
    position: 50,
    hoist: true,
    mentionable: false,
    description: "Places cleaned dialogue and SFX typography on chapter pages.",
    permissions: {
      manageSeries: false,
      uploadChapters: true,
      publishSchedule: false,
      moderateComments: false,
      banUsers: false,
      manageRoles: false,
      viewAnalytics: false,
      manageSettings: false,
    },
  },
  {
    id: "role-qc",
    name: "Quality Checker",
    color: "#ec4899",
    position: 45,
    hoist: false,
    mentionable: false,
    description: "Reviews finished chapters before public release.",
    permissions: {
      manageSeries: false,
      uploadChapters: true,
      publishSchedule: true,
      moderateComments: false,
      banUsers: false,
      manageRoles: false,
      viewAnalytics: false,
      manageSettings: false,
    },
  },
  {
    id: "role-uploader",
    name: "Uploader",
    color: "#6366f1",
    position: 40,
    hoist: false,
    mentionable: false,
    description: "Uploads chapter archives and manages release scheduling.",
    permissions: {
      manageSeries: false,
      uploadChapters: true,
      publishSchedule: true,
      moderateComments: false,
      banUsers: false,
      manageRoles: false,
      viewAnalytics: false,
      manageSettings: false,
    },
  },
  {
    id: "role-vip",
    name: "VIP Reader",
    color: "#eab308",
    position: 20,
    hoist: true,
    mentionable: false,
    description: "Supporter badge with golden profile highlight.",
    permissions: {
      manageSeries: false,
      uploadChapters: false,
      publishSchedule: false,
      moderateComments: false,
      banUsers: false,
      manageRoles: false,
      viewAnalytics: false,
      manageSettings: false,
    },
  },
  {
    id: "role-member",
    name: "Member",
    color: "#94a3b8",
    position: 10,
    hoist: false,
    mentionable: false,
    description: "Standard registered community reader.",
    permissions: {
      manageSeries: false,
      uploadChapters: false,
      publishSchedule: false,
      moderateComments: false,
      banUsers: false,
      manageRoles: false,
      viewAnalytics: false,
      manageSettings: false,
    },
  },
];

export const DEMO_TEAM_MEMBERS: LocalMemberRecord[] = [
  {
    id: "demo-admin-00000000-0000-0000-0000-000000000001",
    username: "admin",
    displayName: "Group Lead",
    email: "admin@demo.local",
    bio: "Managing releases, scanlation QC, and reader experience. Currently binging Omniscient Reader & Solo Leveling.",
    avatarUrl: null,
    bannerUrl: "/demo-catalog/banners/solo-leveling.webp",
    customStatus: "Reviewing Chapter 5 proofs",
    presence: "online",
    roleIds: ["role-group-lead", "role-admin", "role-vip"],
    isVip: true,
    isBanned: false,
    level: 24,
    streak: 42,
    chaptersRead: 618,
    joinedAt: "2026-01-12T00:00:00.000Z",
  },
  {
    id: "demo-member-minji",
    username: "minji_tl",
    displayName: "Minji (KR→EN)",
    email: "minji@demo.local",
    bio: "Lead Korean translator. Murim & fantasy enthusiast.",
    avatarUrl: null,
    bannerUrl: "/demo-catalog/banners/return-of-the-blossoming-blade.webp",
    customStatus: "Translating Blossoming Blade Ch. 5",
    presence: "online",
    roleIds: ["role-translator", "role-qc"],
    isVip: true,
    isBanned: false,
    level: 19,
    streak: 28,
    chaptersRead: 492,
    joinedAt: "2026-02-04T00:00:00.000Z",
  },
  {
    id: "demo-member-kai",
    username: "kai_ts",
    displayName: "Kai Typesets",
    email: "kai@demo.local",
    bio: "SFX redraws, bubbles, and crisp webtoon lettering.",
    avatarUrl: null,
    bannerUrl: "/demo-catalog/banners/omniscient-reader.webp",
    customStatus: "Cleaning ORV spread panels",
    presence: "idle",
    roleIds: ["role-typesetter", "role-uploader"],
    isVip: false,
    isBanned: false,
    level: 16,
    streak: 15,
    chaptersRead: 344,
    joinedAt: "2026-03-19T00:00:00.000Z",
  },
  {
    id: "demo-member-sora",
    username: "sora_mod",
    displayName: "Sora",
    email: "sora@demo.local",
    bio: "Keeping comment threads friendly and spoiler-tagged.",
    avatarUrl: null,
    bannerUrl: "/demo-catalog/banners/tower-of-god.webp",
    customStatus: "Checking report queue",
    presence: "dnd",
    roleIds: ["role-moderator"],
    isVip: false,
    isBanned: false,
    level: 14,
    streak: 11,
    chaptersRead: 279,
    joinedAt: "2026-04-02T00:00:00.000Z",
  },
  {
    id: "demo-member-lloyd",
    username: "shovel_fan",
    displayName: "Lloyd Fan Club",
    email: "reader1@demo.local",
    bio: "Water is good. Lloyd is water.",
    avatarUrl: null,
    bannerUrl: "/demo-catalog/banners/the-greatest-estate-developer.webp",
    customStatus: "Waiting for next update",
    presence: "online",
    roleIds: ["role-vip", "role-member"],
    isVip: true,
    isBanned: false,
    level: 12,
    streak: 19,
    chaptersRead: 205,
    joinedAt: "2026-05-15T00:00:00.000Z",
  },
  {
    id: "demo-member-guest",
    username: "night_reader",
    displayName: "Night Reader",
    email: "reader2@demo.local",
    bio: "Reading manhwa at 2 AM in OLED mode.",
    avatarUrl: null,
    bannerUrl: "linear-gradient(135deg, #1b0b2e 0%, #4c1d95 45%, #09090f 100%)",
    customStatus: "",
    presence: "invisible",
    roleIds: ["role-member"],
    isVip: false,
    isBanned: false,
    level: 5,
    streak: 3,
    chaptersRead: 64,
    joinedAt: "2026-08-21T00:00:00.000Z",
  },
];

export const DEFAULT_PROFILE_PREFS: LocalProfilePrefs = {
  displayName: "Group Lead",
  avatarFrame: DEFAULT_AVATAR_FRAME,
  avatarShape: "rounded",
  bio: "Scanlation lead & late-night manhwa reader. Organizing clean chapters, crisp typography, and zero-lag reading across desktop and mobile.",
  pronouns: "",
  readerTitle: "Shadow Monarch",
  bannerUrl: "/demo-catalog/banners/solo-leveling.webp",
  bannerFrame: DEFAULT_BANNER_FRAME,
  customStatus: "Reading Solo Leveling • Ch. 5",
  presence: "online",
  accentHex: "#a855f7",
  pinnedSeriesSlugs: [
    "solo-leveling",
    "omniscient-reader",
    "tower-of-god",
    "the-greatest-estate-developer",
    "return-of-the-blossoming-blade",
  ],
  discordHandle: "grouplead",
  instagramHandle: "",
  twitterHandle: "",
  malUsername: "",
  anilistUsername: "",
  websiteUrl: "",
};

const ROLES_KEY = "template_discord_roles_v1";
const MEMBERS_KEY = "template_team_members_v1";
const PROFILE_PREFS_KEY = "template_profile_prefs_v1";
export const ROLES_SYNC_EVENT = "template-roles-updated";
export const PROFILE_SYNC_EVENT = "template-profile-updated";

export function loadLocalRoles(): DiscordRole[] {
  if (typeof window === "undefined") return DEFAULT_DISCORD_ROLES;
  try {
    const raw = window.localStorage.getItem(ROLES_KEY);
    if (!raw) return DEFAULT_DISCORD_ROLES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_DISCORD_ROLES;
  } catch {
    return DEFAULT_DISCORD_ROLES;
  }
}

export function saveLocalRoles(roles: DiscordRole[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
    window.dispatchEvent(new Event(ROLES_SYNC_EVENT));
  } catch {}
}

export function loadLocalMembers(): LocalMemberRecord[] {
  if (typeof window === "undefined") return DEMO_TEAM_MEMBERS;
  try {
    const raw = window.localStorage.getItem(MEMBERS_KEY);
    if (!raw) return DEMO_TEAM_MEMBERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEMO_TEAM_MEMBERS;
  } catch {
    return DEMO_TEAM_MEMBERS;
  }
}

export function saveLocalMembers(members: LocalMemberRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
    window.dispatchEvent(new Event(ROLES_SYNC_EVENT));
  } catch {}
}

export function loadLocalProfilePrefs(): LocalProfilePrefs {
  if (typeof window === "undefined") return DEFAULT_PROFILE_PREFS;
  try {
    const raw = window.localStorage.getItem(PROFILE_PREFS_KEY);
    if (!raw) return DEFAULT_PROFILE_PREFS;
    const parsed = JSON.parse(raw) as Partial<LocalProfilePrefs>;
    return {
      ...DEFAULT_PROFILE_PREFS,
      ...parsed,
      avatarFrame: { ...DEFAULT_AVATAR_FRAME, ...(parsed.avatarFrame || {}) },
      bannerFrame: { ...DEFAULT_BANNER_FRAME, ...(parsed.bannerFrame || {}) },
      avatarShape: parsed.avatarShape === "circle" ? "circle" : "rounded",
      pronouns: parsed.pronouns ?? "",
      readerTitle: parsed.readerTitle || DEFAULT_PROFILE_PREFS.readerTitle,
      discordHandle: parsed.discordHandle ?? DEFAULT_PROFILE_PREFS.discordHandle,
      instagramHandle: parsed.instagramHandle ?? "",
      twitterHandle: parsed.twitterHandle ?? "",
      malUsername: parsed.malUsername ?? "",
      anilistUsername: parsed.anilistUsername ?? "",
      websiteUrl: parsed.websiteUrl ?? "",
    };
  } catch {
    return DEFAULT_PROFILE_PREFS;
  }
}

export function saveLocalProfilePrefs(prefs: LocalProfilePrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new Event(PROFILE_SYNC_EVENT));
  } catch {}
}

export function sortRolesByHierarchy(roles: DiscordRole[]): DiscordRole[] {
  return [...roles].sort((a, b) => b.position - a.position);
}

export const PRESENCE_META: Record<
  PresenceStatus,
  { label: string; color: string; desc: string }
> = {
  online: {
    label: "Online",
    color: "#22c55e",
    desc: "Active and visible to readers",
  },
  idle: {
    label: "Idle",
    color: "#f59e0b",
    desc: "Away from keyboard",
  },
  dnd: {
    label: "Do Not Disturb",
    color: "#f43f5e",
    desc: "Suppresses notifications",
  },
  invisible: {
    label: "Invisible",
    color: "#94a3b8",
    desc: "Appear offline to everyone",
  },
};
