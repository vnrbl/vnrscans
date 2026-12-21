import type { CSSProperties, ComponentType } from "react";
import { Globe, ExternalLink, Copy } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeUrlOrNull } from "@/lib/safe-url";

/* ─── Platform SVG icons ─── */

function DiscordIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

function TwitterIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function InstagramIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
    </svg>
  );
}

function MALIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8.273 7.247v8.56H6.063V10.74L4.43 15.807H2.86L1.2 10.72v5.088H0V7.247h1.744l1.753 5.14 1.689-5.14zm5.344 0h2.273l1.455 5.14 1.407-5.14h2.282v8.56h-1.6V10.367l-1.58 5.44h-1.2l-1.58-5.37v5.37h-1.457zm11.038 7.264v1.296H19.59V7.247h1.637v7.264z" />
    </svg>
  );
}

function AniListIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M6.361 2.943L0 21.056h4.942l1.077-3.133H11.4l1.052 3.133H22.9c.71 0 1.1-.392 1.1-1.1V17.53c0-.71-.39-1.1-1.1-1.1h-6.483V4.045c0-.71-.392-1.1-1.1-1.1h-2.422c-.71 0-1.1.39-1.1 1.1v11.4H9.934L6.361 2.948v-.005zM6.107 14.625l1.681-5.014 1.68 5.014H6.107z" />
    </svg>
  );
}

export type SocialPlatformKey =
  | "social_discord"
  | "social_instagram"
  | "social_twitter"
  | "social_mal"
  | "social_anilist"
  | "social_website";

export type SocialLinksData = {
  social_discord: string;
  social_instagram: string;
  social_twitter: string;
  social_mal: string;
  social_anilist: string;
  social_website: string;
};

type IconComponent = ComponentType<{ className?: string; style?: CSSProperties }>;

type PlatformDef = {
  key: SocialPlatformKey;
  label: string;
  handleLabel: string;
  icon: IconComponent;
  placeholder: string;
  color: string;
  /** Builds a safe profile URL from a bare handle/username. */
  buildProfileUrl?: (handle: string) => string | null;
};

const HANDLE_RE = /^[A-Za-z0-9._-]{1,64}$/;
const ABSOLUTE_HTTP_RE = /^https?:\/\//i;

export const SOCIAL_PLATFORMS: PlatformDef[] = [
  {
    key: "social_discord",
    label: "Discord",
    handleLabel: "Discord username or user ID",
    icon: DiscordIcon,
    placeholder: "username or https://discord.com/users/123...",
    color: "#5865F2",
    buildProfileUrl: (handle) =>
      // Discord profile URLs only work with a numeric user ID.
      /^\d{5,25}$/.test(handle) ? `https://discord.com/users/${handle}` : null,
  },
  {
    key: "social_twitter",
    label: "X / Twitter",
    handleLabel: "X handle",
    icon: TwitterIcon,
    placeholder: "@username or https://x.com/username",
    color: "#1D9BF0",
    buildProfileUrl: (handle) => `https://x.com/${encodeURIComponent(handle)}`,
  },
  {
    key: "social_instagram",
    label: "Instagram",
    handleLabel: "Instagram handle",
    icon: InstagramIcon,
    placeholder: "@username or https://instagram.com/username",
    color: "#E4405F",
    buildProfileUrl: (handle) => `https://www.instagram.com/${encodeURIComponent(handle)}`,
  },
  {
    key: "social_mal",
    label: "MyAnimeList",
    handleLabel: "MAL username",
    icon: MALIcon,
    placeholder: "username or https://myanimelist.net/profile/username",
    color: "#2E51A2",
    buildProfileUrl: (handle) =>
      `https://myanimelist.net/profile/${encodeURIComponent(handle)}`,
  },
  {
    key: "social_anilist",
    label: "AniList",
    handleLabel: "AniList username",
    icon: AniListIcon,
    placeholder: "username or https://anilist.co/user/username",
    color: "#02A9FF",
    buildProfileUrl: (handle) => `https://anilist.co/user/${encodeURIComponent(handle)}`,
  },
  {
    key: "social_website",
    label: "Website",
    handleLabel: "Website URL",
    icon: Globe,
    placeholder: "https://yoursite.com",
    color: "#8B5CF6",
  },
];

function stripHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i, "")
    .replace(/^https?:\/\/(?:www\.)?instagram\.com\//i, "")
    .replace(/^https?:\/\/(?:www\.)?myanimelist\.net\/profile\//i, "")
    .replace(/^https?:\/\/(?:www\.)?anilist\.co\/user\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
}

function displayHandleForUrl(platform: SocialPlatformKey, value: string): string | null {
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/^\/+|\/+$/g, "");
    const first = path.split("/")[0] || "";
    switch (platform) {
      case "social_twitter":
      case "social_instagram":
        return first ? `@${stripHandle(first)}` : null;
      case "social_mal":
        return first === "profile" && path.split("/")[1] ? stripHandle(path.split("/")[1]) : null;
      case "social_anilist":
        return first === "user" && path.split("/")[1] ? stripHandle(path.split("/")[1]) : null;
      case "social_discord":
        return "Discord";
      case "social_website":
        return url.hostname.replace(/^www\./i, "") || value;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export type ResolvedSocialLink = {
  /** Safe absolute URL, or null when the value is a handle that has no profile link. */
  href: string | null;
  /** Human-readable label/handle rendered next to the platform logo. */
  display: string;
};

/**
 * Resolves a stored social value (either an absolute URL or a bare handle) into
 * a safe clickable URL and a readable handle label.
 *
 * Values are never put into `href` directly: URLs go through `safeUrlOrNull`
 * and handles are validated before being encoded into a known platform URL.
 */
export function resolveSocialLink(
  key: SocialPlatformKey,
  rawValue: string | null | undefined
): ResolvedSocialLink | null {
  const raw = (rawValue || "").trim();
  if (!raw) return null;

  const platform = SOCIAL_PLATFORMS.find((p) => p.key === key);

  // Absolute http(s) URLs are accepted after validation.
  if (ABSOLUTE_HTTP_RE.test(raw)) {
    const safe = safeUrlOrNull(raw);
    if (!safe) return { href: null, display: raw };
    const display = displayHandleForUrl(key, safe) || raw;
    return { href: safe, display };
  }

  // Accept schemeless known platform URLs like "x.com/user" or "discord.gg/abc".
  if (
    /^(?:www\.)?(?:x\.com|twitter\.com|instagram\.com|myanimelist\.net|anilist\.co|discord\.gg|discord\.com|discordapp\.com)\/.+/i.test(
      raw
    )
  ) {
    const safe = safeUrlOrNull(`https://${raw}`);
    if (safe) {
      return { href: safe, display: displayHandleForUrl(key, safe) || raw };
    }
  }

  // Website accepts bare domains like `example.com` and upgrades them to https.
  if (key === "social_website") {
    if (!/\s/.test(raw) && /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+([/?#].*)?$/.test(raw)) {
      const withScheme = `https://${raw}`;
      const safe = safeUrlOrNull(withScheme);
      if (safe) {
        return { href: safe, display: raw.replace(/^www\./i, "") };
      }
    }
    return { href: null, display: raw };
  }

  const handle = stripHandle(raw);
  if (!handle || !HANDLE_RE.test(handle)) {
    return { href: null, display: raw };
  }

  const built = platform?.buildProfileUrl?.(handle) || null;
  const safe = built ? safeUrlOrNull(built) : null;

  const display =
    key === "social_twitter" || key === "social_instagram"
      ? `@${handle}`
      : handle;

  return { href: safe, display };
}

type EditorProps = {
  values: Partial<SocialLinksData>;
  onChange: (key: SocialPlatformKey, value: string) => void;
};

/** Edit form for social links — used in profile edit/customize tab */
export function SocialLinksEditor({ values, onChange }: EditorProps) {
  return (
    <div className="space-y-4">
      <div>
        <Label className="text-base font-semibold">Social Links</Label>
        <p className="mt-1 text-sm text-muted-foreground">
          Add your handles or full profile URLs. They appear on your public profile with
          platform logos and become clickable links.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {SOCIAL_PLATFORMS.map((platform) => {
          const Icon = platform.icon;
          return (
            <div
              key={platform.key}
              className="flex items-center gap-3 rounded-xl border border-[var(--border-theme)] bg-[var(--surface-2)]/40 p-2.5"
            >
              <div
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg"
                style={{ backgroundColor: `${platform.color}1a` }}
              >
                <Icon className="h-5 w-5" style={{ color: platform.color }} />
              </div>
              <div className="flex-1 min-w-0">
                <Label
                  htmlFor={platform.key}
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {platform.label}
                </Label>
                <Input
                  id={platform.key}
                  value={values[platform.key] || ""}
                  onChange={(e) => onChange(platform.key, e.target.value)}
                  placeholder={platform.placeholder}
                  aria-label={platform.handleLabel}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type DisplayProps = {
  values: Partial<SocialLinksData>;
  accentColor?: string;
};

async function copyHandleToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

/** Read-only display of social links as clickable logo + handle pills. */
export function SocialLinksDisplay({ values, accentColor = "#8B5CF6" }: DisplayProps) {
  const activeLinks = SOCIAL_PLATFORMS.flatMap((platform) => {
    const resolved = resolveSocialLink(platform.key, values[platform.key]);
    if (!resolved) return [];
    return [{ platform, raw: (values[platform.key] || "").trim(), ...resolved }];
  });

  if (activeLinks.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {activeLinks.map(({ platform, raw, href, display }) => {
        const Icon = platform.icon;
        const iconColor = platform.color || accentColor;
        const isCopyableDiscord = platform.key === "social_discord" && !href;
        const inner = (
          <>
            <span
              className="grid h-5 w-5 shrink-0 place-items-center rounded-full"
              style={{ backgroundColor: `${iconColor}1f` }}
            >
              <Icon className="h-3.5 w-3.5" style={{ color: iconColor }} />
            </span>
            <span className="max-w-[11rem] truncate text-xs font-medium">{display}</span>
            {href ? (
              <ExternalLink className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
            ) : isCopyableDiscord ? (
              <Copy className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
            ) : null}
          </>
        );

        const baseClass =
          "group inline-flex items-center gap-2 rounded-full border border-border/60 bg-secondary/40 px-2.5 py-1 text-foreground transition-all duration-200";

        if (href) {
          return (
            <a
              key={platform.key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`${baseClass} hover:-translate-y-0.5 hover:border-primary/60 hover:bg-secondary/70`}
              title={`${platform.label}: ${raw}`}
              aria-label={`${platform.label}: ${display} (opens in a new tab)`}
            >
              {inner}
            </a>
          );
        }

        if (isCopyableDiscord) {
          return (
            <button
              key={platform.key}
              type="button"
              onClick={() => {
                void copyHandleToClipboard(display).then((ok) => {
                  if (ok) toast.success(`Discord username copied: ${display}`);
                  else toast.error("Could not copy the Discord username");
                });
              }}
              className={`${baseClass} cursor-pointer hover:-translate-y-0.5 hover:border-primary/60 hover:bg-secondary/70`}
              title={`Copy Discord username: ${raw}`}
              aria-label={`Copy Discord username ${display}`}
            >
              {inner}
            </button>
          );
        }

        return (
          <span
            key={platform.key}
            className={`${baseClass} cursor-default text-muted-foreground`}
            title={`${platform.label}: ${raw}`}
          >
            {inner}
          </span>
        );
      })}
    </div>
  );
}
