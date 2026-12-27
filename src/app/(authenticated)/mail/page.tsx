"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  AtSign,
  Ban,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Columns2,
  Download,
  ExternalLink,
  FileText,
  Forward,
  Inbox,
  Keyboard,
  LayoutDashboard,
  List,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  MailOpen,
  MailPlus,
  Maximize2,
  Menu,
  Minimize2,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Plus,
  RefreshCw,
  Reply,
  ReplyAll,
  Rows3,
  Rows4,
  Search,
  Send,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Square,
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
import { formatUserDateTime } from "@/lib/date";
import { ADMIN_PRODUCTION_HOST, publicReaderHref } from "@/lib/admin-routing";
import {
  buildSandboxedEmailDocument,
  SandboxedEmailFrame,
} from "@/components/mail/SandboxedEmailFrame";
import { MailComposer } from "@/components/mail/MailComposer";
import {
  KeyboardShortcutsModal,
  MailboxConfigModal,
  SecurityAndDeliverabilityModal,
} from "@/components/mail/MailModals";
import {
  formatBytes,
  formatCompactMailDate,
  formatMessageHeaderDate,
  getAvatarPalette,
  getSenderInitials,
  type ComposerDockMode,
  type ComposerDraftAttachment,
  type ComposerPreset,
  type DomainMailbox,
  type MailAttachmentMeta,
  type MailDensityMode,
  type MailFolder,
  type MailLayoutMode,
  type MailMessage,
  type MailOverviewResponse,
  type MailThread,
} from "@/components/mail/types";

const STORAGE_LAYOUT_KEY = "vnr_mail_layout_mode_v1";
const STORAGE_DENSITY_KEY = "vnr_mail_density_mode_v1";
const STORAGE_RAIL_KEY = "vnr_mail_rail_collapsed_v1";
const STORAGE_SPLIT_WIDTH_KEY = "vnr_mail_split_width_v1";
const STORAGE_READER_WIDE_KEY = "vnr_mail_reader_wide_v1";

