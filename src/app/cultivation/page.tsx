import type { Metadata } from "next";
import { TEMPLATE_CONFIG } from "@/config/template";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runWithServerCache } from "@/lib/catalog-cache";
import type { Rules } from "@/lib/cosmetics/path";
import { currentSeason } from "@/lib/cosmetics/seasons";
import { CultivationClient } from "./CultivationClient";

export const revalidate = 300;

export const metadata: Metadata = {
  title: `Path of Ascension — ${TEMPLATE_CONFIG.siteName}`,
  description: `Earn Qi from verified reading, climb seasonal ranks, and unlock permanent realm collectibles on ${TEMPLATE_CONFIG.siteName}.`,
  alternates: {
    canonical: `${TEMPLATE_CONFIG.siteUrl}/cultivation`,
  },
};

async function loadCultivationRules(): Promise<Rules | null> {
  const season = currentSeason();
  return runWithServerCache(
    async () => {
      try {
        const { data, error } = await (supabaseAdmin.rpc as any)("progression_rules", {
          num: season,
        });
        if (error || !data) return null;
        return data as Rules;
      } catch {
        return null;
      }
    },
    ["cultivation-progression-rules-v1", String(season)],
    { revalidate: 300, tags: ["progression-rules"] }
  );
}

export default async function CultivationPage() {
  const initialRules = await loadCultivationRules();
  return <CultivationClient initialRules={initialRules} />;
}
