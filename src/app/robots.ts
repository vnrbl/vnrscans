import type { MetadataRoute } from "next";
import { TEMPLATE_CONFIG } from "@/config/template";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = TEMPLATE_CONFIG.siteUrl;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/auth",
          "/library",
          "/notifications",
          "/profile",
          "/reading-history",
          "/settings",
          "/search",
          "/user/",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