export default function DomainMailWorkspacePage() {
  const { preference, resolvedTheme, setPreference } = useAdminTheme();
  const isDark = resolvedTheme === "dark";

  // Workspace View Preferences (Proton Mail / Fastmail / Gmail inspired)
  const [layoutMode, setLayoutMode] = useState<MailLayoutMode>("split");
  const [densityMode, setDensityMode] = useState<MailDensityMode>("comfortable");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [splitPaneWidth, setSplitPaneWidth] = useState(376);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [readerFullWidth, setReaderFullWidth] = useState(false);

  // Server Data State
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
  const [selectedThreadIds, setSelectedThreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadDetail, setThreadDetail] = useState<{
    thread: MailThread;
    messages: MailMessage[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Drawers & Modals
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [mobileOverflowOpen, setMobileOverflowOpen] = useState(false);
  const [mobileReaderActionsOpen, setMobileReaderActionsOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [mailboxModal, setMailboxModal] = useState<{
    open: boolean;
    editing: DomainMailbox | null;
  }>({ open: false, editing: null });

  // Floating / Docked Composer State
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerDockMode, setComposerDockMode] =
    useState<ComposerDockMode>("docked");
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
  const [compInReplyToId, setCompInReplyToId] = useState<string | null>(null);
  const [compAttachments, setCompAttachments] = useState<
    ComposerDraftAttachment[]
  >([]);
  const [compSending, setCompSending] = useState(false);

  // Inline Thread Reply State (collapsed by default like Gmail / Superhuman until user clicks Reply or presses `r`)
  const [inlineReplyOpen, setInlineReplyOpen] = useState(false);
  const [inlineReplyTo, setInlineReplyTo] = useState("");
  const [inlineReplyCc, setInlineReplyCc] = useState("");
  const [quickReplyBody, setQuickReplyBody] = useState("");
  const [quickReplyAttachments, setQuickReplyAttachments] = useState<
    ComposerDraftAttachment[]
  >([]);
  const [quickReplySending, setQuickReplySending] = useState(false);

  // Per-Message UI Toggles
  const [collapsedMsgs, setCollapsedMsgs] = useState<Record<string, boolean>>({});
  const [detailsOpenByMsg, setDetailsOpenByMsg] = useState<Record<string, boolean>>(
    {}
  );
  const [allowedImagesByMsg, setAllowedImagesByMsg] = useState<
    Record<string, boolean>
  >({});
  const [rawHeadersByMsg, setRawHeadersByMsg] = useState<Record<string, boolean>>(
    {}
  );
  const [plainModeByMsg, setPlainModeByMsg] = useState<Record<string, boolean>>({});
  const [paperLightByMsg, setPaperLightByMsg] = useState<Record<string, boolean>>(
    {}
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const quickReplyRef = useRef<HTMLTextAreaElement | null>(null);
  const readerScrollRef = useRef<HTMLDivElement | null>(null);

  // Hydrate persisted workspace layout settings
  useEffect(() => {
    try {
      const savedLayout = localStorage.getItem(STORAGE_LAYOUT_KEY);
      if (savedLayout === "split" || savedLayout === "list") {
        setLayoutMode(savedLayout);
      }
      const savedDensity = localStorage.getItem(STORAGE_DENSITY_KEY);
      if (savedDensity === "comfortable" || savedDensity === "compact") {
        setDensityMode(savedDensity);
      }
      if (localStorage.getItem(STORAGE_RAIL_KEY) === "1") {
        setRailCollapsed(true);
      }
      if (localStorage.getItem(STORAGE_READER_WIDE_KEY) === "1") {
        setReaderFullWidth(true);
      }
      const savedW = Number(localStorage.getItem(STORAGE_SPLIT_WIDTH_KEY));
      if (Number.isFinite(savedW) && savedW >= 300 && savedW <= 560) {
        setSplitPaneWidth(savedW);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateLayoutMode = (next: MailLayoutMode) => {
    setLayoutMode(next);
    try {
      localStorage.setItem(STORAGE_LAYOUT_KEY, next);
    } catch {}
  };

  const toggleDensityMode = () => {
    const next: MailDensityMode =
      densityMode === "comfortable" ? "compact" : "comfortable";
    setDensityMode(next);
    try {
      localStorage.setItem(STORAGE_DENSITY_KEY, next);
    } catch {}
  };

  const toggleRailCollapsed = useCallback(() => {
    setRailCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_RAIL_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);

  const toggleReaderFullWidth = () => {
    setReaderFullWidth((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_READER_WIDE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  // Drag-resizable split column divider on >=1024px
  const handleStartSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = splitPaneWidth;
    setIsDraggingSplit(true);

    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      const clamped = Math.max(300, Math.min(540, startWidth + delta));
      setSplitPaneWidth(clamped);
    };
    const onUp = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      const clamped = Math.max(300, Math.min(540, startWidth + delta));
      setIsDraggingSplit(false);
      try {
        localStorage.setItem(STORAGE_SPLIT_WIDTH_KEY, String(clamped));
      } catch {}
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const loadOverview = useCallback(
    async (opts?: { skipHealth?: boolean; forceHealth?: boolean }) => {
      try {
        const qs = new URLSearchParams();
        if (opts?.skipHealth) qs.set("skipHealth", "1");
        if (opts?.forceHealth) qs.set("forceHealth", "1");
        const suffix = qs.toString() ? `?${qs.toString()}` : "";
        const data = await adminApiFetch<MailOverviewResponse>(
          `/api/mail/overview${suffix}`
        );
        setOverview(data);
        if (data.mailboxes.length > 0) {
          setCompFrom((prev) =>
            data.mailboxes.some((m) => m.address === prev && m.is_active)
              ? prev
              : data.mailboxes.find((m) => m.is_active)?.address ||
                  data.mailboxes[0].address
          );
        }
      } catch (err: any) {
        toast.error(err?.message || "Could not load mail server overview");
      } finally {
        setOverviewLoading(false);
      }
    },
    []
  );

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
      setSelectedThreadIds((prev) => {
        if (prev.size === 0) return prev;
        const valid = new Set((data.threads || []).map((t) => t.id));
        const next = new Set<string>();
        prev.forEach((id) => {
          if (valid.has(id)) next.add(id);
        });
        return next;
      });
    } catch (err: any) {
      toast.error(err?.message || "Could not load mail threads");
    } finally {
      setThreadsLoading(false);
    }
  }, [
    activeFolder,
    activeMailbox,
    appliedSearch,
    unreadFilter,
    attachmentFilter,
  ]);

  const applyDefaultMessageCollapsing = (messages: MailMessage[]) => {
    // Keep 1–2 message threads fully expanded for instant reading; on 3+ message threads, collapse older messages like Gmail/Proton Mail
    const next: Record<string, boolean> = {};
    if (messages.length >= 3) {
      messages.forEach((m, idx) => {
        next[m.id] = idx < messages.length - 1;
      });
    }
    setCollapsedMsgs(next);
    setDetailsOpenByMsg({});
  };

  const loadThreadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const data = await adminApiFetch<{
          thread: MailThread;
          messages: MailMessage[];
        }>(`/api/mail/threads/${id}`);
        setThreadDetail(data);
        applyDefaultMessageCollapsing(data.messages || []);
        setThreads((prev) =>
          prev.map((t) => (t.id === id ? { ...t, is_unread: false } : t))
        );
        void loadOverview({ skipHealth: true });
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

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchInput.trim()), 200);
    return () => clearTimeout(t);
  }, [searchInput]);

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
              void loadOverview({ skipHealth: true });
              void loadThreads();
              if (
                selectedThreadId &&
                payload.new.thread_id === selectedThreadId
              ) {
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

  const openFreshComposer = useCallback(
    (preset?: ComposerPreset) => {
      const defaultFrom =
        preset?.from ||
        (activeMailbox !== "all" ? activeMailbox : null) ||
        overview?.mailboxes.find((m) => m.is_active)?.address ||
        "creator@vnrscans.com";

      setCompFrom(defaultFrom);
      setCompTo(preset?.to || "");
      setCompCc(preset?.cc || "");
      setCompBcc("");
      setCompReplyTo("");
      setShowCcBcc(Boolean(preset?.cc));
      setCompSubject(preset?.subject || "");
      setCompBody(preset?.body || "");
      setCompAppendSig(true);
      setCompThreadId(preset?.threadId || null);
      setCompDraftThreadId(preset?.draftThreadId || null);
      setCompInReplyToId(preset?.inReplyToMessageId || null);
      setCompAttachments([]);
      setComposerDockMode((prev) => (prev === "minimized" ? "docked" : prev));
      setComposerOpen(true);
    },
    [activeMailbox, overview?.mailboxes]
  );

  const handleSelectThread = useCallback(
    (thread: MailThread) => {
      if (thread.folder === "drafts") {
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
              cc: (draftMsg?.cc_addresses || []).map((t) => t.email).join(", "),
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
      setInlineReplyOpen(false);
      setQuickReplyBody("");
      setQuickReplyAttachments([]);
      void loadThreadDetail(thread.id);
    },
    [loadThreadDetail, openFreshComposer]
  );

  const currentThreadIndex = useMemo(
    () => threads.findIndex((t) => t.id === selectedThreadId),
    [threads, selectedThreadId]
  );

  const stepConversation = useCallback(
    (delta: -1 | 1) => {
      if (threads.length === 0) return;
      if (currentThreadIndex === -1) {
        handleSelectThread(threads[0]);
        return;
      }
      const nextIdx = currentThreadIndex + delta;
      if (nextIdx >= 0 && nextIdx < threads.length) {
        handleSelectThread(threads[nextIdx]);
      }
    },
    [threads, currentThreadIndex, handleSelectThread]
  );

  const openInlineReply = useCallback(
    (mode: "reply" | "replyAll" = "reply", targetMsg?: MailMessage) => {
      if (!threadDetail) return;
      const { thread, messages } = threadDetail;
      const msg = targetMsg || messages[messages.length - 1];
      const primaryTarget =
        msg?.direction === "inbound"
          ? msg.reply_to || msg.from_address
          : thread.participant_email;

      let ccStr = "";
      if (mode === "replyAll" && msg) {
        const own = thread.mailbox_address.toLowerCase();
        const extras = [
          ...(msg.to_addresses || []).map((a) => a.email),
          ...(msg.cc_addresses || []).map((a) => a.email),
        ]
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e && e !== own && e !== primaryTarget.toLowerCase());
        ccStr = Array.from(new Set(extras)).join(", ");
      }

      setInlineReplyTo(primaryTarget);
      setInlineReplyCc(ccStr);
      setInlineReplyOpen(true);
      setTimeout(() => {
        quickReplyRef.current?.focus();
        quickReplyRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 40);
    },
    [threadDetail]
  );

  const openForwardComposer = useCallback(
    (targetMsg?: MailMessage) => {
      if (!threadDetail) return;
      const { thread, messages } = threadDetail;
      const msg = targetMsg || messages[messages.length - 1];
      const fwdSubj = /^fwd?:/i.test(thread.subject)
        ? thread.subject
        : `Fwd: ${thread.subject}`;
      const quotedHeader = msg
        ? `\n\n---------- Forwarded message ---------\nFrom: ${
            msg.from_name ? `${msg.from_name} <${msg.from_address}>` : msg.from_address
          }\nDate: ${formatUserDateTime(msg.created_at)}\nSubject: ${
            msg.subject || thread.subject
          }\nTo: ${(msg.to_addresses || []).map((t) => t.email).join(", ")}\n\n${
            msg.text_body || ""
          }`
        : "";

      openFreshComposer({
        from: thread.mailbox_address,
        to: "",
        subject: fwdSubj,
        body: quotedHeader,
      });
    },
    [threadDetail, openFreshComposer]
  );

  const handleThreadPatch = useCallback(
    async (
      ids: string[],
      patch: {
        isUnread?: boolean;
        isStarred?: boolean;
        folder?: MailThread["folder"];
      },
      toastMsg?: string
    ) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);

      // Optimistic state update for Superhuman-grade zero-latency feel
      setThreads((prev) => {
        if (
          patch.folder &&
          patch.folder !== activeFolder &&
          activeFolder !== "starred"
        ) {
          return prev.filter((t) => !idSet.has(t.id));
        }
        return prev.map((t) => {
          if (!idSet.has(t.id)) return t;
          return {
            ...t,
            ...(patch.isUnread !== undefined ? { is_unread: patch.isUnread } : {}),
            ...(patch.isStarred !== undefined
              ? { is_starred: patch.isStarred }
              : {}),
            ...(patch.folder !== undefined ? { folder: patch.folder } : {}),
          };
        });
      });

      setSelectedThreadIds((prev) => {
        if (!patch.folder) return prev;
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });

      try {
        await adminApiFetch("/api/mail/threads", {
          method: "PATCH",
          body: JSON.stringify({ threadIds: ids, ...patch }),
        });
        if (toastMsg) toast.success(toastMsg);
        if (selectedThreadId && idSet.has(selectedThreadId)) {
          if (
            patch.folder &&
            patch.folder !== activeFolder &&
            activeFolder !== "starred"
          ) {
            setSelectedThreadId(null);
            setThreadDetail(null);
          } else if (threadDetail) {
            setThreadDetail({
              ...threadDetail,
              thread: {
                ...threadDetail.thread,
                ...(patch.isUnread !== undefined
                  ? { is_unread: patch.isUnread }
                  : {}),
                ...(patch.isStarred !== undefined
                  ? { is_starred: patch.isStarred }
                  : {}),
              },
            });
          }
        }
        void loadOverview({ skipHealth: true });
      } catch (err: any) {
        toast.error(err?.message || "Action failed");
        void loadThreads();
      }
    },
    [activeFolder, loadOverview, loadThreads, selectedThreadId, threadDetail]
  );

  // Full Gmail / Superhuman Keyboard Shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      if (e.key === "Escape") {
        if (shortcutsModalOpen) {
          setShortcutsModalOpen(false);
          return;
        }
        if (securityModalOpen) {
          setSecurityModalOpen(false);
          return;
        }
        if (mailboxModal.open) {
          setMailboxModal({ open: false, editing: null });
          return;
        }
        if (!isEditable && selectedThreadId) {
          setSelectedThreadId(null);
          setThreadDetail(null);
          return;
        }
      }

      if (isEditable || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
      } else if (e.key === "[") {
        e.preventDefault();
        toggleRailCollapsed();
      } else if (e.key === "c") {
        e.preventDefault();
        openFreshComposer();
      } else if (e.key === "j" || e.key === "ArrowDown") {
        if (threads.length > 0) {
          e.preventDefault();
          stepConversation(1);
        }
      } else if (e.key === "k" || e.key === "ArrowUp") {
        if (threads.length > 0) {
          e.preventDefault();
          stepConversation(-1);
        }
      } else if (e.key === "r" && threadDetail) {
        e.preventDefault();
        openInlineReply("reply");
      } else if (e.key === "a" && threadDetail) {
        e.preventDefault();
        openInlineReply("replyAll");
      } else if (e.key === "f" && threadDetail) {
        e.preventDefault();
        openForwardComposer();
      } else if (e.key === "e" && threadDetail) {
        e.preventDefault();
        if (threadDetail.thread.folder !== "archive") {
          void handleThreadPatch(
            [threadDetail.thread.id],
            { folder: "archive" },
            "Archived conversation"
          );
        }
      } else if ((e.key === "#" || e.key === "Delete") && threadDetail) {
        e.preventDefault();
        if (threadDetail.thread.folder !== "trash") {
          void handleThreadPatch(
            [threadDetail.thread.id],
            { folder: "trash" },
            "Moved to Trash"
          );
        }
      } else if (e.key === "s" && threadDetail) {
        e.preventDefault();
        void handleThreadPatch([threadDetail.thread.id], {
          isStarred: !threadDetail.thread.is_starred,
        });
      } else if (e.key === "u" && threadDetail) {
        e.preventDefault();
        void handleThreadPatch(
          [threadDetail.thread.id],
          { isUnread: true },
          "Marked as unread"
        );
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    handleThreadPatch,
    mailboxModal.open,
    openForwardComposer,
    openFreshComposer,
    openInlineReply,
    securityModalOpen,
    selectedThreadId,
    shortcutsModalOpen,
    stepConversation,
    threadDetail,
    threads.length,
    toggleRailCollapsed,
  ]);

  const parseCommaEmails = (raw: string): string[] =>
    raw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSendOrDraft = async (saveAsDraft: boolean) => {
    const toArr = parseCommaEmails(compTo);
    const ccArr = parseCommaEmails(compCc);
    const bccArr = parseCommaEmails(compBcc);

    if (
      !saveAsDraft &&
      toArr.length === 0 &&
      ccArr.length === 0 &&
      bccArr.length === 0
    ) {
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
          inReplyToMessageId: compInReplyToId,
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
            res.providerMessageId
              ? ` (${res.providerMessageId.slice(0, 12)}…)`
              : ""
          }`
        );
      }
      setComposerOpen(false);
      await Promise.all([loadOverview({ skipHealth: true }), loadThreads()]);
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
      inlineReplyTo.trim() ||
      (lastMsg?.direction === "inbound"
        ? lastMsg.reply_to || lastMsg.from_address
        : thread.participant_email);
    const replySubj = /^re:/i.test(thread.subject)
      ? thread.subject
      : `Re: ${thread.subject}`;

    setQuickReplySending(true);
    try {
      await adminApiFetch("/api/mail/send", {
        method: "POST",
        body: JSON.stringify({
          fromAddress: thread.mailbox_address,
          to: parseCommaEmails(replyTarget),
          cc: parseCommaEmails(inlineReplyCc),
          subject: replySubj,
          textBody: quickReplyBody,
          appendSignature: true,
          threadId: thread.id,
          inReplyToMessageId: lastMsg?.id || null,
          attachments: quickReplyAttachments.map((a) => ({
            filename: a.filename,
            mimeType: a.mimeType,
            base64: a.base64,
          })),
        }),
      });
      toast.success(`Reply sent from ${thread.mailbox_address}`);
      setQuickReplyBody("");
      setQuickReplyAttachments([]);
      setInlineReplyOpen(false);
      await Promise.all([
        loadOverview({ skipHealth: true }),
        loadThreads(),
        loadThreadDetail(thread.id),
      ]);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send reply");
    } finally {
      setQuickReplySending(false);
    }
  };

  const handlePermanentDelete = async (ids: string[]) => {
    if (ids.length === 0) return;
    const label =
      ids.length === 1
        ? "Permanently delete this conversation and all its messages?"
        : `Permanently delete ${ids.length} conversations and all their messages?`;
    if (!window.confirm(label)) return;

    try {
      const param =
        ids.length === 1
          ? `id=${encodeURIComponent(ids[0])}`
          : `ids=${encodeURIComponent(ids.join(","))}`;
      await adminApiFetch(`/api/mail/threads?${param}`, {
        method: "DELETE",
      });
      toast.success(
        ids.length === 1
          ? "Conversation permanently deleted"
          : `Deleted ${ids.length} conversations`
      );
      if (selectedThreadId && ids.includes(selectedThreadId)) {
        setSelectedThreadId(null);
        setThreadDetail(null);
      }
      setSelectedThreadIds(new Set());
      await Promise.all([loadOverview({ skipHealth: true }), loadThreads()]);
    } catch (err: any) {
      toast.error(err?.message || "Could not delete conversation");
    }
  };

  const handleEmptyFolder = async (folder: "trash" | "spam") => {
    if (
      !window.confirm(
        `Permanently delete all conversations in ${folder.toUpperCase()}? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await adminApiFetch(`/api/mail/threads?emptyFolder=${folder}`, {
        method: "DELETE",
      });
      toast.success(`Emptied ${folder}`);
      setSelectedThreadId(null);
      setThreadDetail(null);
      setSelectedThreadIds(new Set());
      await Promise.all([loadOverview({ skipHealth: true }), loadThreads()]);
    } catch (err: any) {
      toast.error(err?.message || `Could not empty ${folder}`);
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
      void loadOverview({ skipHealth: true });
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

  const readAttachmentsFromInput = async (
    files: File[],
    setter: React.Dispatch<React.SetStateAction<ComposerDraftAttachment[]>>
  ) => {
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
      setter((prev) => [
        ...prev,
        {
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          base64,
          size: file.size,
        },
      ]);
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      await readAttachmentsFromInput(files, setCompAttachments);
    }
    e.target.value = "";
  };

  const handleQuickReplyAttach = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      await readAttachmentsFromInput(files, setQuickReplyAttachments);
    }
    e.target.value = "";
  };

  const cycleTheme = () => {
    const next =
      preference === "dark"
        ? "light"
        : preference === "light"
          ? "system"
          : "dark";
    setPreference(next);
  };

  const toggleThreadSelection = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedThreadIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allThreadsSelected =
    threads.length > 0 && threads.every((t) => selectedThreadIds.has(t.id));

  const toggleSelectAllThreads = () => {
    if (allThreadsSelected) {
      setSelectedThreadIds(new Set());
    } else {
      setSelectedThreadIds(new Set(threads.map((t) => t.id)));
    }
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
    typeof window !== "undefined" &&
    window.location.hostname.endsWith("vnrscans.com")
      ? `https://${ADMIN_PRODUCTION_HOST}`
      : "/admin";

  const selectedIdsArray = useMemo(
    () => Array.from(selectedThreadIds),
    [selectedThreadIds]
  );

  // Check if all messages in the current thread are expanded
  const allMessagesExpanded = useMemo(() => {
    if (!threadDetail || threadDetail.messages.length <= 1) return true;
    return threadDetail.messages.every((m) => !collapsedMsgs[m.id]);
  }, [threadDetail, collapsedMsgs]);

  const toggleAllMessagesExpanded = () => {
    if (!threadDetail) return;
    if (allMessagesExpanded) {
      // Collapse all except the latest message
      const next: Record<string, boolean> = {};
      threadDetail.messages.forEach((m, idx) => {
        next[m.id] = idx < threadDetail.messages.length - 1;
      });
      setCollapsedMsgs(next);
    } else {
      setCollapsedMsgs({});
    }
  };

  /* ------------------------------------------------------------------------ */
  /*  Navigation Rail Renderer (Full 248px OR Compact 68px Desktop Icon Rail) */
  /* ------------------------------------------------------------------------ */
  const renderNavigationRail = (compact: boolean) => (
    <div className="flex h-full flex-col justify-between p-2.5 select-none overflow-y-auto mail-scrollbar">
      <div className="space-y-4">
        {/* Compose CTA */}
        <div className={compact ? "flex justify-center pt-0.5" : ""}>
          <button
            type="button"
            data-testid="mail-compose-btn"
            title="Compose Mail (c)"
            onClick={() => {
              setMobileRailOpen(false);
              openFreshComposer();
            }}
            className={
              compact
                ? "adm-btn adm-btn-primary h-11 w-11 rounded-xl p-0 shadow-sm"
                : "adm-btn adm-btn-primary w-full justify-center h-10 rounded-xl text-[13.5px] font-semibold shadow-sm"
            }
          >
            <MailPlus className="h-4 w-4 shrink-0" />
            {!compact && <span>Compose</span>}
          </button>
        </div>

        {/* System Folders */}
        <nav aria-label="Mail folders" className="space-y-0.5">
          {!compact && (
            <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-text-muted)]">
              Folders
            </div>
          )}
          {folderNav.map((f) => {
            const Icon = f.icon;
            const active = activeFolder === f.id;
            return (
              <button
                key={f.id}
                type="button"
                data-testid={`mail-folder-${f.id}`}
                title={
                  compact
                    ? `${f.label}${f.count > 0 ? ` (${f.count})` : ""}`
                    : undefined
                }
                onClick={() => {
                  setActiveFolder(f.id);
                  setSelectedThreadId(null);
                  setThreadDetail(null);
                  setSelectedThreadIds(new Set());
                  setMobileRailOpen(false);
                }}
                className={
                  compact
                    ? `relative mx-auto flex h-10 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--adm-bg-selected)] text-[var(--adm-accent)] border border-[var(--adm-accent-border)]"
                          : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] border border-transparent"
                      }`
                    : `flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13.5px] transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--adm-bg-selected)] font-semibold text-[var(--adm-accent)] border border-[var(--adm-accent-border)]"
                          : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] border border-transparent"
                      }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!compact && <span>{f.label}</span>}
                </span>
                {!compact && f.count > 0 && (
                  <span
                    className={`adm-mono text-[11.5px] px-1.5 py-0.5 rounded-md tabular-nums leading-none ${
                      f.unreadBadge
                        ? "bg-[var(--adm-accent)] text-white font-semibold"
                        : "bg-[var(--adm-bg-hover)] text-[var(--adm-text-muted)]"
                    }`}
                  >
                    {f.count}
                  </span>
                )}
                {compact && f.count > 0 && f.unreadBadge && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--adm-accent)] text-white adm-mono text-[10px] font-bold grid place-items-center leading-none">
                    {f.count > 99 ? "99+" : f.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* @vnrscans.com Mailboxes */}
        <div className="space-y-1 border-t border-[var(--adm-border-subtle)] pt-3">
          {!compact ? (
            <div className="flex items-center justify-between px-2.5 pb-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-text-muted)]">
                Mailboxes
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
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setMailboxModal({ open: true, editing: null })}
                title="Create new @vnrscans.com mailbox"
                aria-label="Create new mailbox"
                className="flex h-8 w-11 items-center justify-center rounded-lg text-[var(--adm-accent)] hover:bg-[var(--adm-bg-hover)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* All Mailboxes Filter */}
          <button
            type="button"
            title={compact ? "All @vnrscans.com Mailboxes" : undefined}
            onClick={() => {
              setActiveMailbox("all");
              setMobileRailOpen(false);
            }}
            className={
              compact
                ? `mx-auto flex h-9 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    activeMailbox === "all"
                      ? "bg-[var(--adm-bg-selected)] text-[var(--adm-accent)] border border-[var(--adm-accent-border)]"
                      : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] border border-transparent"
                  }`
                : `flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                    activeMailbox === "all"
                      ? "bg-[var(--adm-bg-selected)] font-semibold text-[var(--adm-accent)] border border-[var(--adm-accent-border)]"
                      : "text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] border border-transparent"
                  }`
            }
          >
            <span className="flex items-center gap-2 truncate">
              <AtSign className="h-3.5 w-3.5 shrink-0" />
              {!compact && <span className="truncate">All Mailboxes</span>}
            </span>
            {!compact && (
              <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums">
                {overview?.mailboxes.length || 0}
              </span>
            )}
          </button>

          {(overview?.mailboxes || []).map((mb) => {
            const active = activeMailbox === mb.address;
            if (compact) {
              return (
                <button
                  key={mb.id}
                  type="button"
                  title={`${mb.address} (${mb.role_badge})`}
                  onClick={() => setActiveMailbox(mb.address)}
                  className={`relative mx-auto flex h-9 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--adm-bg-selected)] border border-[var(--adm-accent-border)]"
                      : "hover:bg-[var(--adm-bg-hover)] border border-transparent"
                  }`}
                >
                  <span
                    className="grid h-6 w-6 place-items-center rounded-full text-[10.5px] font-bold text-white uppercase"
                    style={{
                      backgroundColor: mb.is_active
                        ? mb.accent_color
                        : "#64748b",
                    }}
                  >
                    {mb.local_part.slice(0, 2)}
                  </span>
                  {mb.unreadCount > 0 && (
                    <span className="absolute top-0.5 right-1 h-2 w-2 rounded-full bg-[var(--adm-accent)]" />
                  )}
                </button>
              );
            }

            return (
              <div
                key={mb.id}
                className={`group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
                  active
                    ? "bg-[var(--adm-bg-selected)] font-semibold text-[var(--adm-text-primary)] border border-[var(--adm-accent-border)]"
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
                      backgroundColor: mb.is_active
                        ? mb.accent_color
                        : "#64748b",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="adm-mono truncate text-[12px]">
                      {mb.address}
                    </div>
                    <div className="truncate text-[11px] text-[var(--adm-text-muted)]">
                      {mb.role_badge}
                      {!mb.is_active ? " · Disabled" : ""}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0 ml-1">
                  {mb.unreadCount > 0 && (
                    <span className="adm-mono rounded px-1.5 py-0.5 text-[10.5px] font-semibold bg-[var(--adm-accent)] text-white tabular-nums leading-none">
                      {mb.unreadCount}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setMailboxModal({ open: true, editing: mb })}
                    aria-label={`Settings for ${mb.address}`}
                    title={`Configure ${mb.address}`}
                    className="p-1 rounded text-[var(--adm-text-muted)] opacity-75 group-hover:opacity-100 hover:text-[var(--adm-text-primary)] hover:bg-[var(--adm-bg-surface)] cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Security Posture & Session Footer */}
      <div className="mt-4 space-y-1.5 border-t border-[var(--adm-border-subtle)] pt-2.5">
        {compact ? (
          <button
            type="button"
            onClick={() => setSecurityModalOpen(true)}
            title="SPF · DKIM · DMARC Security & Blocklist"
            aria-label="Mail security status"
            className="mx-auto flex h-9 w-11 items-center justify-center rounded-xl text-[var(--adm-success)] hover:bg-[var(--adm-bg-hover)] cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSecurityModalOpen(true)}
            className="flex w-full items-center justify-between rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-2.5 py-2 text-left hover:border-[var(--adm-border-default)] transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--adm-text-primary)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--adm-success)] shrink-0" />
                <span className="truncate">SPF · DKIM · DMARC</span>
              </div>
              <div className="adm-mono text-[11px] text-[var(--adm-text-muted)] truncate">
                {overviewLoading
                  ? "Verifying DNS & Relay…"
                  : overview?.securityHealth.reachable
                    ? `Edge Relay OK (${overview.securityHealth.latencyMs}ms)`
                    : "DNS Auth Active · Standby"}
              </div>
            </div>
            <ExternalLink className="h-3.5 w-3.5 text-[var(--adm-text-muted)] shrink-0" />
          </button>
        )}

        <button
          type="button"
          title={compact ? "Sign Out" : undefined}
          onClick={async () => {
            await supabase.auth.signOut();
            window.location.href = "/auth";
          }}
          className={
            compact
              ? "mx-auto flex h-9 w-11 items-center justify-center rounded-xl text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] cursor-pointer"
              : "adm-btn adm-btn-ghost adm-btn-sm w-full justify-start text-[var(--adm-text-secondary)]"
          }
        >
          <LogOut className="h-3.5 w-3.5" />
          {!compact && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  // Layout Visibility Matrix:
  // - On <1024px (Mobile & Tablet): Single-pane Master -> Detail (`!selectedThreadId` shows List, `selectedThreadId` shows Reader).
  // - On >=1024px in "list" mode (Gmail Row View): Single-pane Full-Width Table -> Full-Width Reader.
  // - On >=1024px in "split" mode (Proton/Fastmail 3-Pane): Resizable List + Reader side-by-side!
  const isFullWidthListMode = layoutMode === "list";
  const threadListVisibilityClass = selectedThreadId
    ? isFullWidthListMode
      ? "hidden"
      : "hidden lg:flex"
    : "flex";
  const readerPaneVisibilityClass = selectedThreadId
    ? "flex"
    : isFullWidthListMode
      ? "hidden"
      : "hidden lg:flex";

  const isCompactDensity = densityMode === "compact";

  return (
    <div className="adm-shell h-[100dvh] flex flex-col overflow-hidden bg-[var(--adm-bg-canvas)] text-[var(--adm-text-primary)]">
      {/* ─── Top Webmail Operational Header (56px) ─── */}
      <header className="h-[56px] shrink-0 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Sidebar Toggle (Mobile Drawer + Desktop Collapse) & Brand */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Mobile / Tablet Drawer Trigger (<1024px) */}
          <button
            type="button"
            aria-label="Open mailboxes drawer"
            onClick={() => setMobileRailOpen(true)}
            className="lg:hidden adm-btn adm-btn-ghost adm-btn-sm h-9 w-9 p-0"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          {/* Desktop Sidebar Collapse / Expand Toggle (>=1024px, like Gmail / Proton / Fastmail) */}
          <button
            type="button"
            data-testid="mail-rail-toggle"
            aria-label={
              railCollapsed ? "Expand left sidebar" : "Collapse left sidebar"
            }
            title={
              railCollapsed
                ? "Expand sidebar ([)"
                : "Collapse sidebar to icon rail ([)"
            }
            onClick={toggleRailCollapsed}
            className="hidden lg:inline-flex adm-btn adm-btn-ghost adm-btn-sm h-9 w-9 p-0"
          >
            {railCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo size="sm" />
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[14.5px] font-semibold tracking-tight truncate">
                MommyScans Mail
              </span>
              <span className="hidden xl:inline-flex adm-badge adm-badge-success adm-mono text-[11px]">
                mail.vnrscans.com
              </span>
            </div>
          </div>
        </div>

        {/* Center: Global Search Bar (Tablet & Desktop >=640px) */}
        <div className="hidden sm:block flex-1 max-w-xl mx-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--adm-text-muted)]" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search subject, sender, or @vnrscans.com conversation…"
              aria-label="Search mail threads"
              className="adm-input h-9 w-full rounded-xl pl-9 pr-14 text-[13.5px] bg-[var(--adm-bg-canvas)]/60 focus:bg-[var(--adm-bg-input)]"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--adm-text-muted)] hover:text-[var(--adm-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 hidden md:inline-flex items-center rounded border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-1.5 py-0.5 adm-mono text-[10.5px] text-[var(--adm-text-muted)]">
                /
              </kbd>
            )}
          </div>
        </div>

        {/* Right: Layout Mode, Density, Shortcuts, Security, Theme & App Switcher */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Desktop Split vs Gmail Row List Toggle (>=1024px) */}
          <div
            role="group"
            aria-label="Inbox layout mode"
            className="hidden lg:inline-flex adm-view-toolbar adm-view-toolbar-sm"
          >
            <button
              type="button"
              data-testid="mail-layout-split"
              aria-pressed={layoutMode === "split"}
              onClick={() => updateLayoutMode("split")}
              title="Column Split View (Proton / Fastmail 3-pane)"
              className="adm-view-toggle"
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Split</span>
            </button>
            <button
              type="button"
              data-testid="mail-layout-list"
              aria-pressed={layoutMode === "list"}
              onClick={() => updateLayoutMode("list")}
              title="Full-Width Row List View (Gmail)"
              className="adm-view-toggle"
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">List</span>
            </button>
          </div>

          {/* Row Density Toggle (>=768px) */}
          <button
            type="button"
            onClick={toggleDensityMode}
            aria-label={`Row density: ${densityMode}`}
            title={`Density: ${
              densityMode === "comfortable" ? "Comfortable" : "Compact"
            } (click to switch)`}
            className="hidden md:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
          >
            {isCompactDensity ? (
              <Rows4 className="h-3.5 w-3.5" />
            ) : (
              <Rows3 className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Keyboard Shortcuts Guide */}
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(true)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="hidden lg:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          {/* Security & DNS Modal */}
          <button
            type="button"
            onClick={() => setSecurityModalOpen(true)}
            title="SPF, DKIM, DMARC, Edge Relay & Blocklist"
            className="hidden md:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8"
          >
            <Shield className="h-3.5 w-3.5 text-[var(--adm-success)]" />
            <span className="hidden xl:inline">Security</span>
          </button>

          {/* Light / Dark / System Theme Toggle */}
          <button
            type="button"
            data-testid="mail-theme-toggle"
            onClick={cycleTheme}
            aria-label={`Color theme: ${preference}`}
            title={`Color mode: ${preference.toUpperCase()}`}
            className="adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
          >
            {preference === "light" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : preference === "dark" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Monitor className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Studio & Reader Links (Desktop/Tablet >=640px) */}
          <a
            href={studioUrl}
            className="hidden sm:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8"
            title="Open MommyScans Admin Studio"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Studio</span>
          </a>

          <a
            href={publicReaderHref("/home")}
            className="hidden sm:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8"
            title="Open Public Reader (vnrscans.com)"
          >
            <span className="hidden lg:inline">Reader</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          {/* Mobile Compact Overflow Menu (<640px — zero header crowding at 320px!) */}
          <div className="relative sm:hidden">
            <button
              type="button"
              aria-label="More options"
              aria-expanded={mobileOverflowOpen}
              onClick={() => setMobileOverflowOpen((v) => !v)}
              className="adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {mobileOverflowOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMobileOverflowOpen(false)}
                />
                <div className="absolute right-0 top-10 z-50 w-52 rounded-xl border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] p-1.5 shadow-xl text-[13px]">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOverflowOpen(false);
                      setSecurityModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--adm-bg-hover)]"
                  >
                    <Shield className="h-4 w-4 text-[var(--adm-success)]" />
                    <span>Security &amp; Blocklist</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOverflowOpen(false);
                      toggleDensityMode();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--adm-bg-hover)]"
                  >
                    <Rows3 className="h-4 w-4" />
                    <span>
                      {isCompactDensity
                        ? "Comfortable density"
                        : "Compact density"}
                    </span>
                  </button>
                  <a
                    href={studioUrl}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-[var(--adm-bg-hover)]"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    <span>Admin Studio</span>
                  </a>
                  <a
                    href={publicReaderHref("/home")}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-[var(--adm-bg-hover)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Public Reader</span>
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ─── Adaptive Multi-Pane Workspace Body ─── */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Pane 1: Desktop Collapsible Navigation Rail (>=1024px) */}
        <aside
          style={{ width: railCollapsed ? "68px" : "248px" }}
          className="hidden lg:block shrink-0 border-r border-[var(--adm-border-subtle)] bg-[var(--adm-bg-sidebar)] transition-[width] duration-150 ease-out"
        >
          {renderNavigationRail(railCollapsed)}
        </aside>

        {/* Mobile & Tablet Slide-Over Drawer (<1024px) */}
        {mobileRailOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mailboxes and folders"
            className="fixed inset-0 z-50 lg:hidden flex bg-black/60"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileRailOpen(false);
            }}
          >
            <div className="w-[276px] max-w-[85vw] h-full bg-[var(--adm-bg-sidebar)] border-r border-[var(--adm-border-default)] shadow-2xl">
              {renderNavigationRail(false)}
            </div>
          </div>
        )}

        {/* Pane 2: Thread List (Split Column OR Gmail Full-Width Row Table) */}
        <section
          aria-label="Mail threads"
          style={
            !isFullWidthListMode
              ? ({
                  "--mail-split-w": `${splitPaneWidth}px`,
                } as React.CSSProperties)
              : undefined
          }
          className={`${threadListVisibilityClass} ${
            isFullWidthListMode
              ? "w-full flex-1"
              : "w-full lg:w-[var(--mail-split-w)] lg:max-w-[42vw] shrink-0 border-r border-[var(--adm-border-subtle)]"
          } min-w-0 flex-col bg-[var(--adm-bg-surface)]`}
        >
          {/* Compact Mobile Search Bar (<640px) */}
          <div className="sm:hidden border-b border-[var(--adm-border-subtle)] px-3 py-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search @vnrscans.com mail…"
                aria-label="Search mail threads"
                className="adm-input h-9 w-full rounded-xl pl-9 pr-7 text-[14px]"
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

          {/* Triage & Bulk-Selection Toolbar */}
          <div className="min-h-[46px] flex flex-wrap items-center justify-between gap-2 border-b border-[var(--adm-border-subtle)] px-3 py-2">
            {selectedIdsArray.length > 0 ? (
              /* Contextual Bulk Action Bar (Gmail / Proton Mail style) */
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSelectAllThreads}
                    aria-label={
                      allThreadsSelected ? "Clear selection" : "Select all"
                    }
                    className="p-1 rounded text-[var(--adm-accent)] hover:bg-[var(--adm-bg-hover)] cursor-pointer"
                  >
                    <CheckSquare className="h-4 w-4" />
                  </button>
                  <span className="text-[12.5px] font-semibold tabular-nums">
                    {selectedIdsArray.length} selected
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      void handleThreadPatch(
                        selectedIdsArray,
                        { isUnread: false },
                        "Marked as read"
                      )
                    }
                    title="Mark selected as read"
                    className="adm-btn adm-btn-secondary adm-btn-sm h-7 px-2"
                  >
                    <MailCheck className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Read</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleThreadPatch(
                        selectedIdsArray,
                        { isUnread: true },
                        "Marked as unread"
                      )
                    }
                    title="Mark selected as unread"
                    className="adm-btn adm-btn-secondary adm-btn-sm h-7 px-2"
                  >
                    <MailOpen className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Unread</span>
                  </button>
                  {activeFolder !== "archive" && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleThreadPatch(
                          selectedIdsArray,
                          { folder: "archive" },
                          `Archived ${selectedIdsArray.length}`
                        )
                      }
                      title="Archive selected"
                      className="adm-btn adm-btn-secondary adm-btn-sm h-7 px-2"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Archive</span>
                    </button>
                  )}
                  {activeFolder === "trash" ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePermanentDelete(selectedIdsArray)
                      }
                      title="Delete forever"
                      className="adm-btn adm-btn-danger adm-btn-sm h-7 px-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void handleThreadPatch(
                          selectedIdsArray,
                          { folder: "trash" },
                          `Moved ${selectedIdsArray.length} to Trash`
                        )
                      }
                      title="Move selected to Trash"
                      className="adm-btn adm-btn-secondary adm-btn-sm h-7 px-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedThreadIds(new Set())}
                    aria-label="Clear selection"
                    className="adm-btn adm-btn-ghost adm-btn-sm h-7 px-1.5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              /* Standard Folder & Quick Filter Bar */
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={toggleSelectAllThreads}
                    disabled={threads.length === 0}
                    aria-label="Select all conversations"
                    title="Select all"
                    className="p-1 rounded text-[var(--adm-text-muted)] hover:text-[var(--adm-text-primary)] hover:bg-[var(--adm-bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <Square className="h-4 w-4" />
                  </button>
                  <h2 className="text-[14px] font-semibold capitalize truncate">
                    {activeFolder}
                  </h2>
                  <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums">
                    {threads.length}
                  </span>
                  {activeMailbox !== "all" && (
                    <span className="inline-flex items-center gap-1 adm-badge adm-mono text-[11px] max-w-[165px]">
                      <span className="truncate">{activeMailbox}</span>
                      <button
                        type="button"
                        aria-label="Clear mailbox filter"
                        onClick={() => setActiveMailbox("all")}
                        className="hover:text-[var(--adm-text-primary)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(activeFolder === "trash" || activeFolder === "spam") &&
                    threads.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleEmptyFolder(activeFolder)}
                        className="rounded-md px-2 py-1 text-[11.5px] font-medium text-[var(--adm-danger)] hover:bg-[var(--adm-danger-bg)] cursor-pointer"
                      >
                        Empty {activeFolder}
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => setUnreadFilter((v) => !v)}
                    aria-pressed={unreadFilter}
                    className={`rounded-md px-2 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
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
                    aria-label="Filter threads with attachments"
                    title="Has attachments"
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
                      void loadOverview({ skipHealth: true });
                      void loadThreads();
                    }}
                    title="Refresh mailbox"
                    aria-label="Refresh mailbox"
                    className="rounded-md p-1.5 text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        threadsLoading ? "animate-spin" : ""
                      }`}
                    />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Thread List Items */}
          <div className="flex-1 overflow-y-auto mail-scrollbar divide-y divide-[var(--adm-border-subtle)]">
            {threadsLoading || overviewLoading ? (
              <div className="p-4 space-y-3">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div key={idx} className="flex items-center gap-3 py-1.5">
                    <div className="h-9 w-9 rounded-full bg-[var(--adm-bg-hover)] animate-pulse shrink-0" />
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="h-3.5 w-1/2 rounded bg-[var(--adm-bg-hover)] animate-pulse" />
                      <div className="h-3 w-4/5 rounded bg-[var(--adm-bg-hover)] animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : threads.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] text-[var(--adm-text-muted)] mb-3">
                  <Mail className="h-5 w-5" />
                </div>
                <p className="text-[14px] font-semibold text-[var(--adm-text-primary)]">
                  {appliedSearch || unreadFilter || attachmentFilter
                    ? "No matching conversations"
                    : `Your ${activeFolder} is empty`}
                </p>
                <p className="mt-1 text-[12.5px] text-[var(--adm-text-muted)] max-w-xs leading-relaxed">
                  {appliedSearch || unreadFilter || attachmentFilter
                    ? "Clear your active search or filter pills to view all messages."
                    : activeMailbox === "all"
                      ? "Inbound emails to creator@, support@, dmca@, and custom @vnrscans.com addresses arrive here in real time."
                      : `No conversations for ${activeMailbox} in ${activeFolder}.`}
                </p>
                {appliedSearch || unreadFilter || attachmentFilter ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setAppliedSearch("");
                      setUnreadFilter(false);
                      setAttachmentFilter(false);
                    }}
                    className="mt-4 adm-btn adm-btn-secondary adm-btn-sm"
                  >
                    Reset Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openFreshComposer()}
                    className="mt-4 adm-btn adm-btn-secondary adm-btn-sm"
                  >
                    <MailPlus className="h-3.5 w-3.5" />
                    <span>Compose Email</span>
                  </button>
                )}
              </div>
            ) : (
              threads.map((thread) => {
                const isSelected = selectedThreadId === thread.id;
                const isChecked = selectedThreadIds.has(thread.id);
                const mbInfo = mailboxByAddress.get(thread.mailbox_address);
                const initials = getSenderInitials(
                  thread.participant_name,
                  thread.participant_email
                );
                const avatarColors = getAvatarPalette(
                  thread.participant_email || thread.mailbox_address,
                  isDark
                );

                // Gmail-Style Horizontal Full-Width Row on >=768px when in "list" mode
                if (isFullWidthListMode) {
                  return (
                    <div
                      key={thread.id}
                      data-testid={`mail-thread-row-${thread.id}`}
                      onClick={() => handleSelectThread(thread)}
                      className={`group relative flex items-center gap-3 px-3.5 ${
                        isCompactDensity ? "py-2" : "py-2.5"
                      } cursor-pointer transition-colors border-l-[3px] ${
                        isSelected || isChecked
                          ? "bg-[var(--adm-bg-selected)] border-l-[var(--adm-accent)]"
                          : thread.is_unread
                            ? "bg-[var(--adm-bg-surface)] hover:bg-[var(--adm-bg-hover)] border-l-[var(--adm-accent)]"
                            : "bg-[var(--adm-bg-canvas)]/35 hover:bg-[var(--adm-bg-hover)] border-l-transparent"
                      }`}
                    >
                      {/* Checkbox + Star */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => toggleThreadSelection(thread.id, e)}
                          aria-label={`Select ${thread.subject}`}
                          className="p-1 rounded text-[var(--adm-text-muted)] hover:text-[var(--adm-accent)] cursor-pointer"
                        >
                          {isChecked ? (
                            <CheckSquare className="h-4 w-4 text-[var(--adm-accent)]" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleThreadPatch([thread.id], {
                              isStarred: !thread.is_starred,
                            });
                          }}
                          aria-label="Toggle star"
                          className="p-1 text-[var(--adm-text-muted)] hover:text-amber-500 cursor-pointer"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              thread.is_starred
                                ? "fill-amber-400 text-amber-500"
                                : ""
                            }`}
                          />
                        </button>
                      </div>

                      {/* Avatar + Sender Column */}
                      <div className="flex items-center gap-2.5 w-[150px] sm:w-[200px] shrink-0 min-w-0">
                        <span
                          style={avatarColors}
                          className="hidden sm:grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold shrink-0"
                        >
                          {initials}
                        </span>
                        <span
                          className={`text-[13.5px] truncate ${
                            thread.is_unread
                              ? "font-bold text-[var(--adm-text-primary)]"
                              : "font-medium text-[var(--adm-text-secondary)]"
                          }`}
                        >
                          {thread.participant_name || thread.participant_email}
                        </span>
                        {thread.message_count > 1 && (
                          <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums shrink-0">
                            {thread.message_count}
                          </span>
                        )}
                      </div>

                      {/* Mailbox Pill + Subject + Inline Snippet */}
                      <div className="flex-1 min-w-0 flex items-center gap-2">
                        <span className="hidden md:inline-flex items-center gap-1 rounded-md border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-1.5 py-0.5 adm-mono text-[11px] text-[var(--adm-text-secondary)] shrink-0">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor:
                                mbInfo?.accent_color || "#3b82f6",
                            }}
                          />
                          {thread.mailbox_address.split("@")[0]}@
                        </span>
                        <div className="min-w-0 flex-1 truncate text-[13.5px]">
                          <span
                            className={
                              thread.is_unread
                                ? "font-semibold text-[var(--adm-text-primary)]"
                                : "font-medium text-[var(--adm-text-primary)]/90"
                            }
                          >
                            {thread.subject}
                          </span>
                          {thread.snippet && (
                            <span className="text-[var(--adm-text-muted)]">
                              {" "}
                              — {thread.snippet}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right Meta OR Hover Quick Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {thread.has_attachments && (
                          <Paperclip className="h-3.5 w-3.5 text-[var(--adm-text-muted)] group-hover:hidden" />
                        )}
                        <span className="adm-mono text-[12px] text-[var(--adm-text-muted)] tabular-nums group-hover:hidden">
                          {formatCompactMailDate(thread.last_message_at)}
                        </span>

                        {/* Gmail Hover Triage Icons */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="hidden group-hover:flex items-center gap-0.5"
                        >
                          {thread.folder !== "archive" && (
                            <button
                              type="button"
                              title="Archive"
                              aria-label="Archive"
                              onClick={() =>
                                void handleThreadPatch(
                                  [thread.id],
                                  { folder: "archive" },
                                  "Archived"
                                )
                              }
                              className="p-1.5 rounded-md text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-elevated)] hover:text-[var(--adm-text-primary)] cursor-pointer"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {thread.folder !== "trash" && (
                            <button
                              type="button"
                              title="Move to Trash"
                              aria-label="Move to Trash"
                              onClick={() =>
                                void handleThreadPatch(
                                  [thread.id],
                                  { folder: "trash" },
                                  "Moved to Trash"
                                )
                              }
                              className="p-1.5 rounded-md text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-elevated)] hover:text-[var(--adm-danger)] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title={
                              thread.is_unread ? "Mark read" : "Mark unread"
                            }
                            aria-label={
                              thread.is_unread ? "Mark read" : "Mark unread"
                            }
                            onClick={() =>
                              void handleThreadPatch([thread.id], {
                                isUnread: !thread.is_unread,
                              })
                            }
                            className="p-1.5 rounded-md text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-elevated)] hover:text-[var(--adm-text-primary)] cursor-pointer"
                          >
                            {thread.is_unread ? (
                              <MailCheck className="h-3.5 w-3.5" />
                            ) : (
                              <MailOpen className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                // Proton Mail / Fastmail Split-Column Card (also used on <1024px mobile/tablet)
                return (
                  <div
                    key={thread.id}
                    data-testid={`mail-thread-row-${thread.id}`}
                    onClick={() => handleSelectThread(thread)}
                    className={`group relative flex items-start gap-3 px-3.5 ${
                      isCompactDensity ? "py-2.5" : "py-3"
                    } cursor-pointer transition-colors border-l-[3px] ${
                      isSelected || isChecked
                        ? "bg-[var(--adm-bg-selected)] border-l-[var(--adm-accent)]"
                        : thread.is_unread
                          ? "bg-[var(--adm-bg-surface)] hover:bg-[var(--adm-bg-hover)] border-l-[var(--adm-accent)]"
                          : "bg-[var(--adm-bg-canvas)]/30 hover:bg-[var(--adm-bg-hover)] border-l-transparent"
                    }`}
                  >
                    {/* Sender Initials Avatar / Hover Checkbox */}
                    <button
                      type="button"
                      onClick={(e) => toggleThreadSelection(thread.id, e)}
                      aria-label={`Select conversation with ${
                        thread.participant_name || thread.participant_email
                      }`}
                      style={isChecked ? undefined : avatarColors}
                      className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold transition-colors cursor-pointer ${
                        isChecked
                          ? "bg-[var(--adm-accent)] text-white"
                          : ""
                      }`}
                    >
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4" />
                      ) : (
                        <>
                          <span className="group-hover:hidden">{initials}</span>
                          <Square className="hidden group-hover:block h-4 w-4 opacity-85" />
                        </>
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      {/* Row 1: Sender + Count + Timestamp / Hover Actions */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[13.5px] truncate ${
                              thread.is_unread
                                ? "font-bold text-[var(--adm-text-primary)]"
                                : "font-medium text-[var(--adm-text-secondary)]"
                            }`}
                          >
                            {thread.participant_name ||
                              thread.participant_email}
                          </span>
                          {thread.message_count > 1 && (
                            <span className="adm-mono rounded bg-[var(--adm-bg-hover)] px-1.5 py-0.2 text-[11px] text-[var(--adm-text-muted)] tabular-nums shrink-0">
                              {thread.message_count}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {thread.security_verdict === "spoof_risk" && (
                            <span title="SPF/DMARC failure — potential spoof">
                              <ShieldAlert className="h-3.5 w-3.5 text-[var(--adm-danger)]" />
                            </span>
                          )}
                          {thread.has_attachments && (
                            <Paperclip className="h-3 w-3 text-[var(--adm-text-muted)] group-hover:hidden" />
                          )}
                          <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums group-hover:hidden">
                            {formatCompactMailDate(thread.last_message_at)}
                          </span>

                          {/* Quick Hover Actions */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="hidden group-hover:flex items-center gap-0.5"
                          >
                            {thread.folder !== "archive" && (
                              <button
                                type="button"
                                title="Archive"
                                aria-label="Archive"
                                onClick={() =>
                                  void handleThreadPatch(
                                    [thread.id],
                                    { folder: "archive" },
                                    "Archived"
                                  )
                                }
                                className="p-1 rounded text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-elevated)] hover:text-[var(--adm-text-primary)] cursor-pointer"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {thread.folder !== "trash" && (
                              <button
                                type="button"
                                title="Move to Trash"
                                aria-label="Move to Trash"
                                onClick={() =>
                                  void handleThreadPatch(
                                    [thread.id],
                                    { folder: "trash" },
                                    "Moved to Trash"
                                  )
                                }
                                className="p-1 rounded text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-elevated)] hover:text-[var(--adm-danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Row 2: Subject + Star */}
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className={`text-[13.5px] truncate ${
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
                          className="p-0.5 text-[var(--adm-text-muted)] hover:text-amber-500 cursor-pointer shrink-0"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              thread.is_starred
                                ? "fill-amber-400 text-amber-500"
                                : ""
                            }`}
                          />
                        </button>
                      </div>

                      {/* Row 3: Clean 1-line Snippet */}
                      {!isCompactDensity && (
                        <p className="text-[12.5px] text-[var(--adm-text-muted)] line-clamp-1">
                          {thread.snippet || "No preview text"}
                        </p>
                      )}

                      {/* Row 4: Accessible Mailbox Identity Badge + Labels */}
                      <div className="pt-1 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-1.5 py-0.5 adm-mono text-[11px] text-[var(--adm-text-secondary)]">
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                mbInfo?.accent_color || "#3b82f6",
                            }}
                          />
                          {thread.mailbox_address}
                        </span>
                        {(thread.labels || []).slice(0, 2).map((lbl) => (
                          <span
                            key={lbl}
                            className="rounded-md bg-[var(--adm-bg-hover)] px-1.5 py-0.5 text-[11px] text-[var(--adm-text-secondary)]"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Desktop Split-Column Drag Resizer (>=1024px Split Mode only) */}
        {!isFullWidthListMode && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize inbox list column"
            data-dragging={isDraggingSplit ? "true" : "false"}
            onMouseDown={handleStartSplitDrag}
            className="hidden lg:block mail-resizer"
          />
        )}

        {/* Pane 3: Unified Zero-Inner-Scrollbar Conversation Reader */}
        <section
          aria-label="Conversation reader"
          className={`${readerPaneVisibilityClass} flex-1 min-w-0 flex-col bg-[var(--adm-bg-canvas)]`}
        >
          {!selectedThreadId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] text-[var(--adm-accent)] mb-3">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="text-[16px] font-semibold">
                Select a conversation to read
              </h2>
              <p className="mt-1 max-w-md text-[13.5px] text-[var(--adm-text-secondary)] leading-relaxed">
                Read and dispatch SPF, RSA-2048 DKIM, and DMARC-authenticated
                correspondence across{" "}
                <span className="adm-mono">creator@</span>,{" "}
                <span className="adm-mono">support@</span>,{" "}
                <span className="adm-mono">dmca@</span>, and custom{" "}
                <span className="adm-mono">@vnrscans.com</span> mailboxes.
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
                  onClick={() => setShortcutsModalOpen(true)}
                  className="adm-btn adm-btn-secondary adm-btn-sm"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  <span>Keyboard Shortcuts (?)</span>
                </button>
              </div>
            </div>
          ) : detailLoading || !threadDetail ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--adm-accent)]" />
            </div>
          ) : (
            <>
              {/* Sticky Single-Row Conversation Action Toolbar (Gmail / Proton Mail style) */}
              <div className="min-h-[48px] shrink-0 flex items-center justify-between gap-2 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] px-3 sm:px-5 py-1.5">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  {/* Back to List: shown on Mobile/Tablet (<1024px) AND in Desktop Full-Width List Mode */}
                  <button
                    type="button"
                    data-testid="mail-back-to-list"
                    onClick={() => {
                      setSelectedThreadId(null);
                      setThreadDetail(null);
                    }}
                    aria-label="Back to thread list"
                    title="Back to list (Esc)"
                    className={`${
                      isFullWidthListMode ? "inline-flex" : "lg:hidden inline-flex"
                    } adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5 mr-1`}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span className="hidden sm:inline capitalize">
                      {activeFolder}
                    </span>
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
                      title="Archive (e)"
                      aria-label="Archive conversation"
                      className="adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span className="hidden xl:inline">Archive</span>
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
                      aria-label="Report Spam"
                      className="hidden sm:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {threadDetail.thread.folder === "trash" ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePermanentDelete([threadDetail.thread.id])
                      }
                      className="adm-btn adm-btn-danger adm-btn-sm h-8 px-2.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Delete Forever</span>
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
                      title="Move to Trash (#)"
                      aria-label="Move to Trash"
                      className="adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <span className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[var(--adm-border-subtle)]" />

                  <button
                    type="button"
                    onClick={() =>
                      void handleThreadPatch(
                        [threadDetail.thread.id],
                        { isUnread: true },
                        "Marked as unread"
                      )
                    }
                    title="Mark as unread (u)"
                    aria-label="Mark as unread"
                    className="adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5"
                  >
                    <MailOpen className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleThreadPatch([threadDetail.thread.id], {
                        isStarred: !threadDetail.thread.is_starred,
                      })
                    }
                    title="Star conversation (s)"
                    aria-label="Toggle star"
                    className="adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        threadDetail.thread.is_starred
                          ? "fill-amber-400 text-amber-500"
                          : ""
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleBlockSender(
                        threadDetail.thread.participant_email
                      )
                    }
                    title={`Block ${threadDetail.thread.participant_email} at SMTP edge`}
                    aria-label="Block sender"
                    className="hidden sm:inline-flex adm-btn adm-btn-secondary adm-btn-sm h-8 px-2.5 text-[var(--adm-warning)]"
                  >
                    <Ban className="h-3.5 w-3.5" />
                  </button>

                  {/* Mobile Secondary Thread Actions Overflow (<640px — keeps 320px/390px toolbar uncluttered!) */}
                  <div className="relative sm:hidden">
                    <button
                      type="button"
                      aria-label="More thread actions"
                      onClick={() => setMobileReaderActionsOpen((v) => !v)}
                      className="adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                    {mobileReaderActionsOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setMobileReaderActionsOpen(false)}
                        />
                        <div className="absolute left-0 top-10 z-50 w-48 rounded-xl border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] p-1.5 shadow-xl text-[13px]">
                          {threadDetail.thread.folder !== "spam" && (
                            <button
                              type="button"
                              onClick={() => {
                                setMobileReaderActionsOpen(false);
                                void handleThreadPatch(
                                  [threadDetail.thread.id],
                                  { folder: "spam" },
                                  "Moved to Spam"
                                );
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--adm-bg-hover)]"
                            >
                              <ShieldAlert className="h-4 w-4" />
                              <span>Report Spam</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setMobileReaderActionsOpen(false);
                              void handleBlockSender(
                                threadDetail.thread.participant_email
                              );
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--adm-warning)] hover:bg-[var(--adm-bg-hover)]"
                          >
                            <Ban className="h-4 w-4" />
                            <span>Block Sender</span>
                          </button>
                          {threadDetail.messages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setMobileReaderActionsOpen(false);
                                toggleAllMessagesExpanded();
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--adm-bg-hover)]"
                            >
                              <ChevronUp className="h-4 w-4" />
                              <span>
                                {allMessagesExpanded
                                  ? "Collapse older"
                                  : "Expand all"}
                              </span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Right Controls: Expand/Collapse All + Width Toggle + Prev/Next Thread Stepper */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {threadDetail.messages.length > 1 && (
                    <button
                      type="button"
                      onClick={toggleAllMessagesExpanded}
                      className="hidden sm:inline-flex adm-btn adm-btn-ghost adm-btn-sm h-8 px-2 text-[12px]"
                    >
                      {allMessagesExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Collapse all</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>Expand all</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={toggleReaderFullWidth}
                    title={
                      readerFullWidth
                        ? "Use comfortable centered reading width"
                        : "Expand messages to full pane width"
                    }
                    aria-label="Toggle reading width"
                    className="hidden xl:inline-flex adm-btn adm-btn-ghost adm-btn-sm h-8 w-8 p-0"
                  >
                    {readerFullWidth ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {threads.length > 1 && currentThreadIndex >= 0 && (
                    <div className="flex items-center gap-1 pl-1">
                      <span className="hidden md:inline adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums mr-0.5">
                        {currentThreadIndex + 1} of {threads.length}
                      </span>
                      <button
                        type="button"
                        disabled={currentThreadIndex <= 0}
                        onClick={() => stepConversation(-1)}
                        aria-label="Previous conversation"
                        title="Newer conversation (k)"
                        className="adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={currentThreadIndex >= threads.length - 1}
                        onClick={() => stepConversation(1)}
                        aria-label="Next conversation"
                        title="Older conversation (j)"
                        className="adm-btn adm-btn-secondary adm-btn-sm h-8 w-8 p-0"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Unified Conversation Scroll Area (ZERO inner scrollbars on messages!) */}
              <div
                ref={readerScrollRef}
                data-testid="mail-reader-scroll"
                className="flex-1 overflow-y-auto mail-scrollbar px-3 py-4 sm:px-6 sm:py-5"
              >
                <div
                  className={`${
                    readerFullWidth ? "max-w-none" : "max-w-[920px]"
                  } mx-auto space-y-4 pb-8`}
                >
                  {/* Full Wrapping Conversation Subject & Metadata Header */}
                  <div className="space-y-2 px-1">
                    <h1 className="text-[18px] sm:text-[21px] font-semibold leading-snug tracking-tight text-[var(--adm-text-primary)] break-words">
                      {threadDetail.thread.subject}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="adm-badge capitalize">
                        {threadDetail.thread.folder}
                      </span>
                      <span className="adm-badge adm-badge-accent adm-mono">
                        {threadDetail.thread.mailbox_address}
                      </span>
                      <span className="adm-badge adm-mono">
                        {threadDetail.messages.length}{" "}
                        {threadDetail.messages.length === 1
                          ? "message"
                          : "messages"}
                      </span>
                      {threadDetail.thread.security_verdict === "verified" && (
                        <span className="adm-badge adm-badge-success">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Authenticated</span>
                        </span>
                      )}
                      {threadDetail.thread.security_verdict === "spoof_risk" && (
                        <span className="adm-badge adm-badge-danger">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>SPF/DMARC Warning</span>
                        </span>
                      )}
                      {(threadDetail.thread.labels || []).map((lbl) => (
                        <span key={lbl} className="adm-badge">
                          {lbl}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Messages Stack */}
                  <div className="space-y-3">
                    {threadDetail.messages.map((msg) => {
                      const isCollapsed = Boolean(collapsedMsgs[msg.id]);
                      const detailsOpen = Boolean(detailsOpenByMsg[msg.id]);
                      const allowImages = Boolean(allowedImagesByMsg[msg.id]);
                      const showRaw = Boolean(rawHeadersByMsg[msg.id]);
                      const forcePlain = Boolean(plainModeByMsg[msg.id]);
                      const forceLightPaper = Boolean(paperLightByMsg[msg.id]);
                      const renderEmailDark = isDark && !forceLightPaper;

                      const hasHtml = Boolean(
                        msg.html_body && msg.html_body.trim().length > 0
                      );
                      const sandbox = hasHtml
                        ? buildSandboxedEmailDocument({
                            rawHtml: msg.html_body,
                            allowRemoteImages: allowImages,
                            renderDark: renderEmailDark,
                            frameId: `preview-${msg.id}`,
                          })
                        : {
                            srcDoc: "",
                            blockedRemoteAssets: 0,
                            hasLegacyLightMarkup: false,
                          };

                      const senderLabel = msg.from_name || msg.from_address;
                      const avatarColors = getAvatarPalette(
                        msg.from_address,
                        isDark
                      );
                      const initials = getSenderInitials(
                        msg.from_name,
                        msg.from_address
                      );

                      const authPassed =
                        (msg.spf_result === "pass" ||
                          msg.spf_result === "web_form" ||
                          msg.dkim_result === "pass" ||
                          msg.dmarc_result === "pass") &&
                        msg.spf_result !== "fail" &&
                        msg.dmarc_result !== "fail";

                      const authFailed =
                        msg.spf_result === "fail" ||
                        msg.dkim_result === "fail" ||
                        msg.dmarc_result === "fail";

                      // Collapsed 1-Line Message Card (for older messages in multi-message threads)
                      if (isCollapsed) {
                        const previewText = (msg.text_body || "")
                          .replace(/\s+/g, " ")
                          .trim()
                          .slice(0, 140);
                        return (
                          <article
                            key={msg.id}
                            onClick={() =>
                              setCollapsedMsgs((p) => ({
                                ...p,
                                [msg.id]: false,
                              }))
                            }
                            className="adm-card flex items-center justify-between gap-3 px-4 py-3 cursor-pointer hover:border-[var(--adm-border-default)] transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                style={avatarColors}
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11.5px] font-bold"
                              >
                                {initials}
                              </span>
                              <span className="text-[13.5px] font-semibold text-[var(--adm-text-primary)] shrink-0 max-w-[160px] truncate">
                                {senderLabel}
                              </span>
                              <span className="text-[13px] text-[var(--adm-text-muted)] truncate min-w-0">
                                {previewText || "(HTML message — click to expand)"}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {msg.attachments?.length > 0 && (
                                <Paperclip className="h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
                              )}
                              <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums">
                                {formatCompactMailDate(msg.created_at)}
                              </span>
                              <ChevronDown className="h-4 w-4 text-[var(--adm-text-muted)]" />
                            </div>
                          </article>
                        );
                      }

                      // Expanded Full Message Card
                      return (
                        <article
                          key={msg.id}
                          data-testid={`mail-message-card-${msg.id}`}
                          className="adm-card overflow-hidden border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)]"
                        >
                          {/* Clean 2-Line Message Header (Proton Mail / Gmail inspired) */}
                          <div className="border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]/45 px-3.5 sm:px-4 py-3">
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <span
                                  style={avatarColors}
                                  className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold"
                                >
                                  {initials}
                                </span>

                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="text-[14px] font-semibold text-[var(--adm-text-primary)] truncate">
                                      {senderLabel}
                                    </span>
                                    <span className="hidden sm:inline adm-mono text-[12px] text-[var(--adm-text-muted)] truncate">
                                      &lt;{msg.from_address}&gt;
                                    </span>
                                    <span
                                      className={`adm-badge adm-mono text-[10.5px] py-0 px-2 ${
                                        msg.direction === "outbound"
                                          ? "adm-badge-info"
                                          : ""
                                      }`}
                                    >
                                      {msg.direction === "outbound"
                                        ? "Sent"
                                        : "Inbound"}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--adm-text-secondary)]">
                                    <span className="truncate max-w-[260px] sm:max-w-md">
                                      to{" "}
                                      <span className="adm-mono">
                                        {(msg.to_addresses || [])
                                          .map((t) => t.email)
                                          .join(", ") ||
                                          threadDetail.thread.mailbox_address}
                                      </span>
                                    </span>

                                    {authFailed ? (
                                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--adm-danger)]">
                                        <ShieldAlert className="h-3 w-3" />
                                        <span>Auth failed</span>
                                      </span>
                                    ) : authPassed ? (
                                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--adm-success)]">
                                        <ShieldCheck className="h-3 w-3" />
                                        <span>Verified</span>
                                      </span>
                                    ) : null}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDetailsOpenByMsg((p) => ({
                                          ...p,
                                          [msg.id]: !detailsOpen,
                                        }))
                                      }
                                      aria-expanded={detailsOpen}
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--adm-text-muted)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] cursor-pointer"
                                    >
                                      <span>Details</span>
                                      {detailsOpen ? (
                                        <ChevronUp className="h-3 w-3" />
                                      ) : (
                                        <ChevronDown className="h-3 w-3" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Right Timestamp + Message Quick Actions */}
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  title={formatUserDateTime(msg.created_at)}
                                  className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] tabular-nums mr-1"
                                >
                                  <span className="hidden md:inline">
                                    {formatMessageHeaderDate(msg.created_at)}
                                  </span>
                                  <span className="md:hidden">
                                    {formatCompactMailDate(msg.created_at)}
                                  </span>
                                </span>

                                {/* Dark Mode Paper Toggle (Proton Mail / Apple Mail feature for complex HTML emails) */}
                                {hasHtml && isDark && !forcePlain && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPaperLightByMsg((p) => ({
                                        ...p,
                                        [msg.id]: !forceLightPaper,
                                      }))
                                    }
                                    title={
                                      forceLightPaper
                                        ? "Switch email body back to Dark theme"
                                        : "View email on original White paper"
                                    }
                                    aria-label="Toggle email paper theme"
                                    className="adm-btn adm-btn-ghost adm-btn-sm h-7 w-7 p-0"
                                  >
                                    {forceLightPaper ? (
                                      <Moon className="h-3.5 w-3.5" />
                                    ) : (
                                      <Sun className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => openInlineReply("reply", msg)}
                                  title="Reply to this message"
                                  aria-label="Reply to message"
                                  className="adm-btn adm-btn-ghost adm-btn-sm h-7 w-7 p-0"
                                >
                                  <Reply className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openForwardComposer(msg)}
                                  title="Forward this message"
                                  aria-label="Forward message"
                                  className="hidden sm:inline-flex adm-btn adm-btn-ghost adm-btn-sm h-7 w-7 p-0"
                                >
                                  <Forward className="h-3.5 w-3.5" />
                                </button>

                                {threadDetail.messages.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedMsgs((p) => ({
                                        ...p,
                                        [msg.id]: true,
                                      }))
                                    }
                                    title="Collapse message"
                                    aria-label="Collapse message"
                                    className="adm-btn adm-btn-ghost adm-btn-sm h-7 w-7 p-0"
                                  >
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Expandable Cryptographic & Envelope Details Panel */}
                            {detailsOpen && (
                              <div className="mt-3 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] p-3 text-[12px] space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-[88px_1fr] gap-y-1 gap-x-3">
                                  <span className="text-[var(--adm-text-muted)]">
                                    From
                                  </span>
                                  <span className="adm-mono break-all">
                                    {msg.from_name
                                      ? `${msg.from_name} <${msg.from_address}>`
                                      : msg.from_address}
                                  </span>

                                  <span className="text-[var(--adm-text-muted)]">
                                    To
                                  </span>
                                  <span className="adm-mono break-all">
                                    {(msg.to_addresses || [])
                                      .map((t) => t.email)
                                      .join(", ") ||
                                      threadDetail.thread.mailbox_address}
                                  </span>

                                  {msg.cc_addresses?.length > 0 && (
                                    <>
                                      <span className="text-[var(--adm-text-muted)]">
                                        Cc
                                      </span>
                                      <span className="adm-mono break-all">
                                        {msg.cc_addresses
                                          .map((c) => c.email)
                                          .join(", ")}
                                      </span>
                                    </>
                                  )}

                                  {msg.reply_to && (
                                    <>
                                      <span className="text-[var(--adm-text-muted)]">
                                        Reply-To
                                      </span>
                                      <span className="adm-mono break-all">
                                        {msg.reply_to}
                                      </span>
                                    </>
                                  )}

                                  <span className="text-[var(--adm-text-muted)]">
                                    Date
                                  </span>
                                  <span className="adm-mono">
                                    {formatUserDateTime(msg.created_at)} ·{" "}
                                    {formatBytes(msg.size_bytes)}
                                  </span>

                                  <span className="text-[var(--adm-text-muted)]">
                                    Security
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {msg.spf_result && (
                                      <span
                                        className={`adm-badge adm-mono text-[10.5px] ${
                                          msg.spf_result === "pass" ||
                                          msg.spf_result === "web_form"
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
                                          msg.dkim_result === "pass" ||
                                          msg.dkim_result === "web_form"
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
                                          msg.dmarc_result === "pass" ||
                                          msg.dmarc_result === "web_form"
                                            ? "adm-badge-success"
                                            : msg.dmarc_result === "fail"
                                              ? "adm-badge-danger"
                                              : ""
                                        }`}
                                      >
                                        DMARC:{msg.dmarc_result.toUpperCase()}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--adm-border-subtle)] pt-2">
                                  {hasHtml && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPlainModeByMsg((p) => ({
                                          ...p,
                                          [msg.id]: !forcePlain,
                                        }))
                                      }
                                      className="adm-btn adm-btn-secondary adm-btn-sm h-7 text-[11.5px]"
                                    >
                                      {forcePlain
                                        ? "Show Rich HTML"
                                        : "Show Plain Text"}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRawHeadersByMsg((p) => ({
                                        ...p,
                                        [msg.id]: !showRaw,
                                      }))
                                    }
                                    className="adm-btn adm-btn-secondary adm-btn-sm h-7 text-[11.5px]"
                                  >
                                    <Code2 className="h-3.5 w-3.5" />
                                    <span>
                                      {showRaw
                                        ? "Hide RFC 5322 Headers"
                                        : "Inspect RFC 5322 Headers"}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* High-Contrast WCAG AAA Privacy Shield Banner (Fixed Light & Dark contrast!) */}
                          {hasHtml &&
                            !forcePlain &&
                            sandbox.blockedRemoteAssets > 0 &&
                            !allowImages && (
                              <div
                                data-testid={`mail-privacy-banner-${msg.id}`}
                                className="mail-banner-warning flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[12.5px]"
                              >
                                <span className="flex items-center gap-2 font-medium">
                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    Privacy Shield blocked{" "}
                                    {sandbox.blockedRemoteAssets} external{" "}
                                    {sandbox.blockedRemoteAssets === 1
                                      ? "image"
                                      : "images"}{" "}
                                    / tracking pixels.
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAllowedImagesByMsg((p) => ({
                                      ...p,
                                      [msg.id]: true,
                                    }))
                                  }
                                  className="rounded-md border border-current/30 px-2.5 py-0.5 text-[12px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                                >
                                  Load external images
                                </button>
                              </div>
                            )}

                          {/* Raw RFC 5322 Headers Inspector */}
                          {showRaw && (
                            <div className="border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-canvas)] p-3.5 adm-mono text-[11.5px] text-[var(--adm-text-secondary)] space-y-1 overflow-x-auto">
                              {msg.rfc_message_id && (
                                <div>Message-ID: {msg.rfc_message_id}</div>
                              )}
                              {msg.provider_message_id && (
                                <div>
                                  Cloudflare-Delivery-ID:{" "}
                                  {msg.provider_message_id}
                                </div>
                              )}
                              <div>Size: {formatBytes(msg.size_bytes)}</div>
                              {Object.entries(msg.raw_headers || {}).map(
                                ([k, v]) => (
                                  <div key={k}>
                                    <span className="text-[var(--adm-text-muted)]">
                                      {k}:
                                    </span>{" "}
                                    {v}
                                  </div>
                                )
                              )}
                            </div>
                          )}

                          {/* Message Body: Auto-Sizing Zero-Scrollbar Sandboxed Iframe OR Clean Pre-Wrap Text */}
                          {hasHtml && !forcePlain ? (
                            <SandboxedEmailFrame
                              messageId={msg.id}
                              rawHtml={msg.html_body}
                              allowRemoteImages={allowImages}
                              renderDark={renderEmailDark}
                            />
                          ) : (
                            <div className="px-4 sm:px-5 py-4 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--adm-text-primary)] break-words">
                              {msg.text_body || "(empty body)"}
                            </div>
                          )}

                          {/* Attachments Footer */}
                          {Array.isArray(msg.attachments) &&
                            msg.attachments.length > 0 && (
                              <div className="border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]/40 px-4 py-2.5 flex flex-wrap items-center gap-2">
                                {msg.attachments.map((att, idx) => (
                                  <button
                                    key={`${att.storageKey}-${idx}`}
                                    type="button"
                                    onClick={() =>
                                      void handleDownloadAttachment(att)
                                    }
                                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] px-2.5 py-1.5 text-[12px] hover:border-[var(--adm-accent)] transition-colors cursor-pointer"
                                  >
                                    <Paperclip className="h-3.5 w-3.5 text-[var(--adm-accent)] shrink-0" />
                                    <span className="font-medium truncate max-w-[180px]">
                                      {att.filename}
                                    </span>
                                    <span className="adm-mono text-[11px] text-[var(--adm-text-muted)]">
                                      {formatBytes(att.size)}
                                    </span>
                                    <Download className="h-3.5 w-3.5 text-[var(--adm-text-muted)] shrink-0" />
                                  </button>
                                ))}
                              </div>
                            )}
                        </article>
                      );
                    })}
                  </div>

                  {/* Gmail / Superhuman Thread Reply Bar -> Expandable Inline Reply Composer */}
                  {!inlineReplyOpen ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        data-testid="mail-inline-reply-trigger"
                        onClick={() => openInlineReply("reply")}
                        className="adm-btn adm-btn-secondary h-9 px-4 rounded-xl"
                      >
                        <Reply className="h-4 w-4" />
                        <span>Reply</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openInlineReply("replyAll")}
                        className="adm-btn adm-btn-secondary h-9 px-4 rounded-xl"
                      >
                        <ReplyAll className="h-4 w-4" />
                        <span>Reply All</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openForwardComposer()}
                        className="adm-btn adm-btn-secondary h-9 px-4 rounded-xl"
                      >
                        <Forward className="h-4 w-4" />
                        <span>Forward</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      data-testid="mail-inline-reply-box"
                      onKeyDown={(e) => {
                        if (
                          (e.ctrlKey || e.metaKey) &&
                          e.key === "Enter" &&
                          !quickReplySending &&
                          quickReplyBody.trim()
                        ) {
                          e.preventDefault();
                          void handleQuickReply();
                        }
                      }}
                      className="adm-card p-3.5 sm:p-4 border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] space-y-3"
                    >
                      {/* Unclipped Header Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--adm-text-secondary)]">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <Reply className="h-3.5 w-3.5 text-[var(--adm-accent)] shrink-0" />
                          <span>Reply as</span>
                          <strong className="adm-mono text-[var(--adm-text-primary)]">
                            {threadDetail.thread.mailbox_address}
                          </strong>
                          <span>to</span>
                          <span className="adm-mono text-[var(--adm-text-primary)] truncate max-w-[240px]">
                            {inlineReplyTo ||
                              threadDetail.thread.participant_email}
                          </span>
                          {inlineReplyCc && (
                            <span className="adm-mono text-[11.5px] text-[var(--adm-text-muted)]">
                              (Cc: {inlineReplyCc})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                              className="adm-input adm-select h-9 w-auto min-w-[156px] px-2.5 text-[12.5px]"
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
                            onClick={() => {
                              setInlineReplyOpen(false);
                              openFreshComposer({
                                from: threadDetail.thread.mailbox_address,
                                to:
                                  inlineReplyTo ||
                                  threadDetail.thread.participant_email,
                                cc: inlineReplyCc,
                                subject: /^re:/i.test(
                                  threadDetail.thread.subject
                                )
                                  ? threadDetail.thread.subject
                                  : `Re: ${threadDetail.thread.subject}`,
                                body: quickReplyBody,
                                threadId: threadDetail.thread.id,
                              });
                            }}
                            title="Open in docked full composer"
                            className="adm-btn adm-btn-secondary adm-btn-sm h-9 whitespace-nowrap"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>Pop out</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setInlineReplyOpen(false)}
                            aria-label="Close inline reply"
                            title="Close reply"
                            className="adm-btn adm-btn-ghost adm-btn-sm h-9 w-9 p-0"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        ref={quickReplyRef}
                        rows={5}
                        value={quickReplyBody}
                        onChange={(e) => setQuickReplyBody(e.target.value)}
                        placeholder="Write your reply… (SPF & RSA-2048 DKIM signed automatically · Ctrl+Enter to send)"
                        className="adm-input w-full p-3 text-[14px] leading-relaxed"
                      />

                      {quickReplyAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {quickReplyAttachments.map((att, idx) => (
                            <span
                              key={`${att.filename}-${idx}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-2.5 py-1 text-[12px]"
                            >
                              <Paperclip className="h-3 w-3 text-[var(--adm-accent)]" />
                              <span className="truncate max-w-[160px]">
                                {att.filename}
                              </span>
                              <span className="adm-mono text-[10.5px] text-[var(--adm-text-muted)]">
                                ({formatBytes(att.size)})
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${att.filename}`}
                                onClick={() =>
                                  setQuickReplyAttachments((p) =>
                                    p.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-[var(--adm-text-muted)] hover:text-[var(--adm-danger)] cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="adm-btn adm-btn-secondary adm-btn-sm h-9 cursor-pointer">
                          <Paperclip className="h-3.5 w-3.5" />
                          <span>Attach</span>
                          <input
                            type="file"
                            multiple
                            onChange={(e) => void handleQuickReplyAttach(e)}
                            className="hidden"
                          />
                        </label>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setInlineReplyOpen(false);
                              setQuickReplyBody("");
                              setQuickReplyAttachments([]);
                            }}
                            className="adm-btn adm-btn-ghost adm-btn-sm h-9"
                          >
                            Discard
                          </button>
                          <button
                            type="button"
                            disabled={
                              quickReplySending || !quickReplyBody.trim()
                            }
                            onClick={() => void handleQuickReply()}
                            className="adm-btn adm-btn-primary adm-btn-sm h-9 px-4"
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
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* ─── Mobile Floating Compose FAB (Gmail / Proton Mobile Standard) ─── */}
      {!composerOpen && !selectedThreadId && (
        <button
          type="button"
          onClick={() => openFreshComposer()}
          aria-label="Compose email"
          className="md:hidden fixed bottom-5 right-4 z-30 adm-btn adm-btn-primary h-12 px-4 rounded-2xl shadow-xl text-[14px] font-semibold"
        >
          <MailPlus className="h-4.5 w-4.5" />
          <span>Compose</span>
        </button>
      )}

      {/* ─── Gmail-Style Docked Floating Composer (Desktop) / Full Sheet (Mobile) ─── */}
      <MailComposer
        open={composerOpen}
        dockMode={composerDockMode}
        onChangeDockMode={setComposerDockMode}
        onClose={() => setComposerOpen(false)}
        mailboxes={overview?.mailboxes || []}
        templates={overview?.templates || []}
        compFrom={compFrom}
        setCompFrom={setCompFrom}
        compTo={compTo}
        setCompTo={setCompTo}
        compCc={compCc}
        setCompCc={setCompCc}
        compBcc={compBcc}
        setCompBcc={setCompBcc}
        compReplyTo={compReplyTo}
        setCompReplyTo={setCompReplyTo}
        showCcBcc={showCcBcc}
        setShowCcBcc={setShowCcBcc}
        compSubject={compSubject}
        setCompSubject={setCompSubject}
        compBody={compBody}
        setCompBody={setCompBody}
        compAppendSig={compAppendSig}
        setCompAppendSig={setCompAppendSig}
        compAttachments={compAttachments}
        setCompAttachments={setCompAttachments}
        onFileAttach={handleFileAttach}
        compSending={compSending}
        onSendOrDraft={handleSendOrDraft}
      />

      {/* ─── Create / Configure @vnrscans.com Mailbox Modal ─── */}
      {mailboxModal.open && (
        <MailboxConfigModal
          editing={mailboxModal.editing}
          onClose={() => setMailboxModal({ open: false, editing: null })}
          onSaved={async () => {
            setMailboxModal({ open: false, editing: null });
            await loadOverview({ skipHealth: true });
          }}
        />
      )}

      {/* ─── Security, DNS Deliverability & Blocklist Modal ─── */}
      {securityModalOpen && overview && (
        <SecurityAndDeliverabilityModal
          overview={overview}
          onClose={() => setSecurityModalOpen(false)}
          onRefresh={() => loadOverview({ forceHealth: true })}
        />
      )}

      {/* ─── Keyboard Shortcuts Modal (`?`) ─── */}
      {shortcutsModalOpen && (
        <KeyboardShortcutsModal onClose={() => setShortcutsModalOpen(false)} />
      )}
    </div>
  );
}
