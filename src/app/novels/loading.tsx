import { SeriesCardSkeleton } from "@/components/SeriesCard";

export default function NovelsLoading() {
  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 space-y-6">
        <div className="space-y-2.5">
          <div className="h-9 w-56 rounded-lg shimmer-dark" />
          <div className="h-4 w-96 max-w-full rounded shimmer-dark" />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <SeriesCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
