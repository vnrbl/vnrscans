import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen, Info, ShieldCheck, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "About MommyScans — Editorial Manhwa, Manga & Novel Library",
  description:
    "Learn how MommyScans delivers zero-shift vertical reading, cross-device progress sync, curated themes, and copyright compliance.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "About MommyScans — Editorial Manhwa, Manga & Novel Library",
    description:
      "Learn how MommyScans delivers zero-shift vertical reading, cross-device progress sync, curated themes, and copyright compliance.",
    url: "https://www.vnrscans.com/about",
    type: "website",
  },
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background py-12 md:py-16">
      <div className="container mx-auto max-w-4xl px-4 sm:px-6 md:px-8 space-y-10">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 type-control font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Reader Home
        </Link>

        <header className="space-y-4 border-b border-[var(--border)] pb-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-1.5 type-meta font-semibold text-[var(--accent-text)]">
            <Info className="h-4 w-4" /> About MommyScans
          </div>
          <h1 className="type-page-title text-foreground">
            Built for Frequent Readers, Not Ad Walls
          </h1>
          <p className="type-body text-[var(--text-secondary)] max-w-[68ch]">
            MommyScans is an editorial manga, manhwa, manhua, and light novel reading platform focused on fast continuous vertical scrolling, stable page layouts, cross-device library sync, and 24 customizable reading themes.
          </p>
        </header>

        <section aria-label="Platform pillars" className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 space-y-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-primary">
              <BookOpen className="h-5 w-5" />
            </div>
            <h2 className="type-subheading font-semibold text-foreground">
              Zero-Shift Reader
            </h2>
            <p className="type-control text-[var(--text-secondary)]">
              Continuous vertical and paged reading modes reserve exact panel dimensions ahead of time with bounded lookahead loading and single-tap compact controls.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 space-y-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-primary">
              <Users className="h-5 w-5" />
            </div>
            <h2 className="type-subheading font-semibold text-foreground">
              Community &amp; Progression
            </h2>
            <p className="type-control text-[var(--text-secondary)]">
              Track reading streaks, earn verified Qi realms and seasonal regalia, follow series updates, and discuss chapters without distracting pop-ups over artwork.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 space-y-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="type-subheading font-semibold text-foreground">
              Creator Respect &amp; DMCA
            </h2>
            <p className="type-control text-[var(--text-secondary)]">
              We respond promptly to verified rights-holder takedown requests and support official external tracker links on every series page.
            </p>
          </div>
        </section>

        <section className="space-y-6 max-w-[68ch] type-body text-[var(--text-secondary)]">
          <div className="space-y-2">
            <h2 className="type-section text-foreground">Our Reading Standard</h2>
            <p>
              Many scanlation and webcomic sites bury artwork beneath redirect chains, pop-unders, and layout shifts. MommyScans keeps chapter panels untouched: no intrusive ad scripts, no forced overlays while scrolling, and instant return-to-position across mobile and desktop.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="type-section text-foreground">Copyright &amp; Rights Inquiries</h2>
            <p>
              All series titles, characters, and artwork belong to their respective authors, artists, and publishers. Rights holders can submit formal removal notices at any time through our{" "}
              <Link
                href="/dmca"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-4 hover:opacity-90"
              >
                DMCA Copyright Policy
              </Link>{" "}
              page.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="type-section text-foreground">Catalog Metadata &amp; Tracker Attribution</h2>
            <p>
              Cross-site bibliography, external tracker deep links, adaptation indices, and recommendation graphs are enriched with open catalog data from{" "}
              <a
                href="https://mangabaka.org"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-4 hover:opacity-90"
              >
                MangaBaka
              </a>{" "}
              and its upstream metadata providers (AniList, MyAnimeList, MangaUpdates, Kitsu, and Anime-Planet), subject to each provider&apos;s terms of use.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="type-subheading font-semibold text-foreground">
              Questions, submissions, or partnership inquiries?
            </h2>
            <p className="type-control text-[var(--text-secondary)] max-w-lg">
              Reach the MommyScans team directly for technical support, series requests, or creator partnerships.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-primary px-5 py-2.5 type-control font-semibold text-primary-foreground hover:opacity-95 transition-opacity"
          >
            Contact Support
          </Link>
        </section>
      </div>
    </div>
  );
}
