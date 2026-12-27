"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  FileText,
  Loader2,
  MailPlus,
  Maximize2,
  Minimize2,
  Minus,
  Paperclip,
  Send,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { SenderAvatar } from "./SenderAvatar";
import {
  formatBytes,
  type ComposerDockMode,
  type ComposerDraftAttachment,
  type DomainMailbox,
  type MailTemplate,
} from "./types";

export interface MailComposerProps {
  open: boolean;
  dockMode: ComposerDockMode;
  onChangeDockMode: (mode: ComposerDockMode) => void;
  onClose: () => void;
  onDiscardDraft?: () => void;
  draftStatusText?: string | null;
  isDark?: boolean;
  recentContacts?: Array<{ email: string; name: string | null }>;
  mailboxes: DomainMailbox[];
  templates: MailTemplate[];
  compFrom: string;
  setCompFrom: (v: string) => void;
  compTo: string;
  setCompTo: (v: string) => void;
  compCc: string;
  setCompCc: (v: string) => void;
  compBcc: string;
  setCompBcc: (v: string) => void;
  compReplyTo: string;
  setCompReplyTo: (v: string) => void;
  showCcBcc: boolean;
  setShowCcBcc: React.Dispatch<React.SetStateAction<boolean>>;
  compSubject: string;
  setCompSubject: (v: string) => void;
  compBody: string;
  setCompBody: (v: string) => void;
  compAppendSig: boolean;
  setCompAppendSig: (v: boolean) => void;
  compAttachments: ComposerDraftAttachment[];
  setCompAttachments: React.Dispatch<React.SetStateAction<ComposerDraftAttachment[]>>;
  onFileAttach: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onFilesDropOrPaste?: (files: File[]) => Promise<void>;
  compSending: boolean;
  onSendOrDraft: (saveAsDraft: boolean) => Promise<void>;
}

