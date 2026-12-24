"use client";

import React from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import { COSMETIC_CATALOG } from "@/lib/cosmetics/catalog";

const AdminCosmeticsPage = dynamic(
  () => import("@/app/(authenticated)/admin/cosmetics/page"),
  {
    ssr: false,
    loading: () => (
      <div className="adm-card p-8 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading Cosmetics &amp; Prestige Studio…</span>
      </div>
    ),
  }
);
import {
  AdminPageHeader,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

const SEASONAL_COLLECTION_TAGS = [
  { label: "Winter Solstice / Christmas 2026", tone: "success" as const },
  { label: "First Dawn · New Year 2027", tone: "info" as const },
  { label: "Dr. Doom · Avengers: Doomsday Event", tone: "accent" as const },
  { label: "Season 1 Ranked (Bronze Sparrow → Empyrean Dragon)", tone: "warning" as const },
  { label: "10 Cultivation Realms (Lv. 1–100)", tone: "neutral" as const },
];

export default function AdminProgressionCosmeticsPage() {
  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Progression & Cosmetics · Economy, Realms & Collectible Sets"
        title="Cultivation, Seasons & Cosmetics Studio"
        description="Server-authoritative progression rules (sample previews excluded from Qi and seasonal rank), collectible set catalog with year/season provenance, and audited staff cosmetic grants."
        badges={
          <StatusBadge tone="accent" mono>
            {COSMETIC_CATALOG.length} registered collectibles
          </StatusBadge>
        }
      />

      {/* Year & Season Collection Tag Strip */}
      <div className="adm-card p-4 space-y-2.5">
        <div className="text-[13px] font-semibold text-[var(--adm-text-primary)]">
          Active Seasonal, Event &amp; Prestige Provenance Tags
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {SEASONAL_COLLECTION_TAGS.map((tag) => (
            <StatusBadge key={tag.label} tone={tag.tone}>
              {tag.label}
            </StatusBadge>
          ))}
        </div>
      </div>

      <AdminCosmeticsPage />
    </div>
  );
}
