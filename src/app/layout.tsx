import type { Metadata, Viewport } from "next";
import {
  Inter,
  Barlow_Condensed,
  Montserrat,
  Caveat,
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

// Geometric heavy display face matching HiveToons hero headline & tagline
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  display: "swap",
  variable: "--font-montserrat",
});

// Handwritten script accent face for tilted hero studio signature
const caveat = Caveat({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-caveat",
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
      { url: "/favicon-32x32.png?v=crimson1", sizes: "32x32", type: "image/png" },
      { url: "/favicon-96x96.png?v=crimson1", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg?v=crimson1", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico?v=crimson1",
    apple: [{ url: "/apple-touch-icon.png?v=crimson1", sizes: "180x180" }],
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
      className={`dark ${inter.variable} ${barlowCondensed.variable} ${montserrat.variable} ${caveat.variable} ${lora.variable} ${roboto.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Synchronous pre-paint guard: prevents navbar layout & color theme flash on reload */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement;var nav=localStorage.getItem('template_admin_site_navbar_v1');if(nav!=='spotlight'&&nav!=='sidenav'){nav='${TEMPLATE_CONFIG.defaultNavbar}';}d.setAttribute('data-nav-variant',nav);var themes={'atsu-default':['dark','#0e0e11','#16161a','#1f1f24','#121216','rgba(255,255,255,0.08)','#f4f4f5','#a1a1aa','#818cf8','#38bdf8','#f4f4f5'],'christmas-noir':['dark','#050b09','#0c1714','#12211d','#07100e','rgba(251,191,36,0.16)','#f8fafc','#9db0a9','#e11d48','#10b981','#fbbf24'],'obsidian-violet':['dark','#050508','#0c0c12','#14141d','#0a0a0d','rgba(255,255,255,0.09)','#f8fafc','#a1a1b5','#a855f7','#6366f1','#f472b6'],'pure-oled':['dark','#000000','#09090c','#111116','#040406','rgba(255,255,255,0.09)','#fafafa','#9ca3af','#a855f7','#06b6d4','#f59e0b'],'midnight-cyan':['dark','#040812','#0a1222','#101c33','#070d18','rgba(125,211,252,0.14)','#f0f9ff','#93adc7','#06b6d4','#3b82f6','#e0f2fe'],'crimson-noir':['dark','#090507','#140b10','#1d1017','#0f080b','rgba(251,113,133,0.15)','#fff1f2','#b99aa0','#f43f5e','#fb923c','#fbbf24'],'murim-jade':['dark','#040a08','#0a1612','#10211c','#07110e','rgba(52,211,153,0.14)','#ecfdf5','#8fb0a3','#10b981','#14b8a6','#f59e0b'],'solar-amber':['dark','#0a0804','#151109','#1f190e','#100d07','rgba(251,191,36,0.15)','#fffbeb','#b5a68a','#f59e0b','#ea580c','#fde68a'],'monochrome-studio':['dark','#070709','#111115','#1a1a20','#0a0a0d','rgba(255,255,255,0.12)','#fafafa','#a1a1aa','#e4e4e7','#64748b','#38bdf8'],'clean-paper':['light','#f4f5f8','#ffffff','#eceff5','#eaedf3','rgba(15,23,42,0.12)','#0f172a','#475569','#6d28d9','#0f766e','#d97706']};var raw=localStorage.getItem('readerSettings');var parsed=raw?JSON.parse(raw):{};var key=parsed.colorTheme||'${TEMPLATE_CONFIG.defaultColorTheme}';var t=themes[key]||themes['christmas-noir'];var ok=function(h){return h&&/^#[0-9a-fA-F]{6}$/.test(h);};var isL=function(h){var c=h.slice(1);var r=parseInt(c.slice(0,2),16),g=parseInt(c.slice(2,4),16),b=parseInt(c.slice(4,6),16);return(r*299+g*587+b*114)/1000>180;};var p=ok(parsed.customAccentHex)?parsed.customAccentHex:t[8];var s=ok(parsed.customSecondaryHex)?parsed.customSecondaryHex:t[9];var hi=ok(parsed.customHighlightHex)?parsed.customHighlightHex:t[10];var pfg=isL(p)?'#0a0a0d':'#ffffff';var sfg=isL(s)?'#0a0a0d':'#ffffff';var lm=t[0]==='light';var bs=lm?'rgba(15,23,42,0.08)':'rgba(255,255,255,0.07)';var bst=lm?'rgba(15,23,42,0.22)':'color-mix(in srgb,'+p+' 38%,rgba(255,255,255,0.2))';d.style.setProperty('--bg-canvas',t[1]);d.style.setProperty('--background',t[1]);d.style.setProperty('--card',t[2]);d.style.setProperty('--popover',t[3]);d.style.setProperty('--surface-theme',t[2]);d.style.setProperty('--surface-1',t[2]);d.style.setProperty('--surface-2',t[3]);d.style.setProperty('--surface-3','color-mix(in srgb,'+t[3]+' 88%,'+t[6]+')');d.style.setProperty('--surface-elevated',t[3]);d.style.setProperty('--secondary',t[3]);d.style.setProperty('--muted',t[3]);d.style.setProperty('--input',lm?'#ffffff':'color-mix(in srgb,'+t[2]+' 85%,'+t[6]+' 6%)');d.style.setProperty('--sidebar',t[4]);d.style.setProperty('--border',t[5]);d.style.setProperty('--border-theme',t[5]);d.style.setProperty('--border-subtle',bs);d.style.setProperty('--border-default',t[5]);d.style.setProperty('--border-strong',bst);d.style.setProperty('--foreground',t[6]);d.style.setProperty('--text-primary',t[6]);d.style.setProperty('--card-foreground',t[6]);d.style.setProperty('--popover-foreground',t[6]);d.style.setProperty('--secondary-foreground',t[6]);d.style.setProperty('--muted-foreground',t[7]);d.style.setProperty('--text-muted',t[7]);d.style.setProperty('--primary',p);d.style.setProperty('--primary-foreground',pfg);d.style.setProperty('--accent',p);d.style.setProperty('--accent-foreground',pfg);d.style.setProperty('--ring',p);d.style.setProperty('--accent-hex',p);d.style.setProperty('--accent-primary',p);d.style.setProperty('--accent-soft','color-mix(in srgb,'+p+' 16%,transparent)');d.style.setProperty('--accent-border','color-mix(in srgb,'+p+' 45%,transparent)');d.style.setProperty('--accent-glow','color-mix(in srgb,'+p+' 32%,transparent)');d.style.setProperty('--accent-secondary',s);d.style.setProperty('--accent-secondary-foreground',sfg);d.style.setProperty('--accent-secondary-soft','color-mix(in srgb,'+s+' 16%,transparent)');d.style.setProperty('--accent-secondary-border','color-mix(in srgb,'+s+' 42%,transparent)');d.style.setProperty('--accent-secondary-glow','color-mix(in srgb,'+s+' 28%,transparent)');d.style.setProperty('--accent-highlight',hi);d.style.setProperty('--accent-highlight-soft','color-mix(in srgb,'+hi+' 16%,transparent)');d.style.setProperty('--accent-highlight-border','color-mix(in srgb,'+hi+' 42%,transparent)');d.style.setProperty('--accent-highlight-glow','color-mix(in srgb,'+hi+' 28%,transparent)');d.style.setProperty('--chart-1',p);d.style.setProperty('--chart-2',s);d.style.setProperty('--chart-3',hi);d.style.colorScheme=t[0];d.setAttribute('data-color-theme',key in themes?key:'christmas-noir');d.classList.remove('dark','light');d.classList.add(t[0]);}catch(e){}})();`,
          }}
        />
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
