import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { TEMPLATE_CONFIG } from "@/config/template";
import { isAdminHostname } from "@/lib/admin-routing";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";

  if (isAdminHostname(host)) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  const baseUrl = TEMPLATE_CONFIG.siteUrl;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/auth",
          "/login",
          "/library",
          "/notifications",
          "/profile",
          "/reading-history",
          "/settings",
          "/search",
          "/setup",
          "/user/",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
