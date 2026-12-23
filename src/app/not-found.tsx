import Link from "next/link";
import type { Metadata } from "next";
import { Home, Search, ArrowRight } from "lucide-react";
import { TEMPLATE_CONFIG } from "@/config/template";
import { LostReindeerIllustration } from "@/components/christmas/LostReindeerIllustration";

export const metadata: Metadata = {
  title: `Page Not Found — ${TEMPLATE_CONFIG.siteName}`,
  description: `The page you were looking for could not be found. Browse manga, manhwa, and manhua on ${TEMPLATE_CONFIG.siteName}.`,
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-20 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 420px at 80% 15%, var(--accent-soft, rgba(165,38,57,0.12)), transparent 72%)",
        }}
      />

      <div className="container max-w-lg text-center relative z-10">
        <div className="mx-auto mb-4 flex justify-center">
          <LostReindeerIllustration className="w-60 h-44" />
        </div>

        <p className="text-xs font-mono uppercase tracking-widest text-[var(--muted-foreground)] mb-2">
          404 · Shelf Not Found
        </p>
        <h1
          className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl leading-tight"
          style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
        >
          Even our lantern guide lost the trail
        </h1>
        <p className="mt-3 text-sm text-[var(--muted-foreground)] leading-relaxed">
          That volume or chapter isn&apos;t on this shelf, or its call number changed. Head back to{" "}
          {TEMPLATE_CONFIG.siteName} or search the catalog below.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/home"
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          >
            <Home className="h-4 w-4" />
            Return Home
          </Link>
          <Link
            href="/browse"
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:bg-[var(--surface-2)]"
          >
            <Search className="h-4 w-4" />
            Browse Catalog
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
