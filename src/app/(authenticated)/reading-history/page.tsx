import type { Metadata } from "next";
import { Suspense } from "react";
import HomeHistoryContent from "@/app/home/history/[section]/HomeHistoryContent";

export const metadata: Metadata = {
  title: "Reading History — MommyScans",
  description: "View and resume your recently read series and chapters on MommyScans.",
};

type PageProps = {
  searchParams: Promise<{ period?: string }>;
};

export default async function ReadingHistoryPage({ searchParams }: PageProps) {
  const { period } = await searchParams;
  return (
    <Suspense
      fallback={
        <div className="flex h-[50vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      <HomeHistoryContent section="reading-history" period={period} />
    </Suspense>
  );
}
