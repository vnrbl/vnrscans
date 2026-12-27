import type { Metadata } from "next";
import { TEMPLATE_CONFIG } from "@/config/template";
import { loadPublicWinterEventInitialData } from "@/lib/christmas-event-server";
import { WinterEventClient } from "./WinterEventClient";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `Winter Solstice Library Event — ${TEMPLATE_CONFIG.siteName}`,
  description: `Unwrap advent reading gifts, illuminate your library Christmas tree, and preview limited seasonal cosmetics on ${TEMPLATE_CONFIG.siteName}.`,
  alternates: {
    canonical: `${TEMPLATE_CONFIG.siteUrl}/christmas`,
  },
};

export default async function ChristmasEventPage() {
  const initialData = await loadPublicWinterEventInitialData();
  return <WinterEventClient initialData={initialData as any} />;
}
