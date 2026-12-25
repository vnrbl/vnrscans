export default function ArticlesLoading() {
  return (
    <div className="min-h-screen bg-background py-10 sm:py-14">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-8">
        <div className="space-y-3">
          <div className="h-4 w-28 rounded shimmer-dark" />
          <div className="h-10 w-80 max-w-full rounded-lg shimmer-dark" />
          <div className="h-4 w-[32rem] max-w-full rounded shimmer-dark" />
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3"
            >
              <div className="h-4 w-24 rounded shimmer-dark" />
              <div className="h-6 w-5/6 rounded shimmer-dark" />
              <div className="h-4 w-full rounded shimmer-dark" />
              <div className="h-4 w-3/4 rounded shimmer-dark" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
