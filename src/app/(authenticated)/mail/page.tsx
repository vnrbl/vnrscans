"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  AtSign,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Inbox,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MailOpen,
  MailPlus,
  Menu,
  Monitor,
  Moon,
  Paperclip,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminApiFetch, getAdminAuthHeaders } from "@/lib/admin/api-client";
import { BrandLogo } from "@/components/BrandLogo";
import { useAdminTheme } from "@/components/admin/enterprise/AdminThemeContext";
import { formatTimeAgo, formatUserDateTime } from "@/lib/date";
import { ADMIN_PRODUCTION_HOST, publicReaderHref } from "@/lib/admin-routing";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface DomainMailbox {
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

interface MailTemplate {
  id: string;
  slug: string;
  name: string;
  category: string;
  default_mailbox: string | null;
  subject_template: string;
  body_text: string;
}

interface MailSuppression {
  id: string;
  email: string;
  reason: string;
  notes: string | null;
  created_at: string;
}

interface MailOverviewResponse {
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

interface MailThread {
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

interface MailAttachmentMeta {
  filename: string;
  mimeType: string;
  size: number;
  storageKey: string;
}

interface MailMessage {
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

type MailFolder =
  | "inbox"
  | "starred"
  | "sent"
  | "drafts"
  | "archive"
  | "spam"
  | "trash";

/* -------------------------------------------------------------------------- */
/*  Zero-XSS Sandboxed Email HTML Sanitizer                                   */
/* -------------------------------------------------------------------------- */

function buildSandboxedEmailSrcDoc(
  rawHtml: string,
  allowRemoteImages: boolean,
  isDarkTheme: boolean
): { srcDoc: string; blockedRemoteAssets: number } {
  let blockedRemoteAssets = 0;
  let cleaned = (rawHtml || "")
    // Strip executable / active tags completely
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "")
    .replace(/<meta[\s\S]*?>/gi, "")
    .replace(/<base[\s\S]*?>/gi, "")
    // Strip inline JS event handlers & javascript: URIs
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "blocked:");

  if (!allowRemoteImages) {
    cleaned = cleaned.replace(
      /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi,
      (_full, prefix, quote) => {
        blockedRemoteAssets += 1;
        return `${prefix}${quote}data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7${quote} data-blocked-img="1"`;
      }
    );
  }

  // Force links inside sandboxed email preview to open safely in a new tab with noopener
  cleaned = cleaned.replace(/<a\b/gi, '<a target="_blank" rel="noopener noreferrer"');

  const csp = allowRemoteImages
    ? "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; font-src data:;"
    : "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;";

  const bg = isDarkTheme ? "#12151c" : "#ffffff";
  const fg = isDarkTheme ? "#e5e7eb" : "#111827";

  const srcDoc = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<style>
  html, body {
    margin: 0;
    padding: 12px 14px;
    background: ${bg};
    color: ${fg};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.6;
    word-break: break-word;
  }
  a { color: #38bdf8; }
  img { max-width: 100%; height: auto; border-radius: 6px; }
  blockquote {
    margin: 8px 0;
    padding-left: 12px;
    border-left: 3px solid rgba(148,163,184,0.35);
    opacity: 0.85;
  }
  pre, code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12.5px;
  }
</style>
</head>
<body>${cleaned}</body>
</html>`;

  return { srcDoc, blockedRemoteAssets };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* -------------------------------------------------------------------------- */
/*  Main Webmail Studio Component (https://mail.vnrscans.com)                 */
/* -------------------------------------------------------------------------- */

export default function DomainMailWorkspacePage() {
  const { preference, resolvedTheme, setPreference } = useAdminTheme();
  const isDark = resolvedTheme === "dark";

  const [overview, setOverview] = useState<MailOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [activeFolder, setActiveFolder] = useState<MailFolder>("inbox");
  const [activeMailbox, setActiveMailbox] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [unreadFilter, setUnreadFilter] = useState(false);
  const [attachmentFilter, setAttachmentFilter] = useState(false);

  const [threads, setThreads] = useState<MailThread[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadDetail, setThreadDetail] = useState<{
    thread: MailThread;
    messages: MailMessage[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [mailboxModal, setMailboxModal] = useState<{
    open: boolean;
    editing: DomainMailbox | null;
  }>({ open: false, editing: null });

  // Rich Composer State
  const [composerOpen, setComposerOpen] = useState(false);
  const [compFrom, setCompFrom] = useState("creator@vnrscans.com");
  const [compTo, setCompTo] = useState("");
  const [compCc, setCompCc] = useState("");
  const [compBcc, setCompBcc] = useState("");
  const [compReplyTo, setCompReplyTo] = useState("");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [compSubject, setCompSubject] = useState("");
  const [compBody, setCompBody] = useState("");
  const [compAppendSig, setCompAppendSig] = useState(true);
  const [compThreadId, setCompThreadId] = useState<string | null>(null);
  const [compDraftThreadId, setCompDraftThreadId] = useState<string | null>(null);
  const [compAttachments, setCompAttachments] = useState<
    Array<{ filename: string; mimeType: string; base64: string; size: number }>
  >([]);
  const [compSending, setCompSending] = useState(false);

  // Quick Reply inside conversation pane
  const [quickReplyBody, setQuickReplyBody] = useState("");
  const [quickReplySending, setQuickReplySending] = useState(false);

  // Per-message UI toggles
  const [allowedImagesByMsg, setAllowedImagesByMsg] = useState<Record<string, boolean>>({});
  const [rawHeadersByMsg, setRawHeadersByMsg] = useState<Record<string, boolean>>({});
  const [plainModeByMsg, setPlainModeByMsg] = useState<Record<string, boolean>>({});

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await adminApiFetch<MailOverviewResponse>("/api/mail/overview");
      setOverview(data);
      if (data.mailboxes.length > 0) {
        setCompFrom((prev) =>
          data.mailboxes.some((m) => m.address === prev && m.is_active)
            ? prev
            : data.mailboxes.find((m) => m.is_active)?.address || data.mailboxes[0].address
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not load mail server overview");
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadThreads = useCallback(async () => {
    setThreadsLoading(true);
    try {
      const qs = new URLSearchParams({
        folder: activeFolder,
        mailbox: activeMailbox,
      });
      if (appliedSearch) qs.set("q", appliedSearch);
      if (unreadFilter) qs.set("unread", "1");
      if (attachmentFilter) qs.set("attachments", "1");

      const data = await adminApiFetch<{ threads: MailThread[] }>(
        `/api/mail/threads?${qs.toString()}`
      );
      setThreads(data.threads || []);
    } catch (err: any) {
      toast.error(err?.message || "Could not load mail threads");
    } finally {
      setThreadsLoading(false);
    }
  }, [activeFolder, activeMailbox, appliedSearch, unreadFilter, attachmentFilter]);

  const loadThreadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const data = await adminApiFetch<{
          thread: MailThread;
          messages: MailMessage[];
        }>(`/api/mail/threads/${id}`);
        setThreadDetail(data);
        setThreads((prev) =>
          prev.map((t) => (t.id === id ? { ...t, is_unread: false } : t))
        );
        void loadOverview();
      } catch (err: any) {
        toast.error(err?.message || "Could not open conversation");
      } finally {
        setDetailLoading(false);
      }
    },
    [loadOverview]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchInput.trim()), 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Keyboard shortcuts (`c` compose, `/` search)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "c" && !e.ctrlKey && !e.metaKey && !composerOpen) {
        e.preventDefault();
        openFreshComposer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Realtime inbound notification listener
  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null;
    try {
      ch = supabase
        .channel("domain-mail-live")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "mail_messages" },
          (payload: any) => {
            if (payload?.new?.direction === "inbound") {
              toast.info(`New inbound email from ${payload.new.from_address}`);
              void loadOverview();
              void loadThreads();
              if (selectedThreadId && payload.new.thread_id === selectedThreadId) {
                void loadThreadDetail(selectedThreadId);
              }
            }
          }
        )
        .subscribe();
    } catch {}
    return () => {
      try {
        if (ch) supabase.removeChannel(ch);
      } catch {}
    };
  }, [loadOverview, loadThreads, loadThreadDetail, selectedThreadId]);

  const mailboxByAddress = useMemo(() => {
    const m = new Map<string, DomainMailbox>();
    for (const mb of overview?.mailboxes || []) {
      m.set(mb.address, mb);
    }
    return m;
  }, [overview?.mailboxes]);

  const openFreshComposer = (preset?: {
    from?: string;
    to?: string;
    subject?: string;
    body?: string;
    threadId?: string | null;
    draftThreadId?: string | null;
  }) => {
    const defaultFrom =
      preset?.from ||
      (activeMailbox !== "all" ? activeMailbox : null) ||
      overview?.mailboxes.find((m) => m.is_active)?.address ||
      "creator@vnrscans.com";

    setCompFrom(defaultFrom);
    setCompTo(preset?.to || "");
    setCompCc("");
    setCompBcc("");
    setCompReplyTo("");
    setShowCcBcc(false);
    setCompSubject(preset?.subject || "");
    setCompBody(preset?.body || "");
    setCompAppendSig(true);
    setCompThreadId(preset?.threadId || null);
    setCompDraftThreadId(preset?.draftThreadId || null);
    setCompAttachments([]);
    setComposerOpen(true);
  };

  const handleSelectThread = (thread: MailThread) => {
    if (thread.folder === "drafts") {
      // Open draft directly in composer after fetching its draft body
      void (async () => {
        try {
          const data = await adminApiFetch<{
            thread: MailThread;
            messages: MailMessage[];
          }>(`/api/mail/threads/${thread.id}?markRead=0`);
          const draftMsg = data.messages[data.messages.length - 1];
          openFreshComposer({
            from: thread.mailbox_address,
            to: (draftMsg?.to_addresses || []).map((t) => t.email).join(", "),
            subject: thread.subject === "(no subject)" ? "" : thread.subject,
            body: draftMsg?.text_body || "",
            draftThreadId: thread.id,
          });
        } catch {
          toast.error("Could not load draft");
        }
      })();
      return;
    }

    setSelectedThreadId(thread.id);
    setQuickReplyBody("");
    void loadThreadDetail(thread.id);
  };

  const parseCommaEmails = (raw: string): string[] =>
    raw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSendOrDraft = async (saveAsDraft: boolean) => {
    const toArr = parseCommaEmails(compTo);
    const ccArr = parseCommaEmails(compCc);
    const bccArr = parseCommaEmails(compBcc);

    if (!saveAsDraft && toArr.length === 0 && ccArr.length === 0 && bccArr.length === 0) {
      toast.error("Enter at least one recipient email address");
      return;
    }
    if (!saveAsDraft && !compSubject.trim()) {
      toast.error("Enter an email subject");
      return;
    }

    setCompSending(true);
    try {
      const res = await adminApiFetch<{
        ok: boolean;
        threadId?: string;
        providerMessageId?: string | null;
      }>("/api/mail/send", {
        method: "POST",
        body: JSON.stringify({
          fromAddress: compFrom,
          to: toArr,
          cc: ccArr,
          bcc: bccArr,
          replyTo: compReplyTo.trim() || null,
          subject: compSubject.trim() || "(no subject)",
          textBody: compBody,
          appendSignature: compAppendSig,
          threadId: compThreadId,
          draftThreadId: compDraftThreadId,
          saveAsDraft,
          attachments: compAttachments.map((a) => ({
            filename: a.filename,
            mimeType: a.mimeType,
            base64: a.base64,
          })),
        }),
      });

      if (saveAsDraft) {
        toast.success("Draft saved");
      } else {
        toast.success(
          `Sent from ${compFrom}${
            res.providerMessageId ? ` (${res.providerMessageId.slice(0, 12)}…)` : ""
          }`
        );
      }
      setComposerOpen(false);
      await Promise.all([loadOverview(), loadThreads()]);
      if (res.threadId && !saveAsDraft) {
        setSelectedThreadId(res.threadId);
        void loadThreadDetail(res.threadId);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to send email");
    } finally {
      setCompSending(false);
    }
  };

  const handleQuickReply = async () => {
    if (!threadDetail || !quickReplyBody.trim()) return;
    const { thread, messages } = threadDetail;
    const lastMsg = messages[messages.length - 1];
    const replyTarget =
      lastMsg?.direction === "inbound"
        ? lastMsg.reply_to || lastMsg.from_address
        : thread.participant_email;
    const replySubj = /^re:/i.test(thread.subject)
      ? thread.subject
      : `Re: ${thread.subject}`;

    setQuickReplySending(true);
    try {
      await adminApiFetch("/api/mail/send", {
        method: "POST",
        body: JSON.stringify({
          fromAddress: thread.mailbox_address,
          to: [replyTarget],
          subject: replySubj,
          textBody: quickReplyBody,
          appendSignature: true,
          threadId: thread.id,
          inReplyToMessageId: lastMsg?.id || null,
        }),
      });
      toast.success(`Reply sent from ${thread.mailbox_address}`);
      setQuickReplyBody("");
      await Promise.all([loadOverview(), loadThreads(), loadThreadDetail(thread.id)]);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send reply");
    } finally {
      setQuickReplySending(false);
    }
  };

  const handleThreadPatch = async (
    ids: string[],
    patch: {
      isUnread?: boolean;
      isStarred?: boolean;
      folder?: MailThread["folder"];
    },
    toastMsg?: string
  ) => {
    try {
      await adminApiFetch("/api/mail/threads", {
        method: "PATCH",
        body: JSON.stringify({ threadIds: ids, ...patch }),
      });
      if (toastMsg) toast.success(toastMsg);
      await Promise.all([loadOverview(), loadThreads()]);
      if (selectedThreadId && ids.includes(selectedThreadId)) {
        if (patch.folder && patch.folder !== activeFolder && activeFolder !== "starred") {
          setSelectedThreadId(null);
          setThreadDetail(null);
        } else {
          void loadThreadDetail(selectedThreadId);
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const handlePermanentDelete = async (id: string) => {
    if (!window.confirm("Permanently delete this conversation and all its messages?")) {
      return;
    }
    try {
      await adminApiFetch(`/api/mail/threads?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      toast.success("Conversation permanently deleted");
      if (selectedThreadId === id) {
        setSelectedThreadId(null);
        setThreadDetail(null);
      }
      await Promise.all([loadOverview(), loadThreads()]);
    } catch (err: any) {
      toast.error(err?.message || "Could not delete conversation");
    }
  };

  const handleBlockSender = async (email: string) => {
    if (
      !window.confirm(
        `Block ${email} at the Cloudflare SMTP edge? Future emails from this sender will be rejected.`
      )
    ) {
      return;
    }
    try {
      await adminApiFetch("/api/mail/suppressions", {
        method: "POST",
        body: JSON.stringify({
          email,
          reason: "manual_block",
          notes: "Blocked from mail.vnrscans.com conversation inspector",
        }),
      });
      toast.success(`Blocked ${email} at SMTP edge`);
      void loadOverview();
    } catch (err: any) {
      toast.error(err?.message || "Could not block sender");
    }
  };

  const handleDownloadAttachment = async (att: MailAttachmentMeta) => {
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch(
        `/api/mail/attachment?key=${encodeURIComponent(att.storageKey)}`,
        { headers }
      );
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = att.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err?.message || "Could not download attachment");
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    for (const file of files) {
      if (file.size > 12 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 12 MB attachment limit`);
        continue;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          const idx = res.indexOf(",");
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error("Read error"));
        reader.readAsDataURL(file);
      });
      setCompAttachments((prev) => [
        ...prev,
        {
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          base64,
          size: file.size,
        },
      ]);
    }
    e.target.value = "";
  };

  const cycleTheme = () => {
    const next =
      preference === "dark" ? "light" : preference === "light" ? "system" : "dark";
    setPreference(next);
  };

  const folderNav: Array<{
    id: MailFolder;
    label: string;
    count: number;
    unreadBadge?: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "inbox",
      label: "Inbox",
      count: overview?.folderCounts.inboxUnread || 0,
      unreadBadge: true,
      icon: Inbox,
    },
    {
      id: "starred",
      label: "Starred",
      count: overview?.folderCounts.starred || 0,
      icon: Star,
    },
    {
      id: "sent",
      label: "Sent",
      count: overview?.folderCounts.sent || 0,
      icon: Send,
    },
    {
      id: "drafts",
      label: "Drafts",
      count: overview?.folderCounts.drafts || 0,
      icon: FileText,
    },
    {
      id: "archive",
      label: "Archive",
      count: overview?.folderCounts.archive || 0,
      icon: Archive,
    },
    {
      id: "spam",
      label: "Spam",
      count: overview?.folderCounts.spam || 0,
      icon: ShieldAlert,
    },
    {
      id: "trash",
      label: "Trash",
      count: overview?.folderCounts.trash || 0,
      icon: Trash2,
    },
  ];

  const studioUrl =
    typeof window !== "undefined" && window.location.hostname.endsWith("vnrscans.com")
      ? `https://${ADMIN_PRODUCTION_HOST}`
      : "/admin";

  const renderLeftRail = () => (
    <div className="flex h-full flex-col justify-between p-3 select-none overflow-y-auto">
      <div className="space-y-5">
        <button
          type="button"
          data-testid="mail-compose-btn"
          onClick={() => {
            setMobileRailOpen(false);
            openFreshComposer();
          }}
          className="adm-btn adm-btn-primary w-full justify-center h-10 text-[13.5px] font-semibold shadow-sm"
        >
          <MailPlus className="h-4 w-4" />
          <span>Compose Mail</span>
        </button>

        {/* System Folders */}
        <div className="space-y-1">
          <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-text-muted)]">
            Folders
          </div>
          {folderNav.map((f) => {
            const Icon = f.icon;
            const active = activeFolder === f.id;
            return (
              <button
                key={f.id}
                type="button"
                data-testid={`mail-folder-${f.id}`}
                onClick={() => {
                  setActiveFolder(f.id);
                  setSelectedThreadId(null);
                  setThreadDetail(null);
                  setMobileRailOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13.5px] transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--adm-bg-elevated)] font-semibold text-[var(--adm-text-primary)] border border-[var(--adm-border-default)]"
                    : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{f.label}</span>
                </span>
                {f.count > 0 && (
                  <span
                    className={`adm-mono text-[11.5px] px-1.5 py-0.2 rounded-md tabular-nums ${
                      f.unreadBadge
                        ? "bg-[var(--adm-accent)] text-white font-bold"
                        : "bg-[var(--adm-bg-hover)] text-[var(--adm-text-muted)]"
                    }`}
                  >
                    {f.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* @vnrscans.com Mailboxes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-text-muted)]">
              @vnrscans.com Mailboxes
            </span>
            <button
              type="button"
              data-testid="mail-new-mailbox-btn"
              onClick={() => {
                setMobileRailOpen(false);
                setMailboxModal({ open: true, editing: null });
              }}
              title="Create a new @vnrscans.com email address"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--adm-accent)] hover:bg-[var(--adm-bg-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveMailbox("all");
              setMobileRailOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] transition-colors cursor-pointer ${
              activeMailbox === "all"
                ? "bg-[var(--adm-bg-elevated)] font-semibold text-[var(--adm-text-primary)] border border-[var(--adm-border-default)]"
                : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] border border-transparent"
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <AtSign className="h-3.5 w-3.5 text-[var(--adm-accent)] shrink-0" />
              <span className="truncate">All Domain Mailboxes</span>
            </span>
            <span className="adm-mono text-[11px] text-[var(--adm-text-muted)] tabular-nums">
              {overview?.mailboxes.length || 0}
            </span>
          </button>

          {(overview?.mailboxes || []).map((mb) => {
            const active = activeMailbox === mb.address;
            return (
              <div
                key={mb.id}
                className={`group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
                  active
                    ? "bg-[var(--adm-bg-elevated)] font-semibold text-[var(--adm-text-primary)] border border-[var(--adm-border-default)]"
                    : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] border border-transparent"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveMailbox(mb.address);
                    setMobileRailOpen(false);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: mb.is_active ? mb.accent_color : "#6b7280",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="adm-mono truncate text-[12px]">{mb.address}</div>
                    <div className="truncate text-[10.5px] text-[var(--adm-text-muted)]">
                      {mb.role_badge}
                      {!mb.is_active ? " · Disabled" : ""}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0 ml-1">
                  {mb.unreadCount > 0 && (
                    <span className="adm-mono rounded px-1.5 py-0.2 text-[10.5px] font-bold bg-[var(--adm-accent)] text-white tabular-nums">
                      {mb.unreadCount}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setMailboxModal({ open: true, editing: mb })}
                    aria-label={`Settings for ${mb.address}`}
                    title={`Configure ${mb.address} (signature, forwarding, auto-reply)`}
                    className="p-1 rounded text-[var(--adm-text-muted)] hover:text-[var(--adm-text-primary)] hover:bg-[var(--adm-bg-surface)] cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Security Posture Footer Card */}
      <div className="mt-6 space-y-2 border-t border-[var(--adm-border-subtle)] pt-3">
        <button
          type="button"
          onClick={() => setSecurityModalOpen(true)}
          className="flex w-full items-center justify-between rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-2.5 py-2 text-left hover:border-[var(--adm-border-default)] transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--adm-text-primary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">SPF · DKIM · DMARC</span>
            </div>
            <div className="adm-mono text-[10.5px] text-[var(--adm-text-muted)] truncate">
              {overview?.securityHealth.reachable
                ? `Edge Relay OK (${overview.securityHealth.latencyMs}ms)`
                : "Checking Edge Relay…"}
            </div>
          </div>
          <ExternalLink className="h-3.5 w-3.5 text-[var(--adm-text-muted)] shrink-0" />
        </button>

        <button
          type="button"
          onClick={async () => {
            await supabase.auth.signOut();
            window.location.href = "/auth";
          }}
          className="adm-btn adm-btn-ghost adm-btn-sm w-full justify-start text-[var(--adm-text-secondary)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="adm-shell h-screen flex flex-col overflow-hidden bg-[var(--adm-bg-canvas)] text-[var(--adm-text-primary)]">
      {/* ─── Top Domain Mail Operational Header ─── */}
      <header className="h-[56px] shrink-0 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            aria-label="Open mailboxes drawer"
            onClick={() => setMobileRailOpen(true)}
            className="lg:hidden adm-btn adm-btn-secondary adm-btn-sm px-2"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[14.5px] font-semibold tracking-tight truncate">
                  MommyScans Mail
                </span>
                <span className="hidden sm:inline-flex adm-badge adm-badge-success adm-mono text-[11px]">
                  mail.vnrscans.com
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Global Search (Desktop & Tablet) */}
        <div className="hidden sm:block flex-1 max-w-md mx-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search subject, sender, or @vnrscans.com thread… (/)"
              aria-label="Search mail threads"
              className="adm-input h-9 w-full pl-9 pr-7 text-[13px]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--adm-text-muted)] hover:text-[var(--adm-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSecurityModalOpen(true)}
            title="Inspect SPF, DKIM, DMARC, Edge Relay & Blocklist"
            className="hidden md:inline-flex adm-btn adm-btn-secondary adm-btn-sm"
          >
            <Shield className="h-3.5 w-3.5 text-emerald-400" />
            <span>Security</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`Theme: ${preference}`}
            title={`Color mode: ${preference.toUpperCase()}`}
            className="adm-btn adm-btn-secondary adm-btn-sm px-2.5"
          >
            {preference === "light" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : preference === "dark" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Monitor className="h-3.5 w-3.5" />
            )}
          </button>

          <a
            href={studioUrl}
            className="hidden sm:inline-flex adm-btn adm-btn-secondary adm-btn-sm"
            title="Open Admin Studio"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Studio</span>
          </a>

          <a
            href={publicReaderHref("/home")}
            className="hidden sm:inline-flex adm-btn adm-btn-secondary adm-btn-sm"
            title="Open Public Reader (vnrscans.com)"
          >
            <span>Reader</span>
            <ExternalLink className="h-3 w-3" />
          </a>

          <button
            type="button"
            onClick={() => openFreshComposer()}
            className="sm:hidden adm-btn adm-btn-primary adm-btn-sm px-2.5"
            aria-label="Compose email"
          >
            <MailPlus className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ─── 3-Pane Responsive Body ─── */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Left Rail */}
        <aside className="hidden lg:block w-[264px] shrink-0 border-r border-[var(--adm-border-subtle)] bg-[var(--adm-bg-sidebar)]">
          {renderLeftRail()}
        </aside>

        {/* Mobile Drawer */}
        {mobileRailOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 lg:hidden flex bg-black/60"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileRailOpen(false);
            }}
          >
            <div className="w-[276px] max-w-[86vw] h-full bg-[var(--adm-bg-sidebar)] border-r border-[var(--adm-border-default)]">
              {renderLeftRail()}
            </div>
          </div>
        )}

        {/* Middle Thread List Pane */}
        <section
          aria-label="Mail threads"
          className={`${
            selectedThreadId ? "hidden md:flex" : "flex"
          } w-full md:w-[360px] xl:w-[400px] shrink-0 flex-col border-r border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)]`}
        >
          {/* Mobile Search Bar */}
          <div className="sm:hidden border-b border-[var(--adm-border-subtle)] px-3.5 py-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search @vnrscans.com mail…"
                aria-label="Search mail threads"
                className="adm-input h-9 w-full pl-9 pr-7 text-[13.5px]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--adm-text-muted)] hover:text-[var(--adm-text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Thread List Toolbar */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--adm-border-subtle)] px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-[14px] font-semibold capitalize truncate">
                {activeFolder}
              </h2>
              {activeMailbox !== "all" && (
                <span className="adm-badge adm-mono text-[11px] truncate max-w-[175px]">
                  {activeMailbox}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setUnreadFilter((v) => !v)}
                aria-pressed={unreadFilter}
                className={`rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
                  unreadFilter
                    ? "bg-[var(--adm-accent)] text-white"
                    : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)]"
                }`}
              >
                Unread
              </button>
              <button
                type="button"
                onClick={() => setAttachmentFilter((v) => !v)}
                aria-pressed={attachmentFilter}
                title="Only threads with attachments"
                className={`rounded-md p-1.5 transition-colors cursor-pointer ${
                  attachmentFilter
                    ? "bg-[var(--adm-accent)] text-white"
                    : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)]"
                }`}
              >
                <Paperclip className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void loadOverview();
                  void loadThreads();
                }}
                title="Refresh mailbox"
                aria-label="Refresh mailbox"
                className="rounded-md p-1.5 text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${threadsLoading ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          {/* Thread Items */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--adm-border-subtle)]">
            {threadsLoading || overviewLoading ? (
              <div className="p-4 space-y-3">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="space-y-2 py-2">
                    <div className="h-3.5 w-2/3 rounded bg-[var(--adm-bg-hover)] animate-pulse" />
                    <div className="h-3 w-full rounded bg-[var(--adm-bg-hover)] animate-pulse" />
                  </div>
                ))}
              </div>
            ) : threads.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <Mail className="h-8 w-8 text-[var(--adm-text-muted)] mb-2.5 opacity-60" />
                <p className="text-[13.5px] font-semibold text-[var(--adm-text-primary)]">
                  No conversations in {activeFolder}
                </p>
                <p className="mt-1 text-[12px] text-[var(--adm-text-muted)] max-w-xs leading-relaxed">
                  {activeMailbox === "all"
                    ? "Inbound emails to creator@, support@, dmca@, and custom @vnrscans.com addresses appear here in real time."
                    : `No threads matching ${activeMailbox} in ${activeFolder}.`}
                </p>
                <button
                  type="button"
                  onClick={() => openFreshComposer()}
                  className="mt-4 adm-btn adm-btn-secondary adm-btn-sm"
                >
                  <MailPlus className="h-3.5 w-3.5" />
                  <span>Send an Email</span>
                </button>
              </div>
            ) : (
              threads.map((thread) => {
                const isSelected = selectedThreadId === thread.id;
                const mbInfo = mailboxByAddress.get(thread.mailbox_address);
                return (
                  <div
                    key={thread.id}
                    onClick={() => handleSelectThread(thread)}
                    className={`group relative flex flex-col gap-1 px-3.5 py-3 cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[var(--adm-bg-elevated)]"
                        : thread.is_unread
                          ? "bg-[var(--adm-bg-surface)] hover:bg-[var(--adm-bg-hover)]"
                          : "bg-[var(--adm-bg-canvas)]/40 hover:bg-[var(--adm-bg-hover)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {thread.is_unread && (
                          <span className="h-2 w-2 rounded-full bg-[var(--adm-accent)] shrink-0" />
                        )}
                        <span
                          className={`text-[13px] truncate ${
                            thread.is_unread
                              ? "font-bold text-[var(--adm-text-primary)]"
                              : "font-medium text-[var(--adm-text-secondary)]"
                          }`}
                        >
                          {thread.participant_name || thread.participant_email}
                        </span>
                        {thread.message_count > 1 && (
                          <span className="adm-mono text-[11px] text-[var(--adm-text-muted)] tabular-nums shrink-0">
                            ({thread.message_count})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {thread.security_verdict === "spoof_risk" && (
                          <span title="SPF/DMARC failure — potential spoof">
                            <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                          </span>
                        )}
                        {thread.has_attachments && (
                          <Paperclip className="h-3 w-3 text-[var(--adm-text-muted)]" />
                        )}
                        <span className="adm-mono text-[11px] text-[var(--adm-text-muted)] tabular-nums">
                          {formatTimeAgo(thread.last_message_at)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`text-[13px] truncate ${
                          thread.is_unread
                            ? "font-semibold text-[var(--adm-text-primary)]"
                            : "text-[var(--adm-text-primary)]/90"
                        }`}
                      >
                        {thread.subject}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleThreadPatch([thread.id], {
                            isStarred: !thread.is_starred,
                          });
                        }}
                        aria-label="Toggle star"
                        className="p-0.5 text-[var(--adm-text-muted)] hover:text-amber-400 cursor-pointer shrink-0"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            thread.is_starred ? "fill-amber-400 text-amber-400" : ""
                          }`}
                        />
                      </button>
                    </div>

                    <p className="text-[12px] text-[var(--adm-text-muted)] line-clamp-1">
                      {thread.snippet || "No preview text"}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.2 adm-mono text-[10.5px]"
                        style={{
                          backgroundColor: `${mbInfo?.accent_color || "#38bdf8"}1f`,
                          color: mbInfo?.accent_color || "#38bdf8",
                        }}
                      >
                        {thread.mailbox_address}
                      </span>
                      {(thread.labels || []).slice(0, 2).map((lbl) => (
                        <span
                          key={lbl}
                          className="rounded bg-[var(--adm-bg-hover)] px-1.5 py-0.2 text-[10.5px] text-[var(--adm-text-secondary)]"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Conversation & Security Sandbox Pane */}
        <section
          aria-label="Conversation reader"
          className={`${
            selectedThreadId ? "flex" : "hidden md:flex"
          } flex-1 min-w-0 flex-col bg-[var(--adm-bg-canvas)]`}
        >
          {!selectedThreadId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] text-[var(--adm-accent)] mb-3">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="text-[16px] font-semibold">
                MommyScans Domain Mail Server
              </h2>
              <p className="mt-1 max-w-md text-[13px] text-[var(--adm-text-secondary)] leading-relaxed">
                Select a conversation on the left or compose a new email from{" "}
                <span className="adm-mono">creator@vnrscans.com</span>,{" "}
                <span className="adm-mono">support@vnrscans.com</span>,{" "}
                <span className="adm-mono">dmca@vnrscans.com</span>, or any custom{" "}
                <span className="adm-mono">@vnrscans.com</span> identity.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openFreshComposer()}
                  className="adm-btn adm-btn-primary adm-btn-sm"
                >
                  <MailPlus className="h-3.5 w-3.5" />
                  <span>Compose Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMailboxModal({ open: true, editing: null })}
                  className="adm-btn adm-btn-secondary adm-btn-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create @vnrscans.com Mailbox</span>
                </button>
              </div>
            </div>
          ) : detailLoading || !threadDetail ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--adm-accent)]" />
            </div>
          ) : (
            <>
              {/* Conversation Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] px-4 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedThreadId(null);
                      setThreadDetail(null);
                    }}
                    className="md:hidden adm-btn adm-btn-secondary adm-btn-sm px-2"
                    aria-label="Back to thread list"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <h2 className="text-[15px] font-semibold truncate">
                    {threadDetail.thread.subject}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleThreadPatch(
                        [threadDetail.thread.id],
                        { isUnread: true },
                        "Marked as unread"
                      )
                    }
                    title="Mark unread"
                    className="adm-btn adm-btn-secondary adm-btn-sm px-2.5"
                  >
                    <MailOpen className="h-3.5 w-3.5" />
                  </button>

                  {threadDetail.thread.folder !== "archive" && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleThreadPatch(
                          [threadDetail.thread.id],
                          { folder: "archive" },
                          "Archived conversation"
                        )
                      }
                      title="Archive"
                      className="adm-btn adm-btn-secondary adm-btn-sm px-2.5"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {threadDetail.thread.folder !== "spam" && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleThreadPatch(
                          [threadDetail.thread.id],
                          { folder: "spam" },
                          "Moved to Spam"
                        )
                      }
                      title="Report Spam"
                      className="adm-btn adm-btn-secondary adm-btn-sm px-2.5"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {threadDetail.thread.folder === "trash" ? (
                    <button
                      type="button"
                      onClick={() => void handlePermanentDelete(threadDetail.thread.id)}
                      className="adm-btn adm-btn-secondary adm-btn-sm text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Forever</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void handleThreadPatch(
                          [threadDetail.thread.id],
                          { folder: "trash" },
                          "Moved to Trash"
                        )
                      }
                      title="Move to Trash"
                      className="adm-btn adm-btn-secondary adm-btn-sm px-2.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      void handleBlockSender(threadDetail.thread.participant_email)
                    }
                    title={`Block ${threadDetail.thread.participant_email} at SMTP edge`}
                    className="adm-btn adm-btn-secondary adm-btn-sm px-2.5 text-amber-400"
                  >
                    <Ban className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Messages Stack */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {threadDetail.messages.map((msg) => {
                  const allowImages = Boolean(allowedImagesByMsg[msg.id]);
                  const showRaw = Boolean(rawHeadersByMsg[msg.id]);
                  const forcePlain = Boolean(plainModeByMsg[msg.id]);
                  const hasHtml = Boolean(msg.html_body && msg.html_body.trim().length > 0);
                  const sandbox = hasHtml
                    ? buildSandboxedEmailSrcDoc(msg.html_body, allowImages, isDark)
                    : { srcDoc: "", blockedRemoteAssets: 0 };

                  return (
                    <article
                      key={msg.id}
                      className="adm-card overflow-hidden border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)]"
                    >
                      {/* Message Metadata & Cryptographic Verification Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]/50 px-4 py-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13.5px] font-semibold text-[var(--adm-text-primary)]">
                              {msg.from_name || msg.from_address}
                            </span>
                            <span className="adm-mono text-[12px] text-[var(--adm-text-muted)]">
                              &lt;{msg.from_address}&gt;
                            </span>
                            <span
                              className={`adm-badge adm-mono text-[10.5px] ${
                                msg.direction === "outbound"
                                  ? "adm-badge-info"
                                  : "adm-badge-neutral"
                              }`}
                            >
                              {msg.direction === "outbound" ? "SENT" : "INBOUND"}
                            </span>
                          </div>

                          <div className="text-[12px] text-[var(--adm-text-secondary)] adm-mono">
                            To:{" "}
                            {(msg.to_addresses || [])
                              .map((t) => t.email)
                              .join(", ") || threadDetail.thread.mailbox_address}
                            {msg.cc_addresses?.length > 0 &&
                              ` · CC: ${msg.cc_addresses.map((c) => c.email).join(", ")}`}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          {msg.spf_result && (
                            <span
                              className={`adm-badge adm-mono text-[10.5px] ${
                                msg.spf_result === "pass" || msg.spf_result === "web_form"
                                  ? "adm-badge-success"
                                  : msg.spf_result === "fail"
                                    ? "adm-badge-danger"
                                    : ""
                              }`}
                            >
                              SPF:{msg.spf_result.toUpperCase()}
                            </span>
                          )}
                          {msg.dkim_result && (
                            <span
                              className={`adm-badge adm-mono text-[10.5px] ${
                                msg.dkim_result === "pass" || msg.dkim_result === "web_form"
                                  ? "adm-badge-success"
                                  : msg.dkim_result === "fail"
                                    ? "adm-badge-danger"
                                    : ""
                              }`}
                            >
                              DKIM:{msg.dkim_result.toUpperCase()}
                            </span>
                          )}
                          {msg.dmarc_result && (
                            <span
                              className={`adm-badge adm-mono text-[10.5px] ${
                                msg.dmarc_result === "pass" || msg.dmarc_result === "web_form"
                                  ? "adm-badge-success"
                                  : msg.dmarc_result === "fail"
                                    ? "adm-badge-danger"
                                    : ""
                              }`}
                            >
                              DMARC:{msg.dmarc_result.toUpperCase()}
                            </span>
                          )}
                          <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums ml-1">
                            {formatUserDateTime(msg.created_at)}
                          </span>

                          {hasHtml && (
                            <button
                              type="button"
                              onClick={() =>
                                setPlainModeByMsg((p) => ({ ...p, [msg.id]: !forcePlain }))
                              }
                              title="Toggle Plain Text / Sandboxed HTML"
                              className="adm-btn adm-btn-ghost adm-btn-sm px-2 text-[11px]"
                            >
                              {forcePlain ? "HTML" : "Plain"}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setRawHeadersByMsg((p) => ({ ...p, [msg.id]: !showRaw }))
                            }
                            title="Inspect RFC 5322 Headers & Delivery ID"
                            className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Remote Tracking-Pixel Privacy Banner */}
                      {hasHtml && !forcePlain && sandbox.blockedRemoteAssets > 0 && !allowImages && (
                        <div className="flex items-center justify-between gap-2 bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 text-[12px]">
                          <span className="text-amber-300 flex items-center gap-1.5">
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Privacy Shield blocked {sandbox.blockedRemoteAssets} external{" "}
                              {sandbox.blockedRemoteAssets === 1 ? "image" : "images"} / tracking pixels.
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAllowedImagesByMsg((p) => ({ ...p, [msg.id]: true }))
                            }
                            className="font-semibold text-amber-200 underline cursor-pointer shrink-0"
                          >
                            Load external images
                          </button>
                        </div>
                      )}

                      {/* Raw Headers Inspector */}
                      {showRaw && (
                        <div className="border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-canvas)] p-3 adm-mono text-[11.5px] text-[var(--adm-text-secondary)] space-y-1 overflow-x-auto">
                          {msg.rfc_message_id && (
                            <div>Message-ID: {msg.rfc_message_id}</div>
                          )}
                          {msg.provider_message_id && (
                            <div>Cloudflare-Delivery-ID: {msg.provider_message_id}</div>
                          )}
                          <div>Size: {formatBytes(msg.size_bytes)}</div>
                          {Object.entries(msg.raw_headers || {}).map(([k, v]) => (
                            <div key={k}>
                              <span className="text-[var(--adm-text-muted)]">{k}:</span> {v}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Message Body (Zero-XSS Sandboxed Iframe or Clean Pre-Wrap Text) */}
                      {hasHtml && !forcePlain ? (
                        <iframe
                          title={`Email message ${msg.id}`}
                          sandbox=""
                          referrerPolicy="no-referrer"
                          srcDoc={sandbox.srcDoc}
                          className="w-full min-h-[210px] border-0 bg-transparent"
                        />
                      ) : (
                        <div className="p-4 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--adm-text-primary)]">
                          {msg.text_body || "(empty body)"}
                        </div>
                      )}

                      {/* Attachments */}
                      {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                        <div className="border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]/40 px-4 py-2.5 flex flex-wrap items-center gap-2">
                          {msg.attachments.map((att, idx) => (
                            <button
                              key={`${att.storageKey}-${idx}`}
                              type="button"
                              onClick={() => void handleDownloadAttachment(att)}
                              className="inline-flex items-center gap-2 rounded-lg border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] px-2.5 py-1.5 text-[12px] hover:border-[var(--adm-accent)] transition-colors cursor-pointer"
                            >
                              <Paperclip className="h-3.5 w-3.5 text-[var(--adm-accent)]" />
                              <span className="font-medium truncate max-w-[180px]">
                                {att.filename}
                              </span>
                              <span className="adm-mono text-[11px] text-[var(--adm-text-muted)]">
                                {formatBytes(att.size)}
                              </span>
                              <Download className="h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}

                {/* Inline Quick Reply Box */}
                <div className="adm-card p-4 border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--adm-text-secondary)]">
                    <span className="flex items-center gap-1.5">
                      <Reply className="h-3.5 w-3.5 text-[var(--adm-accent)]" />
                      <span>
                        Reply as{" "}
                        <strong className="adm-mono text-[var(--adm-text-primary)]">
                          {threadDetail.thread.mailbox_address}
                        </strong>{" "}
                        to{" "}
                        <span className="adm-mono">
                          {threadDetail.thread.participant_email}
                        </span>
                      </span>
                    </span>

                    <div className="flex items-center gap-2">
                      {(overview?.templates || []).length > 0 && (
                        <select
                          aria-label="Insert quick template"
                          defaultValue=""
                          onChange={(e) => {
                            const tpl = overview?.templates.find(
                              (t) => t.id === e.target.value
                            );
                            if (tpl) setQuickReplyBody(tpl.body_text);
                            e.target.value = "";
                          }}
                          className="adm-input h-8 w-auto py-1 px-2.5 text-[12px] leading-tight"
                        >
                          <option value="">Insert template…</option>
                          {(overview?.templates || []).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          openFreshComposer({
                            from: threadDetail.thread.mailbox_address,
                            to: threadDetail.thread.participant_email,
                            subject: /^re:/i.test(threadDetail.thread.subject)
                              ? threadDetail.thread.subject
                              : `Re: ${threadDetail.thread.subject}`,
                            body: quickReplyBody,
                            threadId: threadDetail.thread.id,
                          })
                        }
                        className="text-[11.5px] font-medium text-[var(--adm-accent)] hover:underline cursor-pointer"
                      >
                        Pop out full composer
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    value={quickReplyBody}
                    onChange={(e) => setQuickReplyBody(e.target.value)}
                    placeholder="Write your reply… (SPF & RSA-2048 DKIM signed automatically)"
                    className="adm-input w-full p-2.5 text-[13.5px] leading-relaxed"
                  />

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={quickReplySending || !quickReplyBody.trim()}
                      onClick={() => void handleQuickReply()}
                      className="adm-btn adm-btn-primary adm-btn-sm"
                    >
                      {quickReplySending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>Send Reply</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* ─── Rich Composer Modal ─── */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compose domain email"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
        >
          <div className="adm-card w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
              <div className="flex items-center gap-2">
                <MailPlus className="h-4 w-4 text-[var(--adm-accent)]" />
                <h2 className="text-[14.5px] font-semibold">
                  Compose @vnrscans.com Email
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Close composer"
                className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* From @vnrscans.com Identity + Quick Template */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5">
                <div>
                  <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                    From (@vnrscans.com Identity)
                  </label>
                  <select
                    data-testid="composer-from-select"
                    value={compFrom}
                    onChange={(e) => setCompFrom(e.target.value)}
                    className="adm-input h-9 w-full px-2.5 text-[13px] adm-mono"
                  >
                    {(overview?.mailboxes || [])
                      .filter((m) => m.is_active)
                      .map((mb) => (
                        <option key={mb.id} value={mb.address}>
                          {mb.display_name} &lt;{mb.address}&gt;
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                    Template
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const tpl = overview?.templates.find(
                        (t) => t.id === e.target.value
                      );
                      if (tpl) {
                        if (tpl.default_mailbox) setCompFrom(tpl.default_mailbox);
                        if (!compSubject) setCompSubject(tpl.subject_template);
                        setCompBody(tpl.body_text);
                      }
                      e.target.value = "";
                    }}
                    className="adm-input h-9 w-full sm:w-[190px] px-2.5 text-[12.5px]"
                  >
                    <option value="">Insert template…</option>
                    {(overview?.templates || []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* To + CC/BCC Toggle */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11.5px] font-medium text-[var(--adm-text-secondary)]">
                    To (comma-separated)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCcBcc((v) => !v)}
                    className="text-[11.5px] text-[var(--adm-accent)] hover:underline cursor-pointer"
                  >
                    {showCcBcc ? "Hide CC / BCC / Reply-To" : "Add CC / BCC / Reply-To"}
                  </button>
                </div>
                <input
                  type="text"
                  data-testid="composer-to-input"
                  value={compTo}
                  onChange={(e) => setCompTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="adm-input h-9 w-full px-3 text-[13px] adm-mono"
                />
              </div>

              {showCcBcc && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={compCc}
                    onChange={(e) => setCompCc(e.target.value)}
                    placeholder="CC addresses…"
                    className="adm-input h-8 px-2.5 text-[12px] adm-mono"
                  />
                  <input
                    type="text"
                    value={compBcc}
                    onChange={(e) => setCompBcc(e.target.value)}
                    placeholder="BCC addresses…"
                    className="adm-input h-8 px-2.5 text-[12px] adm-mono"
                  />
                  <input
                    type="email"
                    value={compReplyTo}
                    onChange={(e) => setCompReplyTo(e.target.value)}
                    placeholder="Custom Reply-To…"
                    className="adm-input h-8 px-2.5 text-[12px] adm-mono"
                  />
                </div>
              )}

              {/* Subject */}
              <div>
                <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  data-testid="composer-subject-input"
                  value={compSubject}
                  onChange={(e) => setCompSubject(e.target.value)}
                  placeholder="Subject line"
                  className="adm-input h-9 w-full px-3 text-[13.5px]"
                />
              </div>

              {/* Message Body */}
              <div>
                <textarea
                  rows={9}
                  data-testid="composer-body-input"
                  value={compBody}
                  onChange={(e) => setCompBody(e.target.value)}
                  placeholder="Write your message…"
                  className="adm-input w-full p-3 text-[13.5px] leading-relaxed"
                />
              </div>

              {/* Attachments Preview */}
              {compAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {compAttachments.map((att, idx) => (
                    <span
                      key={`${att.filename}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-2.5 py-1 text-[12px]"
                    >
                      <Paperclip className="h-3 w-3 text-[var(--adm-accent)]" />
                      <span className="truncate max-w-[160px]">{att.filename}</span>
                      <span className="adm-mono text-[10.5px] text-[var(--adm-text-muted)]">
                        ({formatBytes(att.size)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCompAttachments((p) => p.filter((_, i) => i !== idx))
                        }
                        className="text-[var(--adm-text-muted)] hover:text-red-400 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--adm-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={compAppendSig}
                      onChange={(e) => setCompAppendSig(e.target.checked)}
                      className="rounded"
                    />
                    <span>Append mailbox signature</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--adm-accent)] hover:underline cursor-pointer">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attach file</span>
                    <input
                      type="file"
                      multiple
                      onChange={handleFileAttach}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
              <button
                type="button"
                disabled={compSending}
                onClick={() => void handleSendOrDraft(true)}
                className="adm-btn adm-btn-secondary adm-btn-sm"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Save Draft</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="adm-btn adm-btn-ghost adm-btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="composer-send-btn"
                  disabled={compSending}
                  onClick={() => void handleSendOrDraft(false)}
                  className="adm-btn adm-btn-primary adm-btn-sm px-4"
                >
                  {compSending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>Send via vnrscans.com</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Create / Configure @vnrscans.com Mailbox Modal ─── */}
      {mailboxModal.open && (
        <MailboxConfigModal
          editing={mailboxModal.editing}
          onClose={() => setMailboxModal({ open: false, editing: null })}
          onSaved={async () => {
            setMailboxModal({ open: false, editing: null });
            await loadOverview();
          }}
        />
      )}

      {/* ─── Security, DNS Deliverability & Blocklist Modal ─── */}
      {securityModalOpen && overview && (
        <SecurityAndDeliverabilityModal
          overview={overview}
          onClose={() => setSecurityModalOpen(false)}
          onRefresh={() => void loadOverview()}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Create / Edit @vnrscans.com Mailbox Modal                                 */
/* -------------------------------------------------------------------------- */

function MailboxConfigModal({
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
  const [accentColor, setAccentColor] = useState(editing?.accent_color || "#38BDF8");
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
    >
      <form
        onSubmit={handleSave}
        className="adm-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
          <h2 className="text-[14.5px] font-semibold">
            {editing
              ? `Configure ${editing.address}`
              : "Create New @vnrscans.com Mailbox"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-[13px]">
          {!editing && (
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                Email Address Handle
              </label>
              <div className="flex items-center">
                <input
                  type="text"
                  required
                  value={localPart}
                  onChange={(e) => setLocalPart(e.target.value)}
                  placeholder="press, billing, editor, security…"
                  className="adm-input h-9 flex-1 rounded-r-none px-3 adm-mono"
                />
                <span className="inline-flex h-9 items-center rounded-r-lg border border-l-0 border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-3 adm-mono text-[12.5px] text-[var(--adm-text-secondary)]">
                  @vnrscans.com
                </span>
              </div>
              <p className="mt-1 text-[11.5px] text-[var(--adm-text-muted)]">
                Activates immediately for both inbound SMTP routing and DKIM-signed outbound sending.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                Sender Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="adm-input h-9 w-full px-3"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                Department / Role Badge
              </label>
              <input
                type="text"
                required
                value={roleBadge}
                onChange={(e) => setRoleBadge(e.target.value)}
                className="adm-input h-9 w-full px-3"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                Optional Backup Forward Copy
              </label>
              <input
                type="email"
                value={forwardTo}
                onChange={(e) => setForwardTo(e.target.value)}
                placeholder="manojthapapubg@gmail.com"
                className="adm-input h-9 w-full px-3 adm-mono text-[12px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                  Color
                </label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--adm-border-default)] bg-transparent cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
                  Daily Quota
                </label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={dailyQuota}
                  onChange={(e) => setDailyQuota(Number(e.target.value))}
                  className="adm-input h-9 w-full px-2.5 adm-mono"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[var(--adm-text-secondary)] mb-1">
              Signature
            </label>
            <textarea
              rows={3}
              value={signatureText}
              onChange={(e) => setSignatureText(e.target.value)}
              placeholder="— MommyScans Support · https://vnrscans.com"
              className="adm-input w-full p-2.5 text-[12.5px]"
            />
          </div>

          <div className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]/50 p-3 space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[12.5px] font-medium">
                RFC 3834 Loop-Safe Auto-Responder
              </span>
              <input
                type="checkbox"
                checked={autoReplyEnabled}
                onChange={(e) => setAutoReplyEnabled(e.target.checked)}
              />
            </label>
            {autoReplyEnabled && (
              <>
                <input
                  type="text"
                  value={autoReplySubject}
                  onChange={(e) => setAutoReplySubject(e.target.value)}
                  placeholder="Auto-reply subject (optional)"
                  className="adm-input h-8 w-full px-2.5 text-[12px]"
                />
                <textarea
                  rows={3}
                  value={autoReplyBody}
                  onChange={(e) => setAutoReplyBody(e.target.value)}
                  placeholder="Thank you for contacting MommyScans. Our team has received your message…"
                  className="adm-input w-full p-2.5 text-[12px]"
                />
              </>
            )}
          </div>

          {editing && (
            <label className="flex items-center justify-between rounded-lg border border-[var(--adm-border-subtle)] px-3 py-2 cursor-pointer">
              <span className="text-[12.5px]">
                Mailbox active (accept inbound &amp; allow outbound)
              </span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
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
              className="adm-btn adm-btn-ghost adm-btn-sm text-red-400"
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

function SecurityAndDeliverabilityModal({
  overview,
  onClose,
  onRefresh,
}: {
  overview: MailOverviewResponse;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [blockEmail, setBlockEmail] = useState("");
  const [addingBlock, setAddingBlock] = useState(false);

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
      onRefresh();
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
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Could not remove");
    }
  };

  const h = overview.securityHealth;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
    >
      <div className="adm-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-[14.5px] font-semibold">
              Domain Mail Security &amp; DNS Authentication ({overview.domain})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">SPF Authentication</span>
                <span className="adm-badge adm-badge-success adm-mono">PASS</span>
              </div>
              <p className="mt-1 adm-mono text-[11px] text-[var(--adm-text-muted)] break-all">
                {h.spf.record}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">DKIM Cryptographic Signing</span>
                <span className="adm-badge adm-badge-success adm-mono">ACTIVE</span>
              </div>
              <p className="mt-1 adm-mono text-[11px] text-[var(--adm-text-muted)]">
                {h.dkim.selector}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">DMARC Anti-Spoofing</span>
                <span className="adm-badge adm-badge-success adm-mono">REJECT</span>
              </div>
              <p className="mt-1 adm-mono text-[11px] text-[var(--adm-text-muted)]">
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
                  {h.reachable ? `ONLINE · ${h.latencyMs}ms` : "OFFLINE"}
                </span>
              </div>
              <p className="mt-1 adm-mono text-[11px] text-[var(--adm-text-muted)] truncate">
                {h.mx.routing}
              </p>
            </div>
          </div>

          {/* Sender Suppression / Blocklist */}
          <div className="space-y-2.5 pt-2">
            <h3 className="text-[13px] font-semibold">
              SMTP Blocklist &amp; Hard-Bounce Suppressions ({overview.suppressions.length})
            </h3>
            <form onSubmit={handleAddBlock} className="flex gap-2">
              <input
                type="email"
                value={blockEmail}
                onChange={(e) => setBlockEmail(e.target.value)}
                placeholder="spammer@domain.com"
                className="adm-input h-9 flex-1 px-3 adm-mono text-[12.5px]"
              />
              <button
                type="submit"
                disabled={addingBlock || !blockEmail.trim()}
                className="adm-btn adm-btn-secondary adm-btn-sm"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Block Sender</span>
              </button>
            </form>

            {overview.suppressions.length > 0 && (
              <div className="max-h-44 overflow-y-auto divide-y divide-[var(--adm-border-subtle)] rounded-xl border border-[var(--adm-border-subtle)]">
                {overview.suppressions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between px-3 py-2 text-[12px]"
                  >
                    <div className="min-w-0">
                      <span className="adm-mono font-medium">{s.email}</span>
                      <span className="ml-2 text-[11px] text-[var(--adm-text-muted)]">
                        ({s.reason})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveBlock(s.id)}
                      className="text-red-400 hover:underline text-[11.5px] cursor-pointer"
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
