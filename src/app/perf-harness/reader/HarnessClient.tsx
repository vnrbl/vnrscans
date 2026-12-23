"use client";

import { useMemo } from "react";
import { ChapterPageItem } from "@/app/title/[slug]/[chapterSlug]/ChapterReaderContent";
import { resolveChapterImageUrl } from "@/lib/chapter-utils";

const SHARED_PAGES = [
  "/media/chapters/shared/page-01.webp",
  "/media/chapters/shared/page-02.webp",
  "/media/chapters/shared/page-03.webp",
  "/media/chapters/shared/page-04.webp",
  "/media/chapters/shared/page-05.webp",
  "/media/chapters/shared/page-06.webp",
];

export function HarnessClient({ count }: { count: number }) {
  const pages = useMemo(
    () =>
      Array.from({ length: count }, (_, idx) => ({
        id: `harness-page-${idx + 1}`,
        page_number: idx + 1,
        image_url: resolveChapterImageUrl(SHARED_PAGES[idx % SHARED_PAGES.length]),
        width: 800,
        height: 1200,
      })),
    [count]
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-foreground">
      <div className="mx-auto w-full px-0 sm:px-4 py-0 sm:py-3" style={{ maxWidth: "820px" }}>
        <div className="flex flex-col w-full gap-0">
          {pages.map((p, idx) => (
            <ChapterPageItem
              key={p.id}
              page={p}
              index={idx}
              seriesTitle="Perf Harness"
              chapterNumber={1}
              isPriority={idx < 2}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
