import React from "react";

interface IconProps {
  className?: string;
}

/** Jingle-bell with cranberry holly leaf for Notifications */
export function FestiveBellIcon({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M9 4.5 C6.8 3, 5 4.2, 6.2 6 C7.5 6.4, 8.5 5.5, 9 4.5 Z M15 4.5 C17.2 3, 19 4.2, 17.8 6 C16.5 6.4, 15.5 5.5, 15 4.5 Z"
        fill="#1F6E56"
      />
      <path
        d="M12 6 C8.7 6, 6.8 8.5, 6.4 12.6 C6.1 15.1, 4.5 16.6, 4 17.5 H20 C19.5 16.6, 17.9 15.1, 17.6 12.6 C17.2 8.5, 15.3 6, 12 6 Z"
        stroke="#D9B674"
        strokeWidth="1.65"
        fill="rgba(217, 182, 116, 0.14)"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="4.6" r="1.6" fill="#A52639" />
      <path d="M9.8 18 C10.2 19.6, 11 20.5, 12 20.5 C13 20.5, 13.8 19.6, 14.2 18" stroke="#D9B674" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Ribboned winter bookmark folio for Bookmarks / Library / Catalog */
export function FestiveBookmarkIcon({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M6 3.5 H18 C18.6 3.5, 19 3.9, 19 4.5 V20.5 L12 16.2 L5 20.5 V4.5 C5 3.9, 5.4 3.5, 6 3.5 Z"
        stroke="#D9B674"
        strokeWidth="1.65"
        fill="rgba(165, 38, 57, 0.16)"
        strokeLinejoin="round"
      />
      <path d="M12 7.2 V12.8 M9.6 10 H14.4" stroke="#F7F0E2" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="12" cy="10" r="1.2" fill="#D9B674" />
    </svg>
  );
}

/** Evergreen wreath portrait medallion for Profile */
export function FestiveProfileIcon({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="8.8" stroke="#1F6E56" strokeWidth="2" strokeDasharray="3 1.6" />
      <circle cx="12" cy="9.4" r="2.8" stroke="#D9B674" strokeWidth="1.5" />
      <path d="M7.5 17.2 C8.5 14.8, 10 13.8, 12 13.8 C14 13.8, 15.5 14.8, 16.5 17.2" stroke="#D9B674" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="3.3" r="1.5" fill="#A52639" />
    </svg>
  );
}

/** Holly-and-North-Star sovereign crown for VIP / Shop */
export function FestiveShopCrownIcon({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M3.5 17.5 L5.2 8.2 L9.5 12 L12 5.5 L14.5 12 L18.8 8.2 L20.5 17.5 Z"
        stroke="#D9B674"
        strokeWidth="1.65"
        fill="rgba(217, 182, 116, 0.16)"
        strokeLinejoin="round"
      />
      <line x1="4" y1="20" x2="20" y2="20" stroke="#D9B674" strokeWidth="1.65" strokeLinecap="round" />
      <circle cx="12" cy="13.2" r="1.5" fill="#A52639" />
    </svg>
  );
}

/** Champagne-gold winter star medallion for Rankings / Achievements */
export function FestiveAchievementIcon({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="12" cy="10.2" r="6.8" stroke="#D9B674" strokeWidth="1.65" fill="rgba(16, 60, 47, 0.3)" />
      <path
        d="M12 5.8 L13.1 8.9 L16.3 10.2 L13.1 11.5 L12 14.6 L10.9 11.5 L7.7 10.2 L10.9 8.9 Z"
        fill="#D9B674"
      />
      <path d="M9.2 16.4 L7.8 21.2 L12 19.2 L16.2 21.2 L14.8 16.4" stroke="#A52639" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Sculpted evergreen tree & star icon for the Winter Event Hub (/christmas) */
export function FestiveWinterEventIcon({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M12 2 L13 4.4 L15.4 5.2 L13 6 L12 8.4 L11 6 L8.6 5.2 L11 4.4 Z" fill="#D9B674" />
      <polygon
        points="12,6.8 7,13 17,13"
        fill="rgba(31, 110, 86, 0.35)"
        stroke="#D9B674"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <polygon
        points="12,11 5,18.5 19,18.5"
        fill="rgba(31, 110, 86, 0.35)"
        stroke="#D9B674"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <line x1="12" y1="18.5" x2="12" y2="21.5" stroke="#D9B674" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10.2" cy="15.8" r="1.1" fill="#A52639" />
      <circle cx="13.9" cy="16.2" r="1.1" fill="#F7F0E2" />
    </svg>
  );
}
