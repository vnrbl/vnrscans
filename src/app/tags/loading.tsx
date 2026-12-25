export default function TagsLoading() {
  return (
    <div className="min-h-screen bg-background py-8 sm:py-10">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-6">
        <div className="space-y-2.5">
          <div className="h-4 w-32 rounded shimmer-dark" />
          <div className="h-9 w-64 rounded-lg shimmer-dark" />
          <div className="h-4 w-96 max-w-full rounded shimmer-dark" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="h-10 flex-1 min-w-[220px] rounded-lg shimmer-dark" />
          <div className="h-10 w-40 rounded-lg shimmer-dark" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 20 }).map((_, i) => (
            <div
              key={i}
              className="h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] shimmer-dark"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
