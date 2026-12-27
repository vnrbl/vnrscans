export interface DomainMailbox {
  id: string;
  local_part: string;
  domain: string;
  address: string;
  display_name: string;
  role_badge: string;
  description: string | null;
  accent_color: string;
  signature_text: string;
  signature_html: string;
  forward_to: string | null;
  auto_reply_enabled: boolean;
  auto_reply_subject: string | null;
  auto_reply_body: string | null;
  is_system: boolean;
  is_active: boolean;
  daily_quota: number;
  sent_today: number;
  unreadCount: number;
  threadCount: number;
}

export interface MailTemplate {
  id: string;
  slug: string;
  name: string;
  category: string;
  default_mailbox: string | null;
  subject_template: string;
  body_text: string;
}

export interface MailSuppression {
  id: string;
  email: string;
  reason: string;
  notes: string | null;
  created_at: string;
}

export interface MailOverviewResponse {
  domain: string;
  webmailHost: string;
  mailboxes: DomainMailbox[];
  folderCounts: {
    inbox: number;
    inboxUnread: number;
    starred: number;
    sent: number;
    drafts: number;
    archive: number;
    spam: number;
    trash: number;
  };
  labelCounts?: Record<string, number>;
  recentContacts?: Array<{ email: string; name: string | null }>;
  initialThreads?: MailThread[];
  templates: MailTemplate[];
  suppressions: MailSuppression[];
  securityHealth: {
    reachable: boolean;
    outboundBinding: boolean;
    inboundRouting: string;
    edgeUrl: string;
    secretConfigured: boolean;
    latencyMs: number;
    spf: { status: string; record: string };
    dkim: { status: string; selector: string };
    dmarc: { status: string; policy: string };
    mx: { status: string; routing: string };
  };
}

export interface MailThread {
  id: string;
  mailbox_id: string | null;
  mailbox_address: string;
  subject: string;
  participant_email: string;
  participant_name: string | null;
  folder: "inbox" | "sent" | "drafts" | "archive" | "spam" | "trash";
  is_starred: boolean;
  is_unread: boolean;
  labels: string[];
  snippet: string;
  message_count: number;
  has_attachments: boolean;
  security_verdict: "verified" | "neutral" | "warning" | "spoof_risk";
  last_message_at: string;
}

export interface MailAttachmentMeta {
  filename: string;
  mimeType: string;
  size: number;
  storageKey: string;
}

export interface MailMessage {
  id: string;
  thread_id: string;
  direction: "inbound" | "outbound" | "draft";
  from_address: string;
  from_name: string | null;
  to_addresses: Array<{ email: string; name?: string | null }>;
  cc_addresses: Array<{ email: string; name?: string | null }>;
  bcc_addresses: Array<{ email: string; name?: string | null }>;
  reply_to: string | null;
  subject: string;
  text_body: string;
  html_body: string;
  rfc_message_id: string | null;
  in_reply_to: string | null;
  provider_message_id: string | null;
  delivery_status: string;
  spf_result: string | null;
  dkim_result: string | null;
  dmarc_result: string | null;
  raw_headers: Record<string, string>;
  attachments: MailAttachmentMeta[];
  size_bytes: number;
  created_at: string;
}

export type MailFolder =
  | "inbox"
  | "starred"
  | "sent"
  | "drafts"
  | "archive"
  | "spam"
  | "trash";

export type MailLayoutMode = "split" | "list";
export type MailDensityMode = "comfortable" | "compact";
export type ComposerDockMode = "docked" | "maximized" | "minimized";

export interface ComposerDraftAttachment {
  filename: string;
  mimeType: string;
  base64: string;
  size: number;
}

export interface ComposerPreset {
  from?: string;
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
  threadId?: string | null;
  draftThreadId?: string | null;
  inReplyToMessageId?: string | null;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getSenderInitials(
  name: string | null | undefined,
  email: string | null | undefined
): string {
  const cleanName = (name || "")
    .replace(/[<>"'()[\]]/g, " ")
    .trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const local = (email || "?").split("@")[0] || "?";
  const segs = local.split(/[._-]+/).filter(Boolean);
  if (segs.length >= 2) {
    return `${segs[0][0] || ""}${segs[1][0] || ""}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

const AVATAR_PALETTES: Array<{
  darkBg: string;
  darkFg: string;
  lightBg: string;
  lightFg: string;
}> = [
  { darkBg: "rgba(59, 130, 246, 0.20)", darkFg: "#93c5fd", lightBg: "#dbeafe", lightFg: "#1d4ed8" },
  { darkBg: "rgba(16, 185, 129, 0.20)", darkFg: "#6ee7b7", lightBg: "#d1fae5", lightFg: "#047857" },
  { darkBg: "rgba(168, 85, 247, 0.20)", darkFg: "#d8b4fe", lightBg: "#f3e8ff", lightFg: "#7e22ce" },
  { darkBg: "rgba(245, 158, 11, 0.20)", darkFg: "#fcd34d", lightBg: "#fef3c7", lightFg: "#b45309" },
  { darkBg: "rgba(236, 72, 153, 0.20)", darkFg: "#f9a8d4", lightBg: "#fce7f3", lightFg: "#be185d" },
  { darkBg: "rgba(14, 165, 233, 0.20)", darkFg: "#7dd3fc", lightBg: "#e0f2fe", lightFg: "#0369a1" },
  { darkBg: "rgba(99, 102, 241, 0.20)", darkFg: "#a5b4fc", lightBg: "#e0e7ff", lightFg: "#4338ca" },
  { darkBg: "rgba(239, 68, 68, 0.20)", darkFg: "#fca5a5", lightBg: "#fee2e2", lightFg: "#b91c1c" },
];

export function getAvatarPalette(
  seed: string,
  isDark: boolean
): { backgroundColor: string; color: string } {
  let hash = 0;
  const s = (seed || "mail").toLowerCase();
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) | 0;
  }
  const entry = AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
  return isDark
    ? { backgroundColor: entry.darkBg, color: entry.darkFg }
    : { backgroundColor: entry.lightBg, color: entry.lightFg };
}

export function formatMessageHeaderDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const timeStr = d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return `Today, ${timeStr}`;
  }
  if (d.getFullYear() === now.getFullYear()) {
    const dayStr = d.toLocaleDateString([], { month: "short", day: "numeric" });
    return `${dayStr}, ${timeStr}`;
  }
  return d.toLocaleDateString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatCompactMailDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  if (d.getFullYear() === now.getFullYear()) {
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  }
  return d.toLocaleDateString([], {
    year: "2-digit",
    month: "numeric",
    day: "numeric",
  });
}
