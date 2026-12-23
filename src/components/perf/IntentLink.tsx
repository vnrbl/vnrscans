"use client";

import React, { useRef } from "react";
import NextLink, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";

type IntentLinkProps = Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  keyof LinkProps
> &
  LinkProps & {
    children?: React.ReactNode;
  };

/**
 * Drop-in wrapper over next/link that disables eager viewport prefetching
 * and prefetches once on user intent (hover, focus, or touchstart) to prevent
 * request storms on dense chapter lists and card grids.
 */
export const IntentLink = React.forwardRef<HTMLAnchorElement, IntentLinkProps>(
  function IntentLink({ href, onMouseEnter, onFocus, onTouchStart, ...rest }, ref) {
    const router = useRouter();
    const prefetchedRef = useRef(false);

    const triggerPrefetch = () => {
      if (prefetchedRef.current) return;
      const target = typeof href === "string" ? href : href.pathname || "";
      if (target && target.startsWith("/")) {
        prefetchedRef.current = true;
        try {
          router.prefetch(target);
        } catch {
          // Ignore prefetch failures on unstable connections
        }
      }
    };

    return (
      <NextLink
        ref={ref}
        href={href}
        prefetch={false}
        onMouseEnter={(e) => {
          triggerPrefetch();
          onMouseEnter?.(e);
        }}
        onFocus={(e) => {
          triggerPrefetch();
          onFocus?.(e);
        }}
        onTouchStart={(e) => {
          triggerPrefetch();
          onTouchStart?.(e);
        }}
        {...rest}
      />
    );
  }
);
