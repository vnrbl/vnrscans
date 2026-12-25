import type { Metadata } from "next";
import { supabase } from "@/integrations/supabase/client";
import { runWithServerCache } from "@/lib/catalog-cache";
import { TagsClient, type TagsInitialData } from "./TagsClient";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Browse Manga, Manhwa & Manhua by Tags — MommyScans",
  description:
    "Explore every manga, manhwa, and manhua tag on MommyScans. Browse by theme and descriptive keywords to discover your next series.",
  keywords: [
    "manga tags",
    "manhwa tags",
    "manhua tags",
    "browse manga by tag",
    "manga by genre",
    "manhwa by genre",
    "isekai manhwa",
    "cultivation manhwa",
    "martial arts manhwa",
    "MommyScans tags",
  ],
  alternates: {
    canonical: "/tags",
  },
  openGraph: {
    title: "Browse Manga, Manhwa & Manhua by Tags — MommyScans",
    description:
      "Explore every manga, manhwa, and manhua tag on MommyScans to discover your next series.",
    url: "https://www.vnrscans.com/tags",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Tags — MommyScans",
    description:
      "Explore every manga, manhwa, and manhua tag on MommyScans.",
  },
};

async function fetchTagsData(): Promise<TagsInitialData> {
  return runWithServerCache(
    async () => {
      const tagsRes = await supabase
        .from("tags")
        .select("id,name,slug,description,color,icon,usage_count,created_at")
        .order("usage_count", { ascending: false });

      return {
        tags: tagsRes.data ?? [],
      };
    },
    ["tags-directory-v2"],
    {
      revalidate: 300,
      tags: ["tags", "catalog"],
    }
  );
}

export default async function Page() {
  const initialData = await fetchTagsData();
  return <TagsClient initialData={initialData} />;
}
