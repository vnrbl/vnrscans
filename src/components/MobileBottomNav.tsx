"use client";

import {MemberName,MemberPortrait} from "@/components/cosmetics/Identity"
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";
import { ThemeIcon, type ThemeIconName } from "@/components/icons/ThemeIcons";
import { useAuth } from "@/hooks/useAuth";
import { AvatarMedia } from "@/components/profile/AvatarMedia";
import {
  DEFAULT_AVATAR_FRAME,
  PROFILE_SYNC_EVENT,
  loadLocalProfilePrefs,
  type MediaFraming,
} from "@/lib/roles-store";
import { cn } from "@/lib/utils";

/**
 * Floating pill mobile bottom navigation bar (atsu.moe style).
 * Shown on mobile/tablet viewports (< lg) and hidden on desktop.
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarFrame, setAvatarFrame] = useState<MediaFraming>(DEFAULT_AVATAR_FRAME);
  const [displayName, setDisplayName] = useState("Profile");

  useEffect(() => {
    const syncProfile = () => {
      const prefs = loadLocalProfilePrefs(user?.id);
      setAvatarUrl(prefs.avatarUrl || "");
      setAvatarFrame(prefs.avatarFrame || DEFAULT_AVATAR_FRAME);
      if (user) {
        const fallbackName = String(
          user.user_metadata?.username || user.email?.split("@")[0] || "Reader"
        );
        setDisplayName(prefs.displayName || user.user_metadata?.display_name || fallbackName);
      } else {
        setDisplayName("Sign In");
      }
    };
    syncProfile();
    window.addEventListener(PROFILE_SYNC_EVENT, syncProfile);
    return () => window.removeEventListener(PROFILE_SYNC_EVENT, syncProfile);
  }, [user]);

  const isHomeActive = pathname === "/" || pathname === "/home";
  const isExploreActive =
    pathname.startsWith("/browse") ||
    pathname.startsWith("/search") ||
    pathname.startsWith("/rankings");
  const isLibraryActive =
    pathname.startsWith("/library") ||
    pathname.startsWith("/followed") ||
    pathname.startsWith("/reading-history");
  const isCommentsActive = pathname.startsWith("/profile/comments");
  const isProfileActive =
    (pathname.startsWith("/profile") && !isCommentsActive) ||
    pathname.startsWith("/settings");

  const initials = displayName.slice(0, 2).toUpperCase();
  const profileHref = user ? "/profile" : "/auth";

  const navItems: Array<{
    href: string;
    label: string;
    themeIcon: ThemeIconName;
    active: boolean;
  }> = [
    {
      href: "/home",
      label: "Home",
      themeIcon: "home",
      active: isHomeActive,
    },
    {
      href: "/browse",
      label: "Explore",
      themeIcon: "browse",
      active: isExploreActive,
    },
    {
      href: "/library",
      label: "Library",
      themeIcon: "library",
      active: isLibraryActive,
    },
    {
      href: "/profile/comments",
      label: "Comments",
      themeIcon: "comments",
      active: isCommentsActive,
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-md lg:hidden"
    >
      <div className="grid h-[58px] grid-cols-5 items-center rounded-full border border-[var(--border)] bg-[var(--surface-1)]/95 px-2 shadow-lg shadow-black/25 backdrop-blur-md">
        {navItems.map((item) => {
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "mx-auto flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)]",
                item.active
                  ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--surface-2)] hover:text-foreground"
              )}
            >
              <ThemeIcon
                name={item.themeIcon}
                className="h-[21px] w-[21px]"
              />
            </Link>
          );
        })}

        {/* Circular Profile Avatar Button */}
        <Link
          href={profileHref}
          aria-label={user ? `Profile (${displayName})` : "Sign in"}
          aria-current={isProfileActive ? "page" : undefined}
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)]"
        >
          <span
            className={cn(
              "grid h-9 w-9 place-items-center overflow-visible rounded-full bg-[var(--surface-2)] text-[11px] font-semibold text-foreground transition-all",
              isProfileActive
                ? "ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--surface-1)]"
                : "ring-1 ring-[var(--border)] hover:ring-[var(--accent-primary)]"
            )}
          >
            {user && avatarUrl ? (
              <MemberPortrait personal id={user?.id} size={36} avatarUrl={avatarUrl} displayName={displayName} framing={avatarFrame}/>
            ) : user ? (
              initials
            ) : (
              <User className="h-4 w-4 text-[var(--muted-foreground)]" aria-hidden="true" />
            )}
          </span>
        </Link>
      </div>
    </nav>
  );
}
