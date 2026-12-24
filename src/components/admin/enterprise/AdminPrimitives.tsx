"use client";

import React, { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Clock, Info, Loader2, RotateCcw, Save, ShieldAlert, X } from "lucide-react";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

export function StatusBadge({
  tone = "neutral",
  children,
  dot = false,
  mono = false,
  title,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  dot?: boolean;
  mono?: boolean;
  title?: string;
}) {
  const toneClass =
    tone === "success"
      ? "adm-badge-success"
      : tone === "warning"
        ? "adm-badge-warning"
        : tone === "danger"
          ? "adm-badge-danger"
          : tone === "info"
            ? "adm-badge-info"
            : tone === "accent"
              ? "adm-badge-accent"
              : "";

  return (
    <span title={title} className={`adm-badge ${toneClass} ${mono ? "adm-mono" : ""}`}>
      {dot ? (
        <span
          aria-hidden="true"
          className="inline-block h-1.5 w-1.5 rounded-full bg-current"
        />
      ) : null}
      {children}
    </span>
  );
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  badges,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  badges?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pb-4 border-b border-[var(--adm-border-subtle)]">
      <div className="min-w-0 space-y-1">
        {eyebrow ? (
          <div className="text-[12.5px] font-medium text-[var(--adm-text-secondary)] flex items-center gap-2">
            <span>{eyebrow}</span>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="adm-page-title">{title}</h1>
          {badges}
        </div>
        {description ? (
          <p className="text-[14px] text-[var(--adm-text-secondary)] max-w-3xl leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </div>
  );
}

export function KpiMetricCard({
  label,
  value,
  definition,
  source,
  tone = "neutral",
  icon,
  loading = false,
}: {
  label: string;
  value: string | number;
  definition: string;
  source?: string;
  tone?: BadgeTone;
  icon?: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="adm-card p-4 flex flex-col justify-between gap-2.5 min-h-[118px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--adm-text-secondary)]">
          {label}
        </span>
        {icon ? (
          <span className="text-[var(--adm-text-muted)]" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>
      {loading ? (
        <div className="h-8 w-24 rounded-md bg-[var(--adm-bg-hover)] animate-pulse" />
      ) : (
        <div className="flex items-baseline gap-2">
          <span className="adm-kpi-value">{value}</span>
          {tone !== "neutral" ? (
            <StatusBadge tone={tone} dot>
              {tone === "warning"
                ? "Needs review"
                : tone === "danger"
                  ? "Action required"
                  : tone === "success"
                    ? "Verified"
                    : "Active"}
            </StatusBadge>
          ) : null}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--adm-text-muted)]">
        <span className="truncate" title={definition}>
          {definition}
        </span>
        {source ? (
          <span className="adm-mono text-[12px] shrink-0 text-[var(--adm-text-muted)]">
            {source}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function useUnsavedChangesGuard(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty || typeof window === "undefined") return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);
}

export function StickySaveBar({
  dirty,
  saving,
  error,
  versionLabel,
  summary = "You have unsaved changes",
  saveLabel = "Save changes",
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  saving?: boolean;
  error?: string | null;
  versionLabel?: string | null;
  summary?: string;
  saveLabel?: string;
  onSave: () => void;
  onDiscard: () => void;
}) {
  useUnsavedChangesGuard(dirty);

  if (!dirty && !error) return null;

  return (
    <div
      role="region"
      aria-label="Unsaved changes bar"
      className="sticky bottom-4 z-40 mt-4 adm-card-elevated px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-[var(--adm-accent-border)]"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        {error ? (
          <AlertTriangle className="h-4 w-4 text-[var(--adm-danger)] shrink-0 mt-0.5 sm:mt-0" />
        ) : (
          <Clock className="h-4 w-4 text-[var(--adm-warning)] shrink-0 mt-0.5 sm:mt-0" />
        )}
        <div className="min-w-0">
          <div className="text-[14px] font-medium text-[var(--adm-text-primary)] truncate">
            {error ? error : summary}
          </div>
          {versionLabel ? (
            <div className="text-[12.5px] text-[var(--adm-text-secondary)] adm-mono truncate">
              Lock token: {versionLabel}
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onDiscard}
          disabled={saving}
          className="adm-btn adm-btn-secondary adm-btn-sm"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Discard
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !dirty}
          className="adm-btn adm-btn-primary adm-btn-sm"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          {saving ? "Saving…" : saveLabel}
        </button>
      </div>
    </div>
  );
}

export function ConfirmDangerDialog({
  open,
  title,
  description,
  impactSummary,
  confirmLabel = "Confirm",
  requireReason = false,
  loading = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  impactSummary?: string;
  confirmLabel?: string;
  requireReason?: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = React.useState("");

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adm-confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="adm-card-elevated w-full max-w-md p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--adm-danger-bg)] text-[var(--adm-danger)] border border-[var(--adm-danger-border)]">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <h2 id="adm-confirm-dialog-title" className="adm-subsection-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close confirmation dialog"
            onClick={onClose}
            className="adm-btn adm-btn-ghost adm-btn-sm"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[14px] text-[var(--adm-text-secondary)] leading-relaxed">
          {description}
        </p>

        {impactSummary ? (
          <div className="rounded-lg border border-[var(--adm-warning-border)] bg-[var(--adm-warning-bg)] px-3 py-2.5 text-[13px] text-[var(--adm-warning)]">
            {impactSummary}
          </div>
        ) : null}

        <div>
          <label htmlFor="adm-danger-reason" className="adm-label">
            Audit log reason {requireReason ? "(required)" : "(optional)"}
          </label>
          <input
            id="adm-danger-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Recorded in admin_activity_logs…"
            className="adm-input"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--adm-border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="adm-btn adm-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason.trim())}
            disabled={loading || (requireReason && reason.trim().length < 3)}
            className="adm-btn adm-btn-danger"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmptyWorkspaceState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="adm-card p-8 text-center flex flex-col items-center justify-center gap-3">
      <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] text-[var(--adm-text-secondary)]">
        {icon || <Info className="h-5 w-5" />}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="adm-subsection-title">{title}</h3>
        <p className="text-[14px] text-[var(--adm-text-secondary)]">{description}</p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-[var(--adm-danger-border)] bg-[var(--adm-danger-bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 text-[14px] text-[var(--adm-danger)]">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="adm-btn adm-btn-secondary adm-btn-sm">
          Retry request
        </button>
      ) : null}
    </div>
  );
}

export function InlineSuccessNotice({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-[var(--adm-success-border)] bg-[var(--adm-success-bg)] px-3.5 py-2.5 flex items-center gap-2 text-[13.5px] text-[var(--adm-success)]">
      <CheckCircle2 className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export type AdminViewModeOption<T extends string> = {
  id: T;
  label: string;
  title?: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
};

export function AdminViewModeToolbar<T extends string>({
  ariaLabel,
  ariaControls,
  options,
  value,
  onChange,
  size = "default",
}: {
  ariaLabel: string;
  ariaControls?: string;
  options: ReadonlyArray<AdminViewModeOption<T>>;
  value: T;
  onChange: (next: T) => void;
  size?: "default" | "sm";
}) {
  const barRef = React.useRef<HTMLDivElement | null>(null);
  const [nativeFocusGroup, setNativeFocusGroup] = React.useState(false);
  const [focusedId, setFocusedId] = React.useState<T>(value);

  useEffect(() => {
    setFocusedId(value);
  }, [value]);

  useEffect(() => {
    if (typeof HTMLElement !== "undefined" && "focusGroup" in HTMLElement.prototype) {
      setNativeFocusGroup(true);
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (nativeFocusGroup || !barRef.current) return;
    const buttons = Array.from(
      barRef.current.querySelectorAll<HTMLButtonElement>("button.adm-view-toggle")
    );
    if (buttons.length === 0) return;

    const currentIdx = Math.max(
      0,
      buttons.findIndex((b) => b === document.activeElement)
    );
    const rtl =
      typeof window !== "undefined" &&
      window.getComputedStyle(barRef.current).direction === "rtl";

    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (currentIdx + (rtl ? -1 : 1) + buttons.length) % buttons.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (currentIdx + (rtl ? 1 : -1) + buttons.length) % buttons.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = buttons.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const nextOption = options[nextIdx];
      if (nextOption) setFocusedId(nextOption.id);
      buttons[nextIdx]?.focus();
    }
  };

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label={ariaLabel}
      aria-controls={ariaControls}
      onKeyDown={handleKeyDown}
      {...({ focusgroup: "toolbar wrap" } as React.HTMLAttributes<HTMLDivElement>)}
      className={`adm-view-toolbar ${size === "sm" ? "adm-view-toolbar-sm" : ""}`}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        const isRovingStop = focusedId === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            title={opt.title || `${opt.label} view`}
            tabIndex={nativeFocusGroup ? undefined : isRovingStop ? 0 : -1}
            onFocus={() => setFocusedId(opt.id)}
            onClick={() => onChange(opt.id)}
            className="adm-view-toggle"
          >
            <Icon
              aria-hidden="true"
              className={size === "sm" ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"}
            />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
