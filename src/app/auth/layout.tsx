import type { Metadata } from "next";
import { headers } from "next/headers";
import { AuthRouteShell } from "@/components/Providers";
import { isStudioWorkspaceHostname } from "@/lib/admin-routing";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hdrs = await headers();
  const forwardedHost = (
    hdrs.get("x-forwarded-host") ||
    hdrs.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();
  const isAdminWorkspace =
    hdrs.get("x-admin-workspace") === "1" ||
    hdrs.get("x-mail-workspace") === "1" ||
    isStudioWorkspaceHostname(forwardedHost);

  return (
    <AuthRouteShell isAdminHost={isAdminWorkspace}>{children}</AuthRouteShell>
  );
}