export function MailComposer({
  open,
  dockMode,
  onChangeDockMode,
  onClose,
  onDiscardDraft,
  draftStatusText,
  isDark = true,
  recentContacts = [],
  mailboxes,
  templates,
  compFrom,
  setCompFrom,
  compTo,
  setCompTo,
  compCc,
  setCompCc,
  compBcc,
  setCompBcc,
  compReplyTo,
  setCompReplyTo,
  showCcBcc,
  setShowCcBcc,
  compSubject,
  setCompSubject,
  compBody,
  setCompBody,
  compAppendSig,
  setCompAppendSig,
  compAttachments,
  setCompAttachments,
  onFileAttach,
  onFilesDropOrPaste,
  compSending,
  onSendOrDraft,
}: MailComposerProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [toFocused, setToFocused] = useState(false);

  const activeMailboxes = mailboxes.filter((m) => m.is_active);

  // Build contact autocomplete suggestions based on the last comma-separated token in `To`
  const toSuggestions = useMemo(() => {
    if (!toFocused) return [];
    const parts = compTo.split(",");
    const lastToken = (parts[parts.length - 1] || "").trim().toLowerCase();
    const alreadyUsed = new Set(
      parts
        .slice(0, -1)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    const pool = [
      ...recentContacts,
      ...mailboxes.map((m) => ({ email: m.address, name: m.display_name })),
    ];
    const seen = new Set<string>();
    const matches: Array<{ email: string; name: string | null }> = [];
    for (const c of pool) {
      const em = c.email.toLowerCase();
      if (seen.has(em) || alreadyUsed.has(em)) continue;
      seen.add(em);
      if (
        !lastToken ||
        em.includes(lastToken) ||
        (c.name && c.name.toLowerCase().includes(lastToken))
      ) {
        if (em !== lastToken) matches.push(c);
      }
      if (matches.length >= 5) break;
    }
    return matches;
  }, [compTo, mailboxes, recentContacts, toFocused]);

  const applyToSuggestion = (contact: { email: string; name: string | null }) => {
    const parts = compTo
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const rawEndsWithComma = /,\s*$/.test(compTo);
    if (!rawEndsWithComma && parts.length > 0) {
      parts[parts.length - 1] = contact.email;
    } else {
      parts.push(contact.email);
    }
    setCompTo(`${parts.join(", ")}, `);
  };

  if (!open) return null;

  // Desktop Minimized Pill (Gmail bottom-right minimized draft bar)
  if (dockMode === "minimized") {
    return (
      <div
        role="region"
        aria-label="Minimized email draft"
        className="fixed bottom-0 right-4 z-50 w-[300px] max-w-[calc(100vw-2rem)] rounded-t-xl border border-b-0 border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => onChangeDockMode("docked")}
            className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
          >
            <MailPlus className="h-4 w-4 text-[var(--adm-accent)] shrink-0" />
            <span className="truncate text-[13px] font-semibold text-[var(--adm-text-primary)]">
              {compSubject.trim() || "New Message"}
            </span>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onChangeDockMode("docked")}
              aria-label="Restore composer"
              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close composer"
              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isMaximized = dockMode === "maximized";

  const formContent = (
    <div
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !compSending) {
          e.preventDefault();
          void onSendOrDraft(false);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={(e) => {
        setIsDragOver(false);
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length > 0 && onFilesDropOrPaste) {
          e.preventDefault();
          void onFilesDropOrPaste(files);
        }
      }}
      className={
        isMaximized
          ? "relative adm-card w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl"
          : "relative w-full h-[100dvh] md:h-auto md:max-h-[min(650px,85vh)] md:w-[536px] lg:w-[568px] md:rounded-t-xl flex flex-col overflow-hidden border border-[var(--adm-border-default)] bg-[var(--adm-bg-surface)] shadow-2xl"
      }
    >
      {isDragOver && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[var(--adm-bg-surface)]/92 border-2 border-dashed border-[var(--adm-accent)]">
          <UploadCloud className="h-8 w-8 text-[var(--adm-accent)]" />
          <span className="text-[14px] font-semibold text-[var(--adm-text-primary)]">
            Drop files here to attach
          </span>
        </div>
      )}
      {/* Composer Title Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3.5 py-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MailPlus className="h-4 w-4 text-[var(--adm-accent)] shrink-0" />
          <h2 className="text-[14px] font-semibold truncate">
            {compSubject.trim() || "New Message"}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Desktop Dock Controls (Gmail-style minimize & pop-out center modal) */}
          <button
            type="button"
            onClick={() => onChangeDockMode("minimized")}
            aria-label="Minimize composer"
            title="Minimize draft"
            className="hidden md:inline-flex adm-btn adm-btn-ghost adm-btn-sm px-1.5"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDockMode(isMaximized ? "docked" : "maximized")}
            aria-label={isMaximized ? "Dock composer" : "Expand composer"}
            title={isMaximized ? "Dock to corner" : "Full-size view"}
            className="hidden md:inline-flex adm-btn adm-btn-ghost adm-btn-sm px-1.5"
          >
            {isMaximized ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            title="Close"
            className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Compact Gmail-Style Header Fields */}
      <div className="flex-1 min-h-0 overflow-y-auto mail-scrollbar flex flex-col">
        <div className="divide-y divide-[var(--adm-border-subtle)] border-b border-[var(--adm-border-subtle)] px-3.5 text-[13px]">
          {/* From + Optional Template Row */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 py-2">
            <span className="text-[12.5px] font-medium text-[var(--adm-text-muted)] w-12 shrink-0">
              From
            </span>
            <select
              data-testid="composer-from-select"
              value={compFrom}
              onChange={(e) => setCompFrom(e.target.value)}
              className="adm-input adm-select h-9 flex-1 min-w-0 px-2.5 text-[12.5px] adm-mono"
            >
              {activeMailboxes.map((mb) => (
                <option key={mb.id} value={mb.address}>
                  {mb.display_name} &lt;{mb.address}&gt;
                </option>
              ))}
            </select>

            {templates.length > 0 && (
              <select
                aria-label="Insert template"
                defaultValue=""
                onChange={(e) => {
                  const tpl = templates.find((t) => t.id === e.target.value);
                  if (tpl) {
                    if (tpl.default_mailbox) setCompFrom(tpl.default_mailbox);
                    if (!compSubject) setCompSubject(tpl.subject_template);
                    setCompBody(tpl.body_text);
                  }
                  e.target.value = "";
                }}
                className="adm-input adm-select h-9 w-full sm:w-[168px] px-2.5 text-[12.5px]"
              >
                <option value="">Insert template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* To + CC/BCC Toggle + Contact Autocomplete */}
          <div className="relative flex items-center gap-2 py-1.5">
            <label
              htmlFor="mail-comp-to"
              className="text-[12.5px] font-medium text-[var(--adm-text-muted)] w-12 shrink-0"
            >
              To
            </label>
            <input
              id="mail-comp-to"
              type="text"
              autoComplete="off"
              data-testid="composer-to-input"
              value={compTo}
              onFocus={() => setToFocused(true)}
              onBlur={() => setTimeout(() => setToFocused(false), 160)}
              onChange={(e) => setCompTo(e.target.value)}
              placeholder="recipient@example.com (comma-separated for multiple)"
              className="h-8 flex-1 min-w-0 bg-transparent text-[13px] adm-mono text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowCcBcc((v) => !v)}
              className="rounded px-2 py-1 text-[12px] font-medium text-[var(--adm-text-secondary)] hover:bg-[var(--adm-bg-hover)] hover:text-[var(--adm-text-primary)] cursor-pointer shrink-0"
            >
              {showCcBcc ? "Hide Cc/Bcc" : "Cc / Bcc"}
            </button>

            {toSuggestions.length > 0 && (
              <div className="absolute left-12 right-2 top-full z-30 mt-0.5 rounded-xl border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] p-1 shadow-xl">
                {toSuggestions.map((contact) => (
                  <button
                    key={contact.email}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyToSuggestion(contact);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--adm-bg-hover)] cursor-pointer"
                  >
                    <SenderAvatar
                      name={contact.name}
                      email={contact.email}
                      isDark={isDark}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      {contact.name && (
                        <div className="truncate text-[12.5px] font-semibold text-[var(--adm-text-primary)]">
                          {contact.name}
                        </div>
                      )}
                      <div className="truncate adm-mono text-[11.5px] text-[var(--adm-text-muted)]">
                        {contact.email}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {showCcBcc && (
            <>
              <div className="flex items-center gap-2 py-1.5">
                <span className="text-[12.5px] font-medium text-[var(--adm-text-muted)] w-12 shrink-0">
                  Cc
                </span>
                <input
                  type="text"
                  value={compCc}
                  onChange={(e) => setCompCc(e.target.value)}
                  placeholder="cc@example.com"
                  className="h-8 flex-1 min-w-0 bg-transparent text-[12.5px] adm-mono text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 py-1.5">
                <span className="text-[12.5px] font-medium text-[var(--adm-text-muted)] w-12 shrink-0">
                  Bcc
                </span>
                <input
                  type="text"
                  value={compBcc}
                  onChange={(e) => setCompBcc(e.target.value)}
                  placeholder="bcc@example.com"
                  className="h-8 flex-1 min-w-0 bg-transparent text-[12.5px] adm-mono text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 py-1.5">
                <span className="text-[12.5px] font-medium text-[var(--adm-text-muted)] w-12 shrink-0">
                  Reply
                </span>
                <input
                  type="email"
                  value={compReplyTo}
                  onChange={(e) => setCompReplyTo(e.target.value)}
                  placeholder="Optional Reply-To address"
                  className="h-8 flex-1 min-w-0 bg-transparent text-[12.5px] adm-mono text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
                />
              </div>
            </>
          )}

          {/* Subject */}
          <div className="flex items-center gap-2 py-1.5">
            <label
              htmlFor="mail-comp-subject"
              className="text-[12.5px] font-medium text-[var(--adm-text-muted)] w-12 shrink-0"
            >
              Subject
            </label>
            <input
              id="mail-comp-subject"
              type="text"
              data-testid="composer-subject-input"
              value={compSubject}
              onChange={(e) => setCompSubject(e.target.value)}
              placeholder="Subject"
              className="h-8 flex-1 min-w-0 bg-transparent text-[13.5px] font-medium text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
            />
          </div>
        </div>

        {/* Message Body (supports clipboard screenshot paste & drag-and-drop files) */}
        <div className="flex-1 flex flex-col p-3.5">
          <textarea
            rows={isMaximized ? 13 : 8}
            data-testid="composer-body-input"
            value={compBody}
            onChange={(e) => setCompBody(e.target.value)}
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.items || []);
              const pastedFiles = items
                .filter((it) => it.kind === "file")
                .map((it) => it.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (pastedFiles.length > 0 && onFilesDropOrPaste) {
                void onFilesDropOrPaste(pastedFiles);
              }
            }}
            placeholder="Write your message… (Ctrl+Enter to send · drop or paste files to attach)"
            className="w-full flex-1 min-h-[170px] resize-none bg-transparent text-[14px] leading-relaxed text-[var(--adm-text-primary)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
          />

          {/* Attachments Chips */}
          {compAttachments.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--adm-border-subtle)] pt-2.5">
              {compAttachments.map((att, idx) => (
                <span
                  key={`${att.filename}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] px-2.5 py-1 text-[12px]"
                >
                  <Paperclip className="h-3.5 w-3.5 text-[var(--adm-accent)] shrink-0" />
                  <span className="truncate max-w-[160px]">{att.filename}</span>
                  <span className="adm-mono text-[11px] text-[var(--adm-text-muted)]">
                    ({formatBytes(att.size)})
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${att.filename}`}
                    onClick={() =>
                      setCompAttachments((p) => p.filter((_, i) => i !== idx))
                    }
                    className="text-[var(--adm-text-muted)] hover:text-[var(--adm-danger)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="flex items-center justify-between gap-1.5 border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3 py-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="composer-send-btn"
            disabled={compSending}
            onClick={() => void onSendOrDraft(false)}
            className="adm-btn adm-btn-primary adm-btn-sm px-3.5 h-9"
          >
            {compSending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>Send</span>
          </button>

          <label
            title="Attach files (up to 12 MB each)"
            className="adm-btn adm-btn-secondary adm-btn-sm px-2.5 h-9 cursor-pointer"
          >
            <Paperclip className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Attach</span>
            <input
              type="file"
              multiple
              onChange={(e) => void onFileAttach(e)}
              className="hidden"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 px-1 text-[12px] text-[var(--adm-text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={compAppendSig}
              onChange={(e) => setCompAppendSig(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--adm-accent)]"
            />
            <span>Signature</span>
          </label>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {draftStatusText && (
            <span className="hidden sm:inline-flex items-center gap-1 adm-mono text-[11px] text-[var(--adm-text-muted)] mr-1">
              <Check className="h-3 w-3 text-[var(--adm-success)]" />
              <span>{draftStatusText}</span>
            </span>
          )}
          <button
            type="button"
            disabled={compSending}
            onClick={() => void onSendOrDraft(true)}
            className="adm-btn adm-btn-ghost adm-btn-sm px-2 h-9"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              <span className="hidden sm:inline">Save </span>Draft
            </span>
          </button>
          {onDiscardDraft && (
            <button
              type="button"
              disabled={compSending}
              onClick={onDiscardDraft}
              title="Discard draft"
              aria-label="Discard draft"
              className="adm-btn adm-btn-ghost adm-btn-sm px-2 h-9 text-[var(--adm-text-muted)] hover:text-[var(--adm-danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (isMaximized) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compose domain email"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) onChangeDockMode("docked");
        }}
      >
        {formContent}
      </div>
    );
  }

  // Docked Floating Gmail-Style Window on >=768px; Full-Screen Sheet on <768px
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Compose domain email"
      className="fixed inset-0 md:inset-auto md:bottom-0 md:right-5 z-40 flex"
    >
      {formContent}
    </div>
  );
}
