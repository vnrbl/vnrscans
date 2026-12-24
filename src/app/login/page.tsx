import { redirect } from "next/navigation";
import { isSafeInternalRedirect } from "@/lib/security";

export default async function LegacyLoginRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawTarget =
    (typeof params.redirect === "string" && params.redirect) ||
    (typeof params.returnTo === "string" && params.returnTo) ||
    (typeof params.next === "string" && params.next) ||
    null;

  const safe = isSafeInternalRedirect(rawTarget);
  if (safe && !safe.startsWith("/auth") && !safe.startsWith("/login")) {
    redirect(`/auth?redirect=${encodeURIComponent(safe)}`);
  }
  redirect("/auth");
}
