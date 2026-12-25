import type { MetadataRoute } from "next";
import { TEMPLATE_CONFIG, getDefaultAccentPreset } from "@/config/template";

export const dynamic = "force-dynamic";

export default function manifest(): MetadataRoute.Manifest {
  const accent = getDefaultAccentPreset();
  return {
    id: `template.${TEMPLATE_CONFIG.siteName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name: `${TEMPLATE_CONFIG.siteName} — ${TEMPLATE_CONFIG.tagline}`,
    short_name: TEMPLATE_CONFIG.siteName.slice(0, 12),
    description: TEMPLATE_CONFIG.description,
    start_url: "/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    theme_color: "#050508",
    background_color: "#050508",
    icons: [
      {
        src: "/brand/opt/web-app-manifest-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/opt/web-app-manifest-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/web-app-manifest-512x512.png?v=crimson1",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/web-app-manifest-512x512.png?v=crimson1",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Home",
        short_name: "Home",
        description: "Latest updates and trending titles",
        url: "/home",
      },
      {
        name: "My Library",
        short_name: "Library",
        description: "Your reading list and bookmarks",
        url: "/library",
      },
      {
        name: "Offline Chapters",
        short_name: "Offline",
        description: "Read downloaded chapters offline",
        url: "/library?tab=offline",
      },
    ],
    categories: ["books", "entertainment", accent.key],
  };
}
