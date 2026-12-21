"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Gavel,
  Megaphone,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  ROLE_COLOR_SWATCHES,
  loadLocalMembers,
  loadLocalRoles,
  saveLocalMembers,
  saveLocalRoles,
  sortRolesByHierarchy,
  type DiscordRole,
  type LocalMemberRecord,
  type RolePermissions,
} from "@/lib/roles-store";
import {
  deleteAnnouncement,
  resolveModItem,
  upsertAnnouncement,
  useStudioState,
} from "@/lib/studio-store";
import { appendAdminActivity } from "@/lib/admin-profile-store";
import {
  fetchDbRolesAndMembers,
  setDbMemberBan,
  setDbMemberRole,
  upsertDbCustomRole,
} from "@/lib/admin-db";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

type TeamTab = "roles" | "members" | "moderation" | "announcements";

const EMPTY_ROLE_PERMISSIONS: RolePermissions = {
  manageSeries: false,
  uploadChapters: false,
  publishSchedule: false,
  moderateComments: false,
  banUsers: false,
  manageRoles: false,
  viewAnalytics: false,
  manageSettings: false,
};

const PERMISSION_LABELS: Array<{ key: keyof RolePermissions; label: string; desc: string }> = [
  { key: "manageSettings", label: "Site Settings", desc: "Full access to site settings & studio" },
  { key: "manageRoles", label: "Manage Roles", desc: "Create, color & order staff roles" },
  { key: "banUsers", label: "Ban / Moderate Users", desc: "Toggle VIP, mute & ban users" },
  { key: "uploadChapters", label: "Upload Chapters", desc: "Use the Chapter Upload Studio" },
  { key: "manageSeries", label: "Manage Catalog", desc: "Create, edit & delete series" },
  { key: "publishSchedule", label: "Publish Scheduled", desc: "Release queued chapters early" },
  { key: "moderateComments", label: "Moderate Comments", desc: "Resolve reports & remove comments" },
  { key: "viewAnalytics", label: "View Analytics", desc: "Inspect studio KPIs & release stats" },
];

