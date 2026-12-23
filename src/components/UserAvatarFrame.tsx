"use client";

import React from "react";

import { AvatarWithDecoration } from "@/components/cosmetics/CosmeticArt";

export interface UserAvatarFrameProps {
  avatarUrl?: string | null;
  avatarFrame?: string | null;
  accentColor?: string | null;
  username?: string | null;
  size?: number;
  className?: string;
}

export function UserAvatarFrame({
  avatarUrl,
  avatarFrame = "none",
  username = "User",
  size = 28,
  className = "",
}: UserAvatarFrameProps) {
  return (
    <AvatarWithDecoration decorationId={avatarFrame} size={size} className={className} staticOnly>
      <img
        alt={username || ""}
        src={avatarUrl || "/cosmetics/fox.svg"}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
      />
    </AvatarWithDecoration>
  );
}
export default UserAvatarFrame;
