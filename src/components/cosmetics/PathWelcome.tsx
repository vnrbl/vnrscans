"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
export function PathWelcome() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const key = "mommyscans:guide:" + (user?.id ?? "guest");
  const [open, setOpen] = useState(false);
  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(key, "seen");
    } catch {}
  }
  useEffect(() => {
    // No forced welcome overlays obstructing the catalog; open only via explicit user action.
    const onOpenGuide = () => setOpen(true);
    window.addEventListener("open-path-guide", onOpenGuide);
    if (!loading && pathname === "/cultivation") {
      try {
        localStorage.setItem(key, "seen");
      } catch {}
    }
    return () => window.removeEventListener("open-path-guide", onOpenGuide);
  }, [pathname, key, loading]);
  if (!open) return null;
  return (
    <aside
      aria-label="New reader guide"
      className="[[data-cookie-consent=pending]_&]:hidden fixed bottom-24 right-4 z-50 flex w-[min(22rem,calc(100vw-2rem))] items-start gap-3 rounded-2xl knit-surface border border-[var(--border)] bg-[var(--surface-1)] p-4 text-foreground shadow-xl lg:bottom-6"
    >
      <img src="/cosmetics/svg/p-golden-core-achievement_badge.svg" width="48" height="48" alt="" />
      <div>
        <strong className="text-foreground">New to MommyScans?</strong>
        <p className="mt-1 mb-2 text-sm text-[var(--text-secondary)]">
          Learn how to earn Qi, climb the ranks and claim your first set.
        </p>
        <Link
          href="/cultivation#guide"
          className="font-semibold text-[var(--accent-text)] underline underline-offset-4"
          onClick={dismiss}
        >
          Start the guide →
        </Link>
      </div>
      <button
        type="button"
        aria-label="Dismiss guide"
        onClick={dismiss}
        className="text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
      >
        <X size={18} />
      </button>
    </aside>
  );
}
