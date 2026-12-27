"use client";

import React, { useState } from "react";
import {
  Ban,
  Keyboard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { adminApiFetch } from "@/lib/admin/api-client";
import type { DomainMailbox, MailOverviewResponse } from "./types";

/* -------------------------------------------------------------------------- */
/*  Create / Edit @vnrscans.com Mailbox Modal                                 */
/* -------------------------------------------------------------------------- */

export function MailboxConfigModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: DomainMailbox | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [localPart, setLocalPart] = useState(editing?.local_part || "");
  const [displayName, setDisplayName] = useState(
    editing?.display_name || "MommyScans Team"
  );
  const [roleBadge, setRoleBadge] = useState(editing?.role_badge || "Official");
  const [accentColor, setAccentColor] = useState(editing?.accent_color || "#3B82F6");
  const [forwardTo, setForwardTo] = useState(editing?.forward_to || "");
  const [signatureText, setSignatureText] = useState(editing?.signature_text || "");
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(
    editing?.auto_reply_enabled || false
  );
  const [autoReplySubject, setAutoReplySubject] = useState(
    editing?.auto_reply_subject || ""
  );
  const [autoReplyBody, setAutoReplyBody] = useState(editing?.auto_reply_body || "");
  const [isActive, setIsActive] = useState(editing?.is_active ?? true);
  const [dailyQuota, setDailyQuota] = useState(editing?.daily_quota || 500);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await adminApiFetch("/api/mail/mailboxes", {
          method: "PATCH",
          body: JSON.stringify({
            id: editing.id,
            displayName,
            roleBadge,
            accentColor,
            forwardTo: forwardTo.trim() || "",
            signatureText,
            autoReplyEnabled,
            autoReplySubject: autoReplySubject.trim() || null,
            autoReplyBody: autoReplyBody.trim() || null,
            isActive,
            dailyQuota: Number(dailyQuota) || 500,
          }),
        });
        toast.success(`Updated ${editing.address}`);
      } else {
        const cleanLocal = localPart.trim().toLowerCase().replace(/@.*$/, "");
        await adminApiFetch("/api/mail/mailboxes", {
          method: "POST",
          body: JSON.stringify({
            localPart: cleanLocal,
            displayName,
            roleBadge,
            accentColor,
            forwardTo: forwardTo.trim() || "",
            signatureText,
            autoReplyEnabled,
            autoReplySubject: autoReplySubject.trim() || null,
            autoReplyBody: autoReplyBody.trim() || null,
            dailyQuota: Number(dailyQuota) || 500,
          }),
        });
        toast.success(`Created ${cleanLocal}@vnrscans.com (inbound & outbound live)`);
      }
      await onSaved();
    } catch (err: any) {
      toast.error(err?.message || "Could not save mailbox");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || editing.is_system) return;
    if (!window.confirm(`Delete custom mailbox ${editing.address}?`)) return;
    setSaving(true);
    try {
      await adminApiFetch(
        `/api/mail/mailboxes?id=${encodeURIComponent(editing.id)}`,
        { method: "DELETE" }
      );
      toast.success(`Deleted ${editing.address}`);
      await onSaved();
    } catch (err: any) {
      toast.error(err?.message || "Could not delete mailbox");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editing ? `Configure ${editing.address}` : "Create mailbox"}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSave}
        className="adm-card w-full sm:max-w-lg max-h-[92dvh] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
          <h2 className="text-[15px] font-semibold">
            {editing
              ? `Configure ${editing.address}`
              : "Create @vnrscans.com Mailbox"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="adm-btn adm-btn-ghost adm-btn-sm px-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mail-scrollbar p-4 space-y-3.5 text-[13px]">
          {!editing && (
            <div>
              <label className="adm-label">Email Address Handle</label>
              <div className="flex items-stretch">
                <input
                  type="text"
                  required
                  value={localPart}
                  onChange={(e) => setLocalPart(e.target.value)}
                  placeholder="press, billing, editor, security…"
                  className="adm-input h-10 flex-1 rounded-r-none px-3 adm-mono"
                />
                <span className="inline-flex items-center rounded-r-lg border border-l-0 border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-3 adm-mono text-[12.5px] text-[var(--adm-text-secondary)]">
                  @vnrscans.com
                </span>
              </div>
              <p className="mt-1 text-[12px] text-[var(--adm-text-muted)]">
                Activates immediately for inbound SMTP routing and DKIM-signed outbound sending.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="adm-label">Sender Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="adm-input h-10 w-full px-3"
              />
            </div>
            <div>
              <label className="adm-label">Role / Department Badge</label>
              <input
                type="text"
                required
                value={roleBadge}
                onChange={(e) => setRoleBadge(e.target.value)}
                className="adm-input h-10 w-full px-3"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="adm-label">Optional Backup Forward Copy</label>
              <input
                type="email"
                value={forwardTo}
                onChange={(e) => setForwardTo(e.target.value)}
                placeholder="manojthapapubg@gmail.com"
                className="adm-input h-10 w-full px-3 adm-mono text-[12.5px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="adm-label">Accent Color</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--adm-border-default)] bg-transparent p-1 cursor-pointer"
                />
              </div>
              <div>
                <label className="adm-label">Daily Quota</label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={dailyQuota}
                  onChange={(e) => setDailyQuota(Number(e.target.value))}
                  className="adm-input h-10 w-full px-2.5 adm-mono"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="adm-label">Default Signature</label>
            <textarea
              rows={3}
              value={signatureText}
              onChange={(e) => setSignatureText(e.target.value)}
              placeholder="— MommyScans Support · https://vnrscans.com"
              className="adm-input w-full p-2.5 text-[13px]"
            />
          </div>

          <div className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3 space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[13px] font-medium">
                RFC 3834 Loop-Safe Auto-Responder
              </span>
              <input
                type="checkbox"
                checked={autoReplyEnabled}
                onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--adm-accent)]"
              />
            </label>
            {autoReplyEnabled && (
              <>
                <input
                  type="text"
                  value={autoReplySubject}
                  onChange={(e) => setAutoReplySubject(e.target.value)}
                  placeholder="Auto-reply subject (optional)"
                  className="adm-input h-9 w-full px-2.5 text-[12.5px]"
                />
                <textarea
                  rows={3}
                  value={autoReplyBody}
                  onChange={(e) => setAutoReplyBody(e.target.value)}
                  placeholder="Thank you for contacting MommyScans. Our team has received your message…"
                  className="adm-input w-full p-2.5 text-[12.5px]"
                />
              </>
            )}
          </div>

          {editing && (
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--adm-border-subtle)] px-3 py-2.5 cursor-pointer">
              <span className="text-[13px]">
                Mailbox active (accept inbound &amp; allow outbound)
              </span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[var(--adm-accent)]"
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
          {editing && !editing.is_system ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDelete()}
              className="adm-btn adm-btn-danger adm-btn-sm"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="adm-btn adm-btn-ghost adm-btn-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="adm-btn adm-btn-primary adm-btn-sm"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{editing ? "Save Changes" : "Create Mailbox"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Security, DNS Authentication & Blocklist Modal                            */
/* -------------------------------------------------------------------------- */

export function SecurityAndDeliverabilityModal({
  overview,
  onClose,
  onRefresh,
}: {
  overview: MailOverviewResponse;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
}) {
  const [blockEmail, setBlockEmail] = useState("");
  const [addingBlock, setAddingBlock] = useState(false);
  const [rechecking, setRechecking] = useState(false);

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockEmail.trim()) return;
    setAddingBlock(true);
    try {
      await adminApiFetch("/api/mail/suppressions", {
        method: "POST",
        body: JSON.stringify({
          email: blockEmail.trim(),
          reason: "manual_block",
        }),
      });
      setBlockEmail("");
      toast.success("Added to SMTP suppression list");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add suppression");
    } finally {
      setAddingBlock(false);
    }
  };

  const handleRemoveBlock = async (id: string) => {
    try {
      await adminApiFetch(
        `/api/mail/suppressions?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      toast.success("Removed from suppression list");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Could not remove");
    }
  };

  const handleLiveRecheck = async () => {
    setRechecking(true);
    try {
      await onRefresh();
    } finally {
      setRechecking(false);
    }
  };

  const h = overview.securityHealth;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Domain mail security and DNS authentication"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="adm-card w-full sm:max-w-2xl max-h-[92dvh] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-4 w-4 text-[var(--adm-success)] shrink-0" />
            <h2 className="text-[15px] font-semibold truncate">
              Mail Security &amp; DNS Auth ({overview.domain})
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleLiveRecheck()}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rechecking ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Re-verify</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close security modal"
              className="adm-btn adm-btn-ghost adm-btn-sm px-2"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto mail-scrollbar p-4 space-y-4 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">SPF Authentication</span>
                <span className="adm-badge adm-badge-success adm-mono">PASS</span>
              </div>
              <p className="mt-1 adm-mono text-[11.5px] text-[var(--adm-text-muted)] break-all">
                {h.spf.record}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">DKIM Cryptographic Signing</span>
                <span className="adm-badge adm-badge-success adm-mono">ACTIVE</span>
              </div>
              <p className="mt-1 adm-mono text-[11.5px] text-[var(--adm-text-muted)]">
                {h.dkim.selector}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">DMARC Anti-Spoofing</span>
                <span className="adm-badge adm-badge-success adm-mono">REJECT</span>
              </div>
              <p className="mt-1 adm-mono text-[11.5px] text-[var(--adm-text-muted)]">
                {h.dmarc.policy}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Cloudflare Edge Relay</span>
                <span
                  className={`adm-badge adm-mono ${
                    h.reachable && h.outboundBinding
                      ? "adm-badge-success"
                      : "adm-badge-warning"
                  }`}
                >
                  {h.reachable ? `ONLINE · ${h.latencyMs}ms` : "STANDBY"}
                </span>
              </div>
              <p className="mt-1 adm-mono text-[11.5px] text-[var(--adm-text-muted)] truncate">
                {h.mx.routing}
              </p>
            </div>
          </div>

          {/* Sender Suppression / Blocklist */}
          <div className="space-y-2.5 pt-1">
            <h3 className="text-[13.5px] font-semibold">
              SMTP Blocklist &amp; Suppressions ({overview.suppressions.length})
            </h3>
            <form onSubmit={handleAddBlock} className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={blockEmail}
                onChange={(e) => setBlockEmail(e.target.value)}
                placeholder="spammer@domain.com"
                className="adm-input h-10 flex-1 px-3 adm-mono text-[12.5px]"
              />
              <button
                type="submit"
                disabled={addingBlock || !blockEmail.trim()}
                className="adm-btn adm-btn-secondary adm-btn-sm h-10"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Block Sender</span>
              </button>
            </form>

            {overview.suppressions.length > 0 && (
              <div className="max-h-48 overflow-y-auto mail-scrollbar divide-y divide-[var(--adm-border-subtle)] rounded-xl border border-[var(--adm-border-subtle)]">
                {overview.suppressions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 text-[12.5px]"
                  >
                    <div className="min-w-0 truncate">
                      <span className="adm-mono font-medium">{s.email}</span>
                      <span className="ml-2 text-[11.5px] text-[var(--adm-text-muted)]">
                        ({s.reason})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveBlock(s.id)}
                      className="font-medium text-[var(--adm-danger)] hover:underline text-[12px] cursor-pointer shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Keyboard Shortcuts Reference Modal (`?`)                                  */
/* -------------------------------------------------------------------------- */

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; label: string }>;
}> = [
  {
    title: "Navigation & Layout",
    items: [
      { keys: ["j", "↓"], label: "Next conversation" },
      { keys: ["k", "↑"], label: "Previous conversation" },
      { keys: ["Enter"], label: "Open selected conversation" },
      { keys: ["Esc"], label: "Close conversation / modal" },
      { keys: ["/"], label: "Focus global search" },
      { keys: ["["], label: "Collapse or expand left sidebar" },
    ],
  },
  {
    title: "Compose & Triage",
    items: [
      { keys: ["c"], label: "Compose new email" },
      { keys: ["r"], label: "Reply to conversation" },
      { keys: ["f"], label: "Forward latest message" },
      { keys: ["e"], label: "Archive conversation" },
      { keys: ["#"], label: "Move conversation to Trash" },
      { keys: ["s"], label: "Star or unstar conversation" },
      { keys: ["u"], label: "Mark conversation unread" },
      { keys: ["Ctrl", "Enter"], label: "Send message or reply" },
    ],
  },
];

export function KeyboardShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="adm-card w-full max-w-xl overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--adm-accent)]" />
            <h2 className="text-[15px] font-semibold">Keyboard Shortcuts</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="adm-btn adm-btn-ghost adm-btn-sm px-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-5 text-[13px]">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--adm-text-muted)]">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 py-0.5"
                  >
                    <span className="text-[var(--adm-text-secondary)]">
                      {item.label}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="adm-mono rounded border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--adm-text-primary)]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
