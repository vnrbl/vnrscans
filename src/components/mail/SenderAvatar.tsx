"use client";

import React, { useEffect, useState } from "react";
import { CheckSquare, Square } from "lucide-react";
import { getAvatarPalette, getSenderInitials } from "./types";

/**
 * Official MommyScans Mail Brand Logo (`mail.vnrscans.com`).
 * Matches the published BIMI vector crest (`default._bimi.vnrscans.com`) with crisp
 * crimson-and-champagne-gold envelope seal geometry.
 */
export function MailBrandMark({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] shadow-xs select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="40" height="40" rx="10" fill="#B82D42" />
        <rect
          x="1.25"
          y="1.25"
          width="37.5"
          height="37.5"
          rx="8.75"
          stroke="#D9B674"
          strokeOpacity="0.48"
          strokeWidth="1.2"
        />
        {/* Warm Ivory Envelope Sheet */}
        <rect x="7" y="11.5" width="26" height="18" rx="3" fill="#F7F0E2" />
        {/* Envelope Flap Fold */}
        <path
          d="M8.5 13L20 21.2L31.5 13"
          stroke="#B82D42"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Champagne Gold Diamond Crest */}
        <path d="M20 5.6L22.3 7.9L20 10.2L17.7 7.9L20 5.6Z" fill="#D9B674" />
        {/* Precision Monogram M */}
        <path
          d="M14.2 26.6V21.2H16.5L20 24.8L23.5 21.2H25.8V26.6H23.7V23.6L20 27.3L16.3 23.6V26.6H14.2Z"
          fill="#18191D"
        />
      </svg>
    </span>
  );
}

type KnownBrandId =
  | "vnrscans"
  | "resend"
  | "google"
  | "cloudflare"
  | "github"
  | "vercel"
  | "supabase"
  | "discord"
  | "stripe"
  | "apple"
  | "microsoft"
  | "paypal"
  | "patreon";

type PersonalProviderId = "gmail" | "proton" | "outlook" | "icloud" | "yahoo";

const PERSONAL_PROVIDERS: Record<string, PersonalProviderId> = {
  "gmail.com": "gmail",
  "googlemail.com": "gmail",
  "proton.me": "proton",
  "protonmail.com": "proton",
  "protonmail.ch": "proton",
  "pm.me": "proton",
  "outlook.com": "outlook",
  "hotmail.com": "outlook",
  "live.com": "outlook",
  "msn.com": "outlook",
  "icloud.com": "icloud",
  "me.com": "icloud",
  "mac.com": "icloud",
  "yahoo.com": "yahoo",
  "ymail.com": "yahoo",
};

function resolveKnownBrand(domain: string): KnownBrandId | null {
  if (!domain) return null;
  if (domain === "vnrscans.com" || domain.endsWith(".vnrscans.com")) return "vnrscans";
  if (domain === "resend.com" || domain === "resend.dev" || domain.endsWith(".resend.com") || domain.endsWith(".resend.dev")) {
    return "resend";
  }
  if (domain === "google.com" || domain.endsWith(".google.com") || domain === "youtube.com") {
    return "google";
  }
  if (domain === "cloudflare.com" || domain.endsWith(".cloudflare.com")) return "cloudflare";
  if (domain === "github.com" || domain.endsWith(".github.com")) return "github";
  if (domain === "vercel.com" || domain.endsWith(".vercel.com")) return "vercel";
  if (domain === "supabase.com" || domain === "supabase.io" || domain.endsWith(".supabase.co")) {
    return "supabase";
  }
  if (domain === "discord.com" || domain === "discordapp.com") return "discord";
  if (domain === "stripe.com" || domain.endsWith(".stripe.com")) return "stripe";
  if (domain === "apple.com" || domain.endsWith(".apple.com")) return "apple";
  if (domain === "microsoft.com" || domain.endsWith(".microsoft.com")) return "microsoft";
  if (domain === "paypal.com" || domain.endsWith(".paypal.com")) return "paypal";
  if (domain === "patreon.com" || domain.endsWith(".patreon.com")) return "patreon";
  return null;
}

