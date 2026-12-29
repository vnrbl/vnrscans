export default function ChapterLoading() {
  return (
    <div
      className="min-h-screen w-full bg-[var(--reader-canvas-bg,var(--bg-canvas))] text-foreground"
      aria-busy="true"
      aria-label="Loading chapter"
    >
      <div className="mx-auto flex w-full max-w-[820px] flex-col gap-1 px-0 sm:px-4">
        <div className="aspect-[2/3] w-full bg-[var(--surface-2)]/40" />
        <div className="aspect-[2/3] w-full bg-[var(--surface-2)]/25" />
      </div>
    </div>
  );
}
