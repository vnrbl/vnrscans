import type { NextConfig } from "next";
import withBundleAnalyzer from "@next/bundle-analyzer";

import path from "node:path";

const withAnalyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
  openAnalyzer: false,
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  compress: true,
  outputFileTracingRoot: path.resolve(__dirname),
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? { exclude: ["error", "warn"] }
        : false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  serverExternalPackages: ["@supabase/supabase-js", "@supabase/ssr"],
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "meo.comick.pictures",
      },
      {
        protocol: "https",
        hostname: "meo.comick.cc",
      },
      {
        protocol: "https",
        hostname: "roliascan.com",
      },
      {
        protocol: "https",
        hostname: "cdn.asurascans.com",
      },
      {
        protocol: "https",
        hostname: "media.qimanhwa.com",
      },
      {
        protocol: "https",
        hostname: "en-thunderscans.com",
      },
      {
        protocol: "https",
        hostname: "storage.hivetoon.com",
      },
      {
        protocol: "https",
        hostname: "storage.vortexscans.org",
      },
      {
        protocol: "https",
        hostname: "elftoon.com",
      },
      {
        protocol: "https",
        hostname: "scythescans.com",
      },
      {
        protocol: "https",
        hostname: "i0.wp.com",
      },
      {
        protocol: "https",
        hostname: "witchtoons.net",
      },
      {
        protocol: "https",
        hostname: "drakecomic.net",
      },
      {
        protocol: "https",
        hostname: "cdn.duskscans.com",
      },
      {
        protocol: "https",
        hostname: "cdn.qiscans.org",
      },
      {
        protocol: "https",
        hostname: "media.qimanga.com",
      },
      {
        protocol: "https",
        hostname: "media.qiscans.org",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "i.pinimg.com",
      },
      {
        protocol: "https",
        hostname: "*.pinimg.com",
      },
      {
        protocol: "https",
        hostname: "*.pinterest.com",
      },
      {
        protocol: "https",
        hostname: "cdn.mangabaka.org",
      },
      {
        protocol: "https",
        hostname: "cdn.mangabaka.dev",
      },
      {
        protocol: "https",
        hostname: "images.mangabaka.dev",
      },
    ],
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      "",
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "@radix-ui/react-icons",
      "recharts",
      "@radix-ui/react-accordion",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-context-menu",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "sonner",
      "cmdk",
      "zod",
      "@phosphor-icons/react",
      "framer-motion",
    ],
  },
  async redirects() {
    return [
      { source: "/articles/vnrscans-vs-other-manga-readers", destination: "/articles/mommyscans-vs-other-manga-readers", permanent: true },
      { source: "/login", destination: "/auth", permanent: false },
      { source: "/signup", destination: "/auth", permanent: false },
      { source: "/register", destination: "/auth", permanent: false },
      { source: "/badges", destination: "/profile/badges", permanent: false },
      {
        source: "/series/:slug",
        missing: [
          { type: "host", value: "admin.vnrscans.com" },
          { type: "host", value: "admin.localhost" },
          { type: "host", value: "admin.localhost:3199" },
          { type: "host", value: "admin.localhost:3000" },
        ],
        destination: "/title/:slug",
        permanent: true,
      },
      { source: "/manga/:slug", destination: "/title/:slug", permanent: true },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/sitemap-series-:page.xml",
        destination: "/sitemap-series/:page",
      },
      {
        source: "/sitemap-chapters-:page.xml",
        destination: "/sitemap-chapters/:page",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            // Dev chunks reuse filenames across rebuilds and local previews.
            value: process.env.NODE_ENV === "development" ? "no-store" : "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/favicon.(ico|svg|png)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-XSS-Protection",
            value: "0",
          },
          {
            key: "Content-Security-Policy-Report-Only",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; font-src 'self' https://fonts.gstatic.com data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.vnrscans.com https://graphql.anilist.co; frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://epay.esewa.com.np https://rc-epay.esewa.com.np; object-src 'none'",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
    ];
  },
};

export default withAnalyzer(nextConfig);
