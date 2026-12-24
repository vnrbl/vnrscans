"use client";

import React from "react";
import dynamic from "next/dynamic";
import { Loader2, ShieldAlert } from "lucide-react";

const AdminVipPage = dynamic(
  () => import("@/app/(authenticated)/admin/vip/page"),
  {
    ssr: false,
    loading: () => (
      <div className="adm-card p-8 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading VIP &amp; Gateway Controls…</span>
      </div>
    ),
  }
);
import {
  AdminPageHeader,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

export default function AdminCommerceWorkspacePage() {
  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Commerce · Subscriptions, VIP Entitlements & Payment Gateways"
        title="VIP Tiers & Subscription Management"
        description="Configure VIP membership tiers, review subscriber entitlements, grant manual memberships, and inspect payment gateway runtime readiness."
        badges={
          <StatusBadge tone="warning">Sandbox-Safe Guard Active</StatusBadge>
        }
      />

      <div className="adm-card p-4 border-[var(--adm-warning-border)] flex items-start gap-3">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--adm-warning-bg)] text-[var(--adm-warning)]">
          <ShieldAlert className="h-4 w-4" />
        </span>
        <div className="text-[13.5px] text-[var(--adm-text-secondary)]">
          <strong className="text-[var(--adm-text-primary)]">
            Production Billing Safety:
          </strong>{" "}
          Plan prices, checkout URLs, and payment gateways are never activated
          automatically. Changes take effect only when explicitly saved by an
          authenticated Administrator.
        </div>
      </div>

      <AdminVipPage />
    </div>
  );
}
