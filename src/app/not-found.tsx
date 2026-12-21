import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen, Home, Search, ArrowRight } from "lucide-react";
import { TEMPLATE_CONFIG } from "@/config/template";

export const metadata: Metadata = {
  title: `Page Not Found — ${TEMPLATE_CONFIG.siteName}`,
  description: `The page you were looking for could not be found. Browse manga, manhwa, and manhua on ${TEMPLATE_CONFIG.siteName}.`,
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-24 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 420px at 80% 15%, var(--accent-soft, rgba(225,29,72,0.12)), transparent 72%)",
        }}
      />

      <div className="container max-w-lg text-center relative z-10">
        <div className="grid h-16 w-16 place-items-center rounded-2xl border border-border bg-card mx-auto mb-6 text-primary shadow-lg">
          <BookOpen className="h-8 w-8" />
        </div>

        <div className="editorial-eyebrow mb-3 justify-center">404 Error</div>
        <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl leading-tight">
          Page Not Found
        </h1>
        <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
          The page or series you were looking for doesn&apos;t exist or may have
          moved. Jump back to {TEMPLATE_CONFIG.siteName} below.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/home"
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          >
            <Home className="h-4 w-4" />
            Go Home
          </Link>
          <Link
            href="/browse"
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:border-primary"
          >
            <Search className="h-4 w-4" />
            Browse Library
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