function renderBrandVector(brand: KnownBrandId) {
  switch (brand) {
    case "vnrscans":
      return <MailBrandMark size={36} className="w-full h-full rounded-full overflow-hidden" />;
    case "resend":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#0A0A0C] text-white border border-white/15">
          <svg viewBox="0 0 24 24" className="h-[54%] w-[54%]" fill="currentColor">
            <path d="M6 4.5h6.8c3.1 0 5.2 1.8 5.2 4.6 0 2.1-1.2 3.7-3.1 4.3l3.6 6.1h-3.4l-3.2-5.7H9.1v5.7H6V4.5Zm3.1 2.6v4.3h3.4c1.4 0 2.3-.8 2.3-2.1 0-1.4-.9-2.2-2.3-2.2H9.1Z" />
          </svg>
        </span>
      );
    case "google":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-white border border-black/10">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]">
            <path
              fill="#4285F4"
              d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.89-1.74 2.98-4.3 2.98-7.35Z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.24-2.5c-.9.6-2.04.95-3.38.95-2.6 0-4.8-1.76-5.58-4.12H3.07v2.58A9.99 9.99 0 0 0 12 22Z"
            />
            <path
              fill="#FBBC05"
              d="M6.42 13.91a6.02 6.02 0 0 1 0-3.82V7.51H3.07a9.99 9.99 0 0 0 0 8.98l3.35-2.58Z"
            />
            <path
              fill="#EA4335"
              d="M12 5.97c1.47 0 2.78.5 3.82 1.5l2.86-2.86C16.95 2.99 14.7 2 12 2A9.99 9.99 0 0 0 3.07 7.51l3.35 2.58C7.2 7.73 9.4 5.97 12 5.97Z"
            />
          </svg>
        </span>
      );
    case "cloudflare":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#FFF4E8] border border-[#F6821F]/30">
          <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="#F38020">
            <path d="M17.6 14.8h.6a3.1 3.1 0 0 0 .3-6.18A5.2 5.2 0 0 0 8.5 7.4a3.6 3.6 0 0 0-3.7 3.6c0 .18.02.35.04.52A2.9 2.9 0 0 0 5.4 17h12.2v-2.2Z" />
          </svg>
        </span>
      );
    case "github":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#181717] text-white border border-white/15">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="currentColor">
            <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.15-1.11-1.46-1.11-1.46-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.58 9.58 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
          </svg>
        </span>
      );
    case "vercel":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#000000] text-white border border-white/15">
          <svg viewBox="0 0 24 24" className="h-[52%] w-[52%]" fill="currentColor">
            <path d="M12 4 21 19.6H3L12 4Z" />
          </svg>
        </span>
      );
    case "supabase":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#0F1F18] border border-[#3ECF8E]/35">
          <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="#3ECF8E">
            <path d="M13.5 2.5 5 13.2h6.3l-.8 8.3L19 10.8h-6.3l.8-8.3Z" />
          </svg>
        </span>
      );
    case "discord":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#5865F2] text-white">
          <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor">
            <path d="M19.3 5.3A16.3 16.3 0 0 0 15.2 4l-.2.4a15 15 0 0 1 3.6 1.4 12.6 12.6 0 0 0-13.2 0A15 15 0 0 1 9 4.4L8.8 4a16.3 16.3 0 0 0-4.1 1.3C2.1 9.1 1.4 12.8 1.7 16.5A16.5 16.5 0 0 0 6.7 19l1-1.7a10.6 10.6 0 0 1-1.7-.8l.4-.3a11.7 11.7 0 0 0 11.2 0l.4.3c-.5.3-1.1.6-1.7.8l1 1.7a16.5 16.5 0 0 0 5-2.5c.4-4.2-.7-7.9-3-11.2ZM8.7 14.2c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" />
          </svg>
        </span>
      );
    case "stripe":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#635BFF] text-white font-bold text-[14px]">
          S
        </span>
      );
    case "apple":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#1C1C1E] text-white border border-white/15">
          <svg viewBox="0 0 24 24" className="h-[56%] w-[56%]" fill="currentColor">
            <path d="M16.4 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.1.8-.7 0-1.7-.8-2.8-.7-1.4 0-2.7.8-3.5 2.1-1.5 2.6-.4 6.4 1.1 8.5.7 1 1.6 2.1 2.7 2.1 1.1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.9-1 2.6-2 .8-1.2 1.2-2.3 1.2-2.4-.1 0-2.6-1-2.6-3.5ZM14.3 6.4c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 1.9-.5 2.5-1.2Z" />
          </svg>
        </span>
      );
    case "microsoft":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-white border border-black/10">
          <svg viewBox="0 0 24 24" className="h-[54%] w-[54%]">
            <rect x="3" y="3" width="8.3" height="8.3" fill="#F25022" />
            <rect x="12.7" y="3" width="8.3" height="8.3" fill="#7FBA00" />
            <rect x="3" y="12.7" width="8.3" height="8.3" fill="#00A4EF" />
            <rect x="12.7" y="12.7" width="8.3" height="8.3" fill="#FFB900" />
          </svg>
        </span>
      );
    case "paypal":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#003087] text-white font-bold text-[13px]">
          P
        </span>
      );
    case "patreon":
      return (
        <span className="grid h-full w-full place-items-center rounded-full bg-[#FF424D] text-white font-bold text-[13px]">
          P
        </span>
      );
  }
}

