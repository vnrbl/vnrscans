import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle2,
  Lightbulb,
  Info,
  Star,
  BookOpen,
  Compass,
  Sparkles,
} from "lucide-react";
import { ARTICLES, type Article } from "@/lib/articles";

function toSectionId(heading: string, index: number) {
  const slug = heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return slug || `section-${index + 1}`;
}

export default function ArticleBody({ article }: { article: Article }) {
  const sameCategory = ARTICLES.filter(
    (a) => a.slug !== article.slug && a.category === article.category
  );
  const related = [
    ...sameCategory,
    ...ARTICLES.filter(
      (a) => a.slug !== article.slug && !sameCategory.some((s) => s.slug === a.slug)
    ),
  ].slice(0, 3);

  const curatedSeriesAll = article.sections.flatMap((s) => s.seriesList ?? []);

  return (
    <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="text-xs text-[var(--muted-foreground)] mb-6 flex flex-wrap items-center gap-1.5"
      >
        <Link href="/home" className="hover:text-[var(--accent-text)] transition-colors">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/articles" className="hover:text-[var(--accent-text)] transition-colors">
          Editorial &amp; Guides
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[var(--accent-text)] font-medium">{article.category}</span>
      </nav>

      {/* Article Header */}
      <header className="max-w-3xl space-y-4 border-b border-[var(--border)] pb-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]">
            {article.category}
          </span>
          {article.tags.map((t) => (
            <span
              key={t}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]"
            >
              {t}
            </span>
          ))}
        </div>

        <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-foreground leading-[1.12]">
          {article.title}
        </h1>

        <p
          className="text-base sm:text-lg leading-relaxed text-[var(--text-secondary)]"
          style={{ textWrap: "pretty" }}
        >
          {article.excerpt}
        </p>

        <div className="pt-1 flex flex-wrap items-center gap-4 text-xs font-mono text-[var(--muted-foreground)]">
          <span className="inline-flex items-center gap-1.5 text-foreground font-semibold">
            <Clock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{article.readingMinutes} min read</span>
          </span>
          <span>Published {article.datePublished}</span>
          {article.dateModified && <span>· Updated {article.dateModified}</span>}
          {curatedSeriesAll.length > 0 && (
            <span>· {curatedSeriesAll.length} archive series linked</span>
          )}
        </div>
      </header>

      {/* 2-Column Editorial Layout: 68ch Prose + Sticky Table of Contents */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,68ch)_240px] gap-10 justify-between items-start">
        <div className="min-w-0">
          {/* Summary Ledger */}
          {article.takeaways && article.takeaways.length > 0 && (
            <section
              aria-label="Summary at a glance"
              className="mb-10 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 sm:p-6"
            >
              <h2 className="text-sm font-bold text-foreground mb-3.5 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                <span>In This Guide</span>
              </h2>
              <ul className="space-y-2.5">
                {article.takeaways.map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Sections */}
          <article className="space-y-11">
            {article.sections.map((section, secIdx) => {
              const secId = toSectionId(section.heading, secIdx);
              return (
                <section key={secId} id={secId} className="scroll-mt-24 space-y-4">
                  <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                    {section.heading}
                  </h2>

                  {section.paragraphs.map((p, i) => (
                    <p
                      key={i}
                      className="text-sm sm:text-base leading-[1.72] text-[var(--text-secondary)]"
                      style={{ textWrap: "pretty" }}
                    >
                      {p}
                    </p>
                  ))}

                  {section.list && (
                    <ul className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 sm:p-5">
                      {section.list.map((item, i) => (
                        <li
                          key={i}
                          className="flex gap-2.5 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]"
                        >
                          <span className="shrink-0 font-mono font-bold text-[var(--accent-text)]">
                            •
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {section.callout && (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:p-5 space-y-1.5">
                      <div className="flex items-center gap-2 font-bold text-xs text-foreground">
                        {section.callout.type === "tip" ? (
                          <Lightbulb className="h-4 w-4 text-[var(--status-success)]" />
                        ) : section.callout.type === "highlight" ? (
                          <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                        ) : (
                          <Info className="h-4 w-4 text-[var(--status-info)]" />
                        )}
                        <span>{section.callout.title || "Reader Note"}</span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                        {section.callout.text}
                      </p>
                    </div>
                  )}

                  {/* Curated Series Dossier Cards */}
                  {section.seriesList && section.seriesList.length > 0 && (
                    <div className="pt-2 space-y-5">
                      {section.seriesList.map((series, idx) => {
                        const numericRating = Number(series.rating || 0);
                        return (
                          <div
                            key={series.slug}
                            className="editorial-card group rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 sm:p-5 transition-colors hover:bg-[var(--surface-2)]"
                          >
                            <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
                              <Link
                                href={`/title/${series.slug}`}
                                className="relative shrink-0 w-32 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-2)]"
                              >
                                <img
                                  src={series.coverUrl}
                                  alt={series.title}
                                  width={160}
                                  height={240}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                                <span className="absolute top-2 left-2 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-mono font-bold text-white">
                                  #{idx + 1}
                                </span>
                              </Link>

                              <div className="flex-1 min-w-0 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <Link
                                      href={`/title/${series.slug}`}
                                      className="text-lg sm:text-xl font-bold text-foreground hover:text-[var(--accent-text)] transition-colors"
                                    >
                                      {series.title}
                                    </Link>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                      {series.format && (
                                        <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent-text)]">
                                          {series.format}
                                        </span>
                                      )}
                                      {series.status && (
                                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-medium text-foreground">
                                          {series.status}
                                        </span>
                                      )}
                                      {series.chapterCount != null && series.chapterCount > 0 && (
                                        <span className="font-mono text-[var(--muted-foreground)]">
                                          {series.chapterCount} Chs
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {numericRating > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-mono font-bold text-foreground">
                                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                      <span>{numericRating.toFixed(1)}</span>
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {series.genres.map((g) => (
                                    <span
                                      key={g}
                                      className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] text-[var(--muted-foreground)]"
                                    >
                                      {g}
                                    </span>
                                  ))}
                                </div>

                                <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                                  {series.plot}
                                </p>

                                <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3">
                                  <p className="text-[11px] font-semibold text-[var(--accent-text)] mb-0.5">
                                    Why read it
                                  </p>
                                  <p className="text-xs sm:text-sm text-foreground leading-relaxed">
                                    {series.whyRead}
                                  </p>
                                </div>

                                <div className="pt-0.5 flex flex-wrap items-center gap-2.5">
                                  <Link
                                    href={`/title/${series.slug}`}
                                    data-christmas-cta="true"
                                    className="christmas-special-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-95 transition-opacity"
                                  >
                                    <BookOpen className="h-3.5 w-3.5" />
                                    <span>Open Series</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                  </Link>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </article>

          {/* FAQ */}
          {article.faq && article.faq.length > 0 && (
            <section className="mt-12 pt-8 border-t border-[var(--border)] space-y-4">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Compass className="h-5 w-5 text-[var(--accent-text)]" />
                <span>Frequently Asked Questions</span>
              </h2>
              <div className="space-y-2.5">
                {article.faq.map((item) => (
                  <details
                    key={item.question}
                    className="group rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]"
                  >
                    <summary className="cursor-pointer list-none px-5 py-3.5 text-sm font-semibold text-foreground flex items-center justify-between gap-3">
                      <span>{item.question}</span>
                      <span className="text-[var(--accent-text)] transition-transform group-open:rotate-90">
                        ›
                      </span>
                    </summary>
                    <p className="px-5 pb-4 pt-3 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--divider)]">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Archive Footer CTA */}
          <section className="mt-12 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-7 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-lg sm:text-xl font-bold text-foreground">
                Explore the Full MommyScans Archive
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] max-w-xl">
                Every series linked in this guide is live in our catalog with high-resolution chapters, cloud-synced bookmarks, and 18 customizable themes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/browse"
                data-christmas-cta="true"
                className="christmas-special-btn inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-95 transition-opacity"
              >
                <span>Browse Catalog</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/rankings"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-foreground hover:bg-[var(--surface-3)] transition-colors"
              >
                <span>View Rankings</span>
              </Link>
              <Link
                href="/home"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-foreground transition-colors"
              >
                <span>Reader Home</span>
              </Link>
            </div>
          </section>
        </div>

        {/* Sticky Desktop Right Rail: On This Page + Quick Series Jump */}
        <aside className="hidden lg:block sticky top-24 space-y-5">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-3">
            <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              On This Page
            </div>
            <nav aria-label="Table of contents" className="space-y-1.5">
              {article.sections.map((sec, idx) => {
                const secId = toSectionId(sec.heading, idx);
                return (
                  <a
                    key={secId}
                    href={`#${secId}`}
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground transition-colors leading-snug"
                  >
                    {sec.heading}
                  </a>
                );
              })}
            </nav>
          </div>

          {curatedSeriesAll.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-3">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Series in This Guide
              </div>
              <div className="space-y-2">
                {curatedSeriesAll.map((s) => (
                  <Link
                    key={s.slug}
                    href={`/title/${s.slug}`}
                    className="group flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <img
                      src={s.coverUrl}
                      alt={s.title}
                      width={32}
                      height={44}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-11 w-8 shrink-0 rounded object-cover bg-[var(--surface-2)]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground group-hover:text-[var(--accent-text)] transition-colors">
                        {s.title}
                      </p>
                      <p className="text-[10px] font-mono text-[var(--muted-foreground)]">
                        {s.format || "Series"} · {s.status || "Archive"}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Related Guides */}
      <section className="mt-14 pt-8 border-t border-[var(--border)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground">More from the Reading Journal</h2>
          <Link
            href="/articles"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Guides</span>
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {related.map((a) => (
            <Link
              key={a.slug}
              href={`/articles/${a.slug}`}
              className="editorial-card group rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 hover:bg-[var(--surface-2)] transition-colors space-y-2"
            >
              <span className="text-[11px] font-semibold text-[var(--accent-text)] block">
                {a.category}
              </span>
              <h3 className="text-sm font-bold leading-snug text-foreground group-hover:text-[var(--accent-text)] transition-colors line-clamp-2">
                {a.title}
              </h3>
              <p className="text-[11px] font-mono text-[var(--muted-foreground)]">
                {a.readingMinutes} min read
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
