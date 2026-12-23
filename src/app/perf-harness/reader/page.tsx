import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { HarnessClient } from "./HarnessClient";

export const metadata: Metadata = {
  title: "Reader Performance Harness",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ReaderPerfHarnessPage({
  searchParams,
}: {
  searchParams: Promise<{ n?: string }>;
}) {
  if (process.env.PERF_HARNESS !== "1") {
    notFound();
  }
  const sp = await searchParams;
  const rawN = Number(sp.n || "100");
  const count = Number.isFinite(rawN) ? Math.max(10, Math.min(200, Math.floor(rawN))) : 100;

  return <HarnessClient count={count} />;
}