function renderProviderCornerBadge(provider: PersonalProviderId) {
  switch (provider) {
    case "gmail":
      return (
        <span
          title="Gmail sender"
          className="absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full bg-white shadow ring-1 ring-black/15"
        >
          <svg viewBox="0 0 24 24" className="h-[10.5px] w-[10.5px]">
            <path fill="#EA4335" d="M4 6.5 12 12.6 20 6.5V18H4V6.5Z" opacity="0.16" />
            <path
              fill="#EA4335"
              d="M3.5 6.8A1.8 1.8 0 0 1 6.4 5.4L12 9.6l5.6-4.2a1.8 1.8 0 0 1 2.9 1.4V17.5a1.5 1.5 0 0 1-1.5 1.5h-1.8v-7.7L12 15.2l-5.2-3.9V19H5a1.5 1.5 0 0 1-1.5-1.5V6.8Z"
            />
            <path fill="#4285F4" d="M3.5 7.2 6.8 9.7V19H5a1.5 1.5 0 0 1-1.5-1.5V7.2Z" />
            <path fill="#34A853" d="M20.5 7.2 17.2 9.7V19H19a1.5 1.5 0 0 0 1.5-1.5V7.2Z" />
          </svg>
        </span>
      );
    case "proton":
      return (
        <span
          title="Proton Mail sender"
          className="absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full bg-[#6D4AFF] text-white shadow ring-1 ring-black/20"
        >
          <svg viewBox="0 0 24 24" className="h-[10px] w-[10px]" fill="currentColor">
            <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11Zm2.4.7L12 11.7l5.6-4.5H6.4Z" />
          </svg>
        </span>
      );
    case "outlook":
      return (
        <span
          title="Outlook sender"
          className="absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full bg-[#0078D4] text-white text-[8.5px] font-bold shadow ring-1 ring-black/20"
        >
          O
        </span>
      );
    case "icloud":
      return (
        <span
          title="iCloud Mail sender"
          className="absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full bg-[#0A84FF] text-white shadow ring-1 ring-black/20"
        >
          <svg viewBox="0 0 24 24" className="h-[10px] w-[10px]" fill="currentColor">
            <path d="M17.5 18H7.2a4.2 4.2 0 0 1-.5-8.37A5.5 5.5 0 0 1 17.3 9a3.5 3.5 0 0 1 .2 9Z" />
          </svg>
        </span>
      );
    case "yahoo":
      return (
        <span
          title="Yahoo Mail sender"
          className="absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full bg-[#6001D2] text-white text-[8.5px] font-extrabold shadow ring-1 ring-black/20"
        >
          Y
        </span>
      );
  }
}

// Module-level caches so avatar hashes and 404 misses never re-run or flicker
const gravatarHashCache = new Map<string, string>();
const failedImageUrls = new Set<string>();

async function computeSha256Hex(normalizedEmail: string): Promise<string> {
  const cached = gravatarHashCache.get(normalizedEmail);
  if (cached) return cached;
  const data = new TextEncoder().encode(normalizedEmail);
  const buf = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(buf);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  gravatarHashCache.set(normalizedEmail, hex);
  return hex;
}

export interface SenderAvatarProps {
  name?: string | null;
  email?: string | null;
  isDark: boolean;
  size?: "sm" | "md";
  selectable?: boolean;
  checked?: boolean;
  onToggleSelect?: (e: React.MouseEvent) => void;
  ariaLabel?: string;
  className?: string;
}

