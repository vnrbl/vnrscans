import type { Metadata, Viewport } from "next";
import {
  Inter,
  Barlow_Condensed,
  Lora,
  Roboto,
  JetBrains_Mono,
} from "next/font/google";
import { Providers } from "@/components/Providers";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import { TEMPLATE_CONFIG } from "@/config/template";
import "@/styles.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

// Condensed industrial display face for page/section titles (genre standard)
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-barlow-condensed",
});

// Novel reader faces (previously render-blocking CSS @imports)
const lora = Lora({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lora",
});

const roboto = Roboto({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-roboto",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(TEMPLATE_CONFIG.siteUrl),
  title: `${TEMPLATE_CONFIG.siteName} - ${TEMPLATE_CONFIG.tagline}`,
  description: TEMPLATE_CONFIG.description,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: TEMPLATE_CONFIG.siteName,
    description: TEMPLATE_CONFIG.description,
    type: "website",
    url: TEMPLATE_CONFIG.siteUrl,
  },
  twitter: {
    card: "summary_large_image",
  },
  manifest: "/manifest.webmanifest",
  // Google Search Console verification. Set NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
  // (e.g. "abc123def456") in env to enable the <meta> tag. No-op until then.
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
  icons: {
    icon: [
      { url: "/favicon-32x32.png?v=empress1", sizes: "32x32", type: "image/png" },
      { url: "/favicon-96x96.png?v=empress1", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg?v=empress1", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico?v=empress1",
    apple: [{ url: "/apple-touch-icon.png?v=empress1", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${barlowCondensed.variable} ${lora.variable} ${roboto.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* iOS: enable standalone PWA mode and extend content behind notch */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        {process.env.NEXT_PUBLIC_SUPABASE_URL && (
          <>
            <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />
            <link rel="dns-prefetch" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
          </>
        )}
      </head>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
        <CookieConsentBanner />
      </body>
    </html>
  );
}