export default function AdminTeamPage() {
  const studio = useStudioState();
  const [tab, setTab] = useState<TeamTab>("roles");
  const [roles, setRoles] = useState<DiscordRole[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [members, setMembers] = useState<LocalMemberRecord[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");

  useEffect(() => {
    const r = sortRolesByHierarchy(loadLocalRoles());
    setRoles(r);
    setSelectedRoleId(r[0]?.id || "");
    setMembers(loadLocalMembers());
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void fetchDbRolesAndMembers().then((res) => {
      if (cancelled || !res) return;
      if (res.roles.length > 0) {
        const sorted = sortRolesByHierarchy(res.roles);
        setRoles(sorted);
        setSelectedRoleId(sorted[0]?.id || "");
        saveLocalRoles(sorted);
      }
      if (res.members.length > 0) {
        setMembers(res.members);
        saveLocalMembers(res.members);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeRole = roles.find((r) => r.id === selectedRoleId) || roles[0];

  const updateRole = (id: string, patch: Partial<DiscordRole>) => {
    const next = roles.map((r) => (r.id === id ? { ...r, ...patch } : r));
    setRoles(next);
    saveLocalRoles(next);
    const updated = next.find((r) => r.id === id);
    if (updated && isSupabaseConfigured()) void upsertDbCustomRole(updated);
  };

  const handleCreateRole = () => {
    const created: DiscordRole = {
      id: `role-${Date.now()}`,
      name: "New Role",
      color: "#a855f7",
      position: roles.length + 1,
      hoist: false,
      mentionable: false,
      description: "Custom scanlation role",
      permissions: { ...EMPTY_ROLE_PERMISSIONS },
    };
    const next = sortRolesByHierarchy([...roles, created]);
    setRoles(next);
    saveLocalRoles(next);
    if (isSupabaseConfigured()) void upsertDbCustomRole(created);
    setSelectedRoleId(created.id);
    toast.success("Created new Discord-style role");
  };

  const handleDeleteRole = (id: string) => {
    const next = roles.filter((r) => r.id !== id);
    setRoles(next);
    saveLocalRoles(next);
    if (isSupabaseConfigured()) void supabase.from("custom_roles").delete().eq("id", id);
    setSelectedRoleId(next[0]?.id || "");
    toast.success("Deleted role");
  };

  const toggleMemberRole = (memberId: string, roleId: string) => {
    let assigned = false;
    const next = members.map((m) => {
      if (m.id !== memberId) return m;
      const has = m.roleIds.includes(roleId);
      assigned = !has;
      return {
        ...m,
        roleIds: has ? m.roleIds.filter((r) => r !== roleId) : [...m.roleIds, roleId],
      };
    });
    setMembers(next);
    saveLocalMembers(next);
    if (isSupabaseConfigured()) void setDbMemberRole(memberId, roleId, assigned);
  };

  const toggleMemberBan = (memberId: string) => {
    let nextBanned = false;
    const next = members.map((m) => {
      if (m.id !== memberId) return m;
      nextBanned = !m.isBanned;
      return { ...m, isBanned: nextBanned };
    });
    setMembers(next);
    saveLocalMembers(next);
    if (isSupabaseConfigured()) void setDbMemberBan(memberId, nextBanned);
    toast.success("Updated member status");
  };

  const filteredMembers = members.filter((m) =>
    m.username.toLowerCase().includes(memberSearch.trim().toLowerCase())
  );

  const handlePostAnnouncement = () => {
    if (!annTitle.trim() || !annMessage.trim()) {
      toast.error("Enter both title and message");
      return;
    }
    upsertAnnouncement({
      id: `ann-${Date.now()}`,
      title: annTitle.trim(),
      message: annMessage.trim(),
      type: "info",
      active: true,
      createdAt: new Date().toISOString(),
    });
    appendAdminActivity(`Posted announcement: ${annTitle.trim()}`);
    setAnnTitle("");
    setAnnMessage("");
    toast.success("Announcement published");
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="editorial-eyebrow text-purple-300">Unified Access Control</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Team, Roles &amp; Moderation
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Discord-style role hierarchy, staff roster, comment reports, and announcements in one hub.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/50 p-1">
          {[
            { id: "roles" as const, label: "Discord Roles", icon: Shield },
            { id: "members" as const, label: "Members", icon: Users },
            { id: "moderation" as const, label: `Mod Queue (${studio.modQueue.filter((m) => m.status === "open").length})`, icon: Gavel },
            { id: "announcements" as const, label: "Announcements", icon: Megaphone },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                tab === t.id ? "bg-purple-600 text-white" : "text-neutral-400 hover:text-white"
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: DISCORD ROLES */}
      {tab === "roles" && (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-3 space-y-2">
            <Button onClick={handleCreateRole} size="sm" className="w-full bg-purple-600 hover:bg-purple-500 text-xs">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Role
            </Button>
            <div className="space-y-1">
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs cursor-pointer transition-colors ${
                    activeRole?.id === r.id
                      ? "bg-white/10 text-white font-semibold"
                      : "text-neutral-400 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="truncate flex-1">{r.name}</span>
                </button>
              ))}
            </div>
          </div>

          {activeRole && (
            <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs font-semibold"
                    style={{ color: activeRole.color }}
                  >
                    ● {activeRole.name}
                  </span>
                  <span className="text-[11px] font-mono text-neutral-500">
                    Live Badge Preview
                  </span>
                </div>
                {roles.length > 1 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDeleteRole(activeRole.id)}
                    className="border-rose-500/30 text-rose-300 text-xs"
                  >
                    <Trash2 className="mr-1 h-3 w-3" />
                    Delete
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Role Name</Label>
                  <Input
                    value={activeRole.name}
                    onChange={(e) => updateRole(activeRole.id, { name: e.target.value })}
                    className="bg-black/50 border-white/15"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Badge Color</Label>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {ROLE_COLOR_SWATCHES.slice(0, 8).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => updateRole(activeRole.id, { color: hex })}
                        className={`h-6 w-6 rounded-full border cursor-pointer ${
                          activeRole.color === hex ? "border-white scale-110" : "border-white/20"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 pt-2 border-t border-white/10">
                {PERMISSION_LABELS.map((perm) => (
                  <div
                    key={perm.key}
                    className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2.5"
                  >
                    <div className="pr-2">
                      <div className="text-xs font-medium text-white">{perm.label}</div>
                      <div className="text-[10px] text-neutral-500">{perm.desc}</div>
                    </div>
                    <Switch
                      checked={Boolean(activeRole.permissions[perm.key])}
                      onCheckedChange={(v) =>
                        updateRole(activeRole.id, {
                          permissions: { ...activeRole.permissions, [perm.key]: v },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MEMBERS */}
      {tab === "members" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
            <Input
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search members..."
              className="pl-9 bg-black/50 border-white/15"
            />
          </div>

          <div className="space-y-2.5">
            {filteredMembers.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/35 px-4 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white flex items-center gap-2">
                    {m.displayName || m.username}
                    {m.isBanned && (
                      <Badge className="bg-rose-500/20 text-rose-300 text-[10px]">Banned</Badge>
                    )}
                  </div>
                  <div className="text-xs text-neutral-400">@{m.username}</div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {roles.slice(0, 5).map((r) => {
                    const has = m.roleIds.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleMemberRole(m.id, r.id)}
                        className={`rounded-full border px-2 py-0.5 text-[10px] cursor-pointer transition-all ${
                          has
                            ? "border-white/30 bg-white/10 text-white"
                            : "border-white/10 text-neutral-500 hover:text-neutral-200"
                        }`}
                      >
                        <span
                          className="inline-block h-1.5 w-1.5 rounded-full mr-1"
                          style={{ backgroundColor: r.color }}
                        />
                        {r.name}
                      </button>
                    );
                  })}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleMemberBan(m.id)}
                    className="h-7 border-rose-500/30 text-[11px] text-rose-300 ml-1"
                  >
                    {m.isBanned ? "Unban" : "Ban"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MODERATION QUEUE */}
      {tab === "moderation" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3">
          {studio.modQueue.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/35 p-4"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">@{item.user}</span>
                  <Badge variant="outline" className="text-[10px] border-amber-500/35 text-amber-300">
                    {item.reason}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {item.status}
                  </Badge>
                </div>
                <p className="text-xs text-neutral-300">&ldquo;{item.content}&rdquo;</p>
                <div className="text-[11px] text-neutral-500">{item.seriesTitle}</div>
              </div>

              {item.status === "open" && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      resolveModItem(item.id, "resolved");
                      toast.success("Report resolved");
                    }}
                    className="border-emerald-500/35 text-emerald-300 text-xs"
                  >
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                    Resolve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      resolveModItem(item.id, "dismissed");
                      toast.success("Report dismissed");
                    }}
                    className="border-white/15 text-neutral-300 text-xs"
                  >
                    <XCircle className="mr-1 h-3.5 w-3.5" />
                    Dismiss
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: ANNOUNCEMENTS */}
      {tab === "announcements" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Create Sitewide Announcement</h3>
            <Input
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title"
              className="bg-black/50 border-white/15"
            />
            <Input
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              placeholder="Short banner message shown to readers..."
              className="bg-black/50 border-white/15"
            />
            <Button onClick={handlePostAnnouncement} size="sm" className="bg-purple-600 hover:bg-purple-500 text-xs">
              Publish Announcement
            </Button>
          </div>

          <div className="space-y-2">
            {studio.announcements.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[var(--surface-1)]/90 px-4 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{a.title}</div>
                  <div className="text-xs text-neutral-400">{a.message}</div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => deleteAnnouncement(a.id)}
                  className="border-rose-500/30 text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
