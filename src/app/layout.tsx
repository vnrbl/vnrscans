import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Providers } from "@/components/Providers";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import { TEMPLATE_CONFIG } from "@/config/template";
import { isAdminHostname } from "@/lib/admin-routing";
import "@/styles/fonts.css";
import "@/styles.css";
import "@/styles/knit-theme.css";

// Force per-request SSR in Cloudflare Workers (workerd) so Next.js never
// shares cross-request I/O promises in its module-scope ResponseCache batcher.
// Public edge caching is managed explicitly via Cache-Control in middleware.ts.
export const dynamic = "force-dynamic";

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
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
  icons: {
    icon: [
      { url: "/brand/opt/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/opt/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    shortcut: "/brand/opt/favicon-32.png",
    apple: [{ url: "/apple-touch-icon.png?v=crimson1", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hdrs = await headers();
  const forwardedHost = (
    hdrs.get("x-forwarded-host") ||
    hdrs.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();
  const isAdminWorkspace =
    hdrs.get("x-admin-workspace") === "1" || isAdminHostname(forwardedHost);

  return (
    <html
      lang="en"
      className="dark"
      data-admin-workspace={isAdminWorkspace ? "true" : undefined}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="dark light" />
        {/* Opt into OS-level Dynamic Type / accessibility text scaling (Modern Web Guidance) */}
        <meta name="text-scale" content="scale" />
        {/* Preload ONLY the universal Inter variable UI/body font; each theme's display WOFF2 loads lazily via @font-face once data-color-theme is stamped pre-paint */}
        <link
          rel="preload"
          href="/fonts/inter-300-800-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Synchronous pre-paint guard: isolates Enterprise Admin Studio (admin.vnrscans.com / /admin) from reader themes & fonts */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement;var loc=window.location;var isAdm=loc.hostname.indexOf('admin.')===0||loc.pathname==='/admin'||loc.pathname.indexOf('/admin/')===0;if(isAdm){var am=localStorage.getItem('mommyscans_admin_ui_theme_v1')||'dark';var rAdm=am;if(am==='system'){rAdm=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';}var al=rAdm==='light';d.setAttribute('data-admin-workspace','true');d.setAttribute('data-admin-theme',rAdm);d.setAttribute('data-admin-theme-pref',am);d.setAttribute('data-custom-cursor','off');d.removeAttribute('data-display-font');d.removeAttribute('data-theme-style');d.removeAttribute('data-color-theme');d.removeAttribute('data-knit-theme');d.removeAttribute('data-knit-texture');d.style.colorScheme=rAdm;d.classList.remove('dark','light');d.classList.add(al?'light':'dark');return;}d.removeAttribute('data-admin-workspace');d.removeAttribute('data-admin-theme');var rc=function(n){var m=document.cookie.match(new RegExp('(?:^|;\\\\s*)'+n+'=([^;]*)'));return m?decodeURIComponent(m[1]):null;};var ccRaw=rc('mommy_cookie_consent');var cc=ccRaw?JSON.parse(ccRaw):null;var cpRaw=cc&&cc.preferences?rc('mommy_prefs'):null;var cprefs=cpRaw?JSON.parse(cc&&cc.preferences?cpRaw:'{}'):{};var curOn=Boolean(cc&&cc.preferences&&cc.customCursor!==false);d.setAttribute('data-custom-cursor',curOn?'on':'off');d.setAttribute('data-cookie-consent',!cc?'pending':(cc.preferences?'accepted':'essential'));var nav=localStorage.getItem('template_admin_site_navbar_v1')||cprefs.nav;if(nav!=='spotlight'&&nav!=='sidenav'){nav='${TEMPLATE_CONFIG.defaultNavbar}';}d.setAttribute('data-nav-variant',nav);var snc=localStorage.getItem('template_sidenav_collapsed_v1');if(snc!=='1'&&snc!=='0'&&cprefs.snc!==undefined){snc=cprefs.snc?'1':'0';}d.setAttribute('data-sidenav-collapsed',snc==='1'?'1':'0');var themes={"obsidian":["dark","#0D0E11","#14161B","#1C1F26","#252932","#101216","#2A2F3A","rgba(255,255,255,0.07)","#20242D","#F2F3F5","#C8CDD8","#969DAB","#C93A28","#F2705C","#FFFFFF","#4F8EF7","#EAB308","#34D399","#60A5FA","#FBBF24","#F87171"],"midnight-oled":["dark","#000000","#0A0B0E","#13151B","#1D2029","#050608","#242833","rgba(255,255,255,0.08)","#191C24","#ECEEF2","#C2C7D1","#9198A8","#C93A28","#F2705C","#FFFFFF","#38BDF8","#F59E0B","#34D399","#38BDF8","#FBBF24","#F87171"],"paper-light":["light","#F7F5F0","#FFFFFF","#EFECE5","#E6E1D6","#F1EEE8","#D8D1C5","rgba(24,25,29,0.08)","#E5E0D6","#18191D","#383B44","#595E6B","#B83322","#A82C1D","#FFFFFF","#1B6B5F","#9A5B06","#166534","#1D4ED8","#92400E","#B91C1C"],"manga-sepia":["light","#F3EAD8","#FAF4E8","#E9DEC7","#DED0B4","#EDE3CE","#CFBE9E","rgba(43,33,24,0.10)","#DFD2B8","#2B2118","#4A3A2B","#655340","#9E3524","#8F2F20","#FFFFFF","#265E4F","#87530E","#1E5E3A","#244C7A","#854D0E","#991B1B"],"nord-frost":["dark","#2E3440","#353C4A","#3E4656","#464F61","#292E39","#4C566A","rgba(236,239,244,0.09)","#434C5E","#ECEFF4","#D8DEE9","#B7C1D3","#88C0D0","#8FCDDD","#1D222B","#81A1C1","#EBCB8B","#A3BE8C","#88C0D0","#EBCB8B","#F29BA3"],"catppuccin-mocha":["dark","#1E1E2E","#242437","#313244","#3B3D52","#181825","#45475A","rgba(205,214,244,0.09)","#34364A","#CDD6F4","#BAC2DE","#A6ADC8","#CBA6F7","#D4B6FA","#11111B","#89B4FA","#F9E2AF","#A6E3A1","#89B4FA","#F9E2AF","#F38BA8"],"catppuccin-latte":["light","#EFF1F5","#FFFFFF","#E6E9EF","#DCE0E8","#E6E9EF","#C4C9D4","rgba(76,79,105,0.10)","#DCE0E8","#383B52","#4C4F69","#5B5F77","#7A2CE0","#6E23CF","#FFFFFF","#1B5BD8","#A4620B","#286E1A","#1B5BD8","#945708","#B91C42"],"dracula":["dark","#21222C","#282A36","#323544","#3C4052","#1C1D26","#44475A","rgba(248,248,242,0.09)","#343746","#F8F8F2","#D7DAE8","#AEB4CF","#BD93F9","#CBA9FA","#1B1C24","#FF8AC8","#F1FA8C","#6CEB91","#8BE9FD","#F1FA8C","#FF7B7B"],"tokyo-night":["dark","#1A1B26","#202230","#292C3E","#33374D","#16161E","#3B4261","rgba(192,202,245,0.09)","#282B3C","#C8D3F5","#B4C0E6","#98A4CC","#7AA2F7","#8FB3FA","#15161E","#BB9AF7","#E0AF68","#9ECE6A","#7DCFFF","#E0AF68","#F7768E"],"gruvbox":["dark","#1D2021","#282828","#32302F","#3C3836","#181A1B","#504945","rgba(235,219,178,0.09)","#3C3836","#EBDBB2","#D5C4A1","#B8A98E","#D79921","#FABD2F","#1D2021","#8EC07C","#FE8019","#B8BB26","#83A598","#FABD2F","#FC7464"],"red-knit":["dark","#5D1521","#48101A","#5B1622","#6E1D2B","#3F0D16","#822A39","rgba(243,229,208,0.16)","#681C29","#FAF2E6","#EAD8C7","#CFAEB0","#A3394A","#F5C2C9","#FFF9F2","#2F6F52","#F3E5D0","#6EE7B7","#93C5FD","#FDE68A","#FDA4AF"],"pine-knit":["dark","#143528","#0F291E","#173D2E","#20503D","#0B2017","#2B5E49","rgba(239,229,210,0.15)","#1D4635","#F4EFE4","#D7E2DA","#A5BFB0","#2B6E53","#8CE0BD","#F9F6EE","#A83344","#EFE5D2","#6EE7B7","#7DD3FC","#FDE68A","#FDA4AF"],"navy-knit":["dark","#14243E","#0F1C31","#182B49","#223B63","#0B1526","#2E4C78","rgba(232,239,250,0.15)","#1E3354","#F0F5FC","#D2DDF0","#A2B5D2","#2F558A","#A9C7F5","#F8FAFF","#D6685E","#E8EFFA","#6EE7B7","#93C5FD","#FCD34D","#FCA5A5"],"nordic-knit":["dark","#273442","#1E2935","#293847","#354759","#19222C","#445A70","rgba(229,236,243,0.15)","#303F4F","#F0F4F8","#D5DFE9","#A8B7C7","#4A6680","#B2D8EE","#F8FBFF","#86B6D0","#E6EDF4","#86EFAC","#93C5FD","#FDE68A","#FCA5A5"],"cream-knit":["light","#E6DAC5","#F7F2E7","#EDE3D1","#DFD2BC","#DDD0B9","#BFA98A","rgba(33,25,19,0.12)","#D4C3A8","#211913","#45372B","#655344","#8B2635","#7C1F2D","#FCF8F2","#6D563E","#9A5B13","#166534","#1E40AF","#92400E","#991B1B"],"atsu-default":["dark","#0E0E11","#16161A","#1F1F24","#2A2A32","#121216","#2E2E36","rgba(255,255,255,0.08)","#232329","#F4F4F5","#D4D4D8","#A1A1AA","#818CF8","#9CA5FA","#0E0E11","#38BDF8","#F4F4F5","#34D399","#38BDF8","#FBBF24","#F87171"],"christmas-ivory":["light","#F7F0E2","#FCF8EF","#EFE6D4","#E5D9C3","#F2E9D8","rgba(16,60,47,0.10)","rgba(16,60,47,0.06)","#E5DCCB","#0B201A","#25443A","#4E635B","#A52639","#8F1E30","#F7F0E2","#103C2F","#8A6421","#105E43","#24568A","#8A5210","#A52639"],"christmas-noir":["dark","#0B201A","#0E2820","#103C2F","#164A3B","#081914","rgba(217,182,116,0.09)","rgba(217,182,116,0.05)","#123127","#F7F0E2","#D4DFDA","#9AB0A7","#A52639","#F28495","#F7F0E2","#1F6E56","#D9B674","#34D399","#7DD3FC","#D9B674","#FB7185"],"obsidian-violet":["dark","#07070B","#0E0E16","#161622","#202030","#0A0A10","#28283A","rgba(255,255,255,0.08)","#1D1D2B","#F8FAFC","#D1D5E5","#A1A1B8","#A855F7","#C084FC","#0B0612","#818CF8","#F472B6","#34D399","#60A5FA","#FBBF24","#F87171"],"midnight-cyan":["dark","#040812","#0A1222","#101C33","#182846","#070D18","#1F3354","rgba(125,211,252,0.12)","#15233B","#F0F9FF","#C8DCF0","#93ADC7","#22D3EE","#67E8F9","#04101A","#60A5FA","#E0F2FE","#34D399","#67E8F9","#FBBF24","#F87171"],"crimson-noir":["dark","#0B0608","#150C10","#1F1218","#2B1921","#0F080C","#38222B","rgba(251,113,133,0.14)","#26161D","#FFF1F2","#E2CCD0","#BA9DA3","#E11D48","#FB7185","#FFFFFF","#FB923C","#FBBF24","#34D399","#60A5FA","#FBBF24","#FB7185"],"murim-jade":["dark","#050B09","#0B1612","#11221C","#183028","#07110E","#203B31","rgba(52,211,153,0.14)","#162A23","#ECFDF5","#BFD7CE","#91B2A5","#10B981","#34D399","#04140E","#2DD4BF","#F59E0B","#34D399","#38BDF8","#FBBF24","#F87171"],"solar-amber":["dark","#0B0905","#15110A","#20190F","#2C2315","#100D07","#382D1D","rgba(251,191,36,0.14)","#271F14","#FFFBEB","#DDD0B6","#B7A88C","#F59E0B","#FBBF24","#161006","#FB923C","#FDE68A","#4ADE80","#60A5FA","#FBBF24","#F87171"],"monochrome-studio":["dark","#09090B","#121216","#1C1C22","#27272F","#0C0C0F","#2E2E38","rgba(255,255,255,0.10)","#22222A","#FAFAFA","#D4D4D8","#A1A1AA","#E4E4E7","#F4F4F5","#09090B","#94A3B8","#38BDF8","#34D399","#38BDF8","#FBBF24","#F87171"]};var alias={'pure-oled':'midnight-oled','clean-paper':'paper-light','mommy-default':'atsu-default'};var rbg={'black':'#000000','graphite':'#14161B','sepia':'#F3EAD8','white':'#FAF9F7'};var raw=localStorage.getItem('readerSettings');var parsed=raw?JSON.parse(raw):{};var key=parsed.colorTheme||cprefs.theme||'${TEMPLATE_CONFIG.defaultColorTheme}';key=alias[key]||key;var tMode=parsed.themeMode||cprefs.themeMode;if(tMode==='system'){var pd=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;key=pd?'obsidian':'paper-light';}if(!themes[key])key='obsidian';var t=themes[key];var ok=function(h){return h&&/^#[0-9a-fA-F]{6}$/.test(h);};var isL=function(h){var c=h.slice(1);var r=parseInt(c.slice(0,2),16),g=parseInt(c.slice(2,4),16),b=parseInt(c.slice(4,6),16);return(r*299+g*587+b*114)/1000>180;};var cp=ok(parsed.customAccentHex);var p=cp?parsed.customAccentHex:t[12];var at=cp?p:t[13];var pfg=cp?(isL(p)?'#0D0E11':'#FFFFFF'):t[14];var s=ok(parsed.customSecondaryHex)?parsed.customSecondaryHex:t[15];var hi=ok(parsed.customHighlightHex)?parsed.customHighlightHex:t[16];var sfg=isL(s)?'#0D0E11':'#FFFFFF';var lm=t[0]==='light';var xmas=key.indexOf('christmas-')===0;var knit=key.slice(-5)==='-knit';var bst=xmas?(lm?'rgba(16,60,47,0.15)':'rgba(217,182,116,0.14)'):knit?t[6]:(lm?'rgba(24,25,29,0.24)':'color-mix(in srgb,'+p+' 38%,rgba(255,255,255,0.22))');d.style.setProperty('--bg-canvas',t[1]);d.style.setProperty('--background',t[1]);d.style.setProperty('--card',t[2]);d.style.setProperty('--popover',t[3]);d.style.setProperty('--surface-theme',t[2]);d.style.setProperty('--surface-1',t[2]);d.style.setProperty('--surface-2',t[3]);d.style.setProperty('--surface-3',t[4]);d.style.setProperty('--surface-elevated',t[3]);d.style.setProperty('--secondary',t[3]);d.style.setProperty('--muted',t[3]);d.style.setProperty('--input',lm?'#FFFFFF':t[3]);d.style.setProperty('--sidebar',t[5]);d.style.setProperty('--sidebar-accent',t[3]);d.style.setProperty('--sidebar-border',t[6]);d.style.setProperty('--sidebar-foreground',t[9]);d.style.setProperty('--sidebar-primary',p);d.style.setProperty('--sidebar-primary-foreground',pfg);d.style.setProperty('--border',t[6]);d.style.setProperty('--border-theme',t[6]);d.style.setProperty('--border-subtle',t[7]);d.style.setProperty('--border-default',t[6]);d.style.setProperty('--border-strong',bst);d.style.setProperty('--divider',t[8]);d.style.setProperty('--foreground',t[9]);d.style.setProperty('--text-primary',t[9]);d.style.setProperty('--text-secondary',t[10]);d.style.setProperty('--card-foreground',t[9]);d.style.setProperty('--popover-foreground',t[9]);d.style.setProperty('--secondary-foreground',t[9]);d.style.setProperty('--muted-foreground',t[11]);d.style.setProperty('--text-muted',t[11]);d.style.setProperty('--primary',p);d.style.setProperty('--primary-foreground',pfg);d.style.setProperty('--accent',p);d.style.setProperty('--accent-text',at);d.style.setProperty('--accent-foreground',pfg);d.style.setProperty('--ring',p);d.style.setProperty('--accent-hex',p);d.style.setProperty('--accent-primary',p);d.style.setProperty('--accent-soft','color-mix(in srgb,'+p+' 14%,transparent)');d.style.setProperty('--accent-border','color-mix(in srgb,'+p+' 42%,transparent)');d.style.setProperty('--accent-glow','color-mix(in srgb,'+p+' 24%,transparent)');d.style.setProperty('--accent-secondary',s);d.style.setProperty('--accent-secondary-foreground',sfg);d.style.setProperty('--accent-secondary-soft','color-mix(in srgb,'+s+' 14%,transparent)');d.style.setProperty('--accent-secondary-border','color-mix(in srgb,'+s+' 40%,transparent)');d.style.setProperty('--accent-secondary-glow','color-mix(in srgb,'+s+' 22%,transparent)');d.style.setProperty('--accent-highlight',hi);d.style.setProperty('--accent-highlight-soft','color-mix(in srgb,'+hi+' 14%,transparent)');d.style.setProperty('--accent-highlight-border','color-mix(in srgb,'+hi+' 40%,transparent)');d.style.setProperty('--accent-highlight-glow','color-mix(in srgb,'+hi+' 22%,transparent)');d.style.setProperty('--status-success',t[17]);d.style.setProperty('--status-info',t[18]);d.style.setProperty('--status-warning',t[19]);d.style.setProperty('--status-danger',t[20]);d.style.setProperty('--reader-canvas-bg',rbg[parsed.readerBgMode]||parsed.readerBgColor||t[1]);d.style.setProperty('--chart-1',p);d.style.setProperty('--chart-2',s);d.style.setProperty('--chart-3',hi);d.style.setProperty('--chart-4',t[17]);d.style.setProperty('--chart-5',t[18]);d.style.colorScheme=t[0];d.style.accentColor=p;var sf={'christmas-noir':'winter','christmas-ivory':'winter','red-knit':'knit','pine-knit':'knit','navy-knit':'knit','nordic-knit':'knit','cream-knit':'knit','paper-light':'literary','manga-sepia':'literary','catppuccin-latte':'literary','murim-jade':'murim','gruvbox':'murim','solar-amber':'murim','tokyo-night':'cyber','dracula':'cyber','nord-frost':'cyber','midnight-cyan':'cyber','catppuccin-mocha':'cyber'}[key]||'sovereign';var df={'obsidian':'barlow-condensed','atsu-default':'barlow-condensed','midnight-oled':'manrope','monochrome-studio':'manrope','crimson-noir':'cinzel','obsidian-violet':'cinzel','solar-amber':'cinzel','christmas-noir':'cormorant-garamond','christmas-ivory':'cormorant-garamond','pine-knit':'cormorant-garamond','dracula':'cormorant-garamond','paper-light':'source-serif-4','manga-sepia':'lora','gruvbox':'lora','red-knit':'lora','navy-knit':'lora','cream-knit':'lora','murim-jade':'noto-serif','catppuccin-latte':'fraunces','catppuccin-mocha':'fraunces','tokyo-night':'space-grotesk','midnight-cyan':'space-grotesk','nord-frost':'space-grotesk','nordic-knit':'space-grotesk'}[key]||'barlow-condensed';d.setAttribute('data-color-theme',key);d.setAttribute('data-theme-mode',t[0]);d.setAttribute('data-theme-style',sf);d.setAttribute('data-display-font',df);if(knit){var kt=parsed.knitTextureStrength||cprefs.knitTexture||'full';d.setAttribute('data-knit-theme','true');d.setAttribute('data-knit-texture',(kt==='subtle'||kt==='minimal')?kt:'full');}else{d.removeAttribute('data-knit-theme');d.removeAttribute('data-knit-texture');}d.classList.remove('dark','light');d.classList.add(t[0]);}catch(e){}})();`,
          }}
        />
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
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Providers initialIsAdminHost={isAdminWorkspace}>{children}</Providers>
        {!isAdminWorkspace ? <CookieConsentBanner /> : null}
      </body>
    </html>
  );
}
