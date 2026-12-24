"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminHref } from "@/lib/admin-routing";

export default function LegacyAdminCatalogRedirect() {
  const router = useRouter();
  useEffect(() => {
    const host = typeof window !== "undefined" ? window.location.hostname : null;
    router.replace(adminHref("/admin/series", host));
  }, [router]);

  return (
    <div className="py-12 text-center text-[14px] text-[var(--adm-text-secondary)]">
      Redirecting to Series Library…
    </div>
  );
}