export function SenderAvatar({
  name,
  email,
  isDark,
  size = "md",
  selectable = false,
  checked = false,
  onToggleSelect,
  ariaLabel,
  className = "",
}: SenderAvatarProps) {
  const cleanEmail = (email || "").trim().toLowerCase();
  const domain = cleanEmail.includes("@") ? cleanEmail.split("@")[1] || "" : "";
  const knownBrand = resolveKnownBrand(domain);
  const personalProvider = PERSONAL_PROVIDERS[domain] || null;

  const [remoteImgUrl, setRemoteImgUrl] = useState<string | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setImgLoaded(false);
    setImgFailed(false);

    if (!cleanEmail || knownBrand) {
      setRemoteImgUrl(null);
      return;
    }

    if (personalProvider) {
      // Personal email address: resolve real Gravatar profile photo via SHA-256
      if (typeof window !== "undefined" && window.crypto?.subtle) {
        void computeSha256Hex(cleanEmail).then((hash) => {
          if (cancelled) return;
          const url = `https://www.gravatar.com/avatar/${hash}?s=80&d=404`;
          if (failedImageUrls.has(url)) {
            setRemoteImgUrl(null);
          } else {
            setRemoteImgUrl(url);
          }
        });
      } else {
        setRemoteImgUrl(null);
      }
      return () => {
        cancelled = true;
      };
    }

    if (domain && domain.includes(".")) {
      // External custom organization domain: server-proxied favicon (IP-private, 7-day cached)
      const url = `/api/mail/sender-icon?domain=${encodeURIComponent(domain)}`;
      if (failedImageUrls.has(url)) {
        setRemoteImgUrl(null);
      } else {
        setRemoteImgUrl(url);
      }
    } else {
      setRemoteImgUrl(null);
    }

    return () => {
      cancelled = true;
    };
  }, [cleanEmail, domain, knownBrand, personalProvider]);

  const dimCls = size === "sm" ? "h-7 w-7 text-[11px]" : "h-9 w-9 text-[12px]";
  const initials = getSenderInitials(name, cleanEmail);
  const palette = getAvatarPalette(cleanEmail || name || "?", isDark);

  const visualInner = checked ? (
    <span className="grid h-full w-full place-items-center rounded-full bg-[var(--adm-accent)] text-white">
      <CheckSquare className="h-4 w-4" />
    </span>
  ) : knownBrand ? (
    renderBrandVector(knownBrand)
  ) : remoteImgUrl && !imgFailed ? (
    <span
      style={imgLoaded ? undefined : palette}
      className={`relative grid h-full w-full place-items-center rounded-full overflow-hidden font-bold ${
        imgLoaded
          ? "border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]"
          : ""
      }`}
    >
      {!imgLoaded && <span>{initials}</span>}
      <img
        src={remoteImgUrl}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setImgLoaded(true)}
        onError={() => {
          failedImageUrls.add(remoteImgUrl);
          setImgFailed(true);
        }}
        className={`${
          personalProvider
            ? "h-full w-full object-cover"
            : "h-[68%] w-[68%] object-contain rounded-xs"
        } ${imgLoaded ? "opacity-100" : "absolute inset-0 opacity-0"}`}
      />
    </span>
  ) : (
    <span
      style={palette}
      className="grid h-full w-full place-items-center rounded-full font-bold"
    >
      {initials}
    </span>
  );

  if (selectable && onToggleSelect) {
    return (
      <button
        type="button"
        onClick={onToggleSelect}
        aria-label={ariaLabel || `Select ${name || cleanEmail}`}
        className={`relative ${dimCls} shrink-0 rounded-full cursor-pointer transition-transform ${className}`}
      >
        <span className={checked ? "block h-full w-full" : "block h-full w-full group-hover:hidden"}>
          {visualInner}
        </span>
        {!checked && (
          <span className="hidden group-hover:grid h-full w-full place-items-center rounded-full border border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] text-[var(--adm-text-secondary)]">
            <Square className="h-4 w-4" />
          </span>
        )}
        {!checked && personalProvider && (
          <span className="group-hover:hidden">{renderProviderCornerBadge(personalProvider)}</span>
        )}
      </button>
    );
  }

  return (
    <span className={`relative inline-block ${dimCls} shrink-0 rounded-full select-none ${className}`}>
      {visualInner}
      {personalProvider && renderProviderCornerBadge(personalProvider)}
    </span>
  );
}
