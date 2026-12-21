"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  href: string;
}

export interface SpotlightNavbarProps {
  items?: NavItem[];
  className?: string;
  onItemClick?: (item: NavItem, index: number) => void;
  defaultActiveIndex?: number;
}

export function SpotlightNavbar({
  items = [
    { label: "Home", href: "/home" },
    { label: "Browse", href: "/browse" },
    { label: "Rankings", href: "/rankings" },
    { label: "Novels", href: "/novels" },
    { label: "Leaderboard", href: "/leaderboard" },
  ],
  className,
  onItemClick,
  defaultActiveIndex = 0,
}: SpotlightNavbarProps) {
  const navRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  
  const matchedIndex = items.findIndex((item) => {
    if (item.href === "/home") return pathname === "/home" || pathname === "/";
    return pathname.startsWith(item.href);
  });

  const [activeIndex, setActiveIndex] = useState(matchedIndex !== -1 ? matchedIndex : -1);
  const [isHovering, setIsHovering] = useState(false);

  const spotlightX = useRef(0);
  const ambienceX = useRef(0);
  const spotlightRaf = useRef<number | null>(null);
  const ambienceRaf = useRef<number | null>(null);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Lightweight rAF tween (replaces framer-motion's animate) for CSS variables.
  const tweenVar = useCallback(
    (
      nav: HTMLElement,
      prop: string,
      valueRef: React.MutableRefObject<number>,
      rafRef: React.MutableRefObject<number | null>,
      target: number
    ) => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (prefersReducedMotion()) {
        valueRef.current = target;
        nav.style.setProperty(prop, `${target}px`);
        return;
      }
      const from = valueRef.current;
      const startTime = performance.now();
      const duration = 260;
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const value = from + (target - from) * eased;
        valueRef.current = value;
        nav.style.setProperty(prop, `${value}px`);
        if (t < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(step);
    },
    []
  );

  useEffect(() => {
    setActiveIndex(matchedIndex);
  }, [matchedIndex]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    // Pointer move only writes a CSS variable; no React state update per move.
    const handleMouseMove = (e: MouseEvent) => {
      if (spotlightRaf.current !== null) {
        cancelAnimationFrame(spotlightRaf.current);
        spotlightRaf.current = null;
      }
      const rect = nav.getBoundingClientRect();
      const x = e.clientX - rect.left;
      spotlightX.current = x;
      nav.style.setProperty("--spotlight-x", `${x}px`);
    };

    const handleMouseEnter = () => setIsHovering(true);

    const handleMouseLeave = () => {
      setIsHovering(false);
      const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);
      if (activeItem) {
        const navRect = nav.getBoundingClientRect();
        const itemRect = activeItem.getBoundingClientRect();
        const targetX = itemRect.left - navRect.left + itemRect.width / 2;
        tweenVar(nav, "--spotlight-x", spotlightX, spotlightRaf, targetX);
      }
    };

    nav.addEventListener("mousemove", handleMouseMove, { passive: true });
    nav.addEventListener("mouseenter", handleMouseEnter);
    nav.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      nav.removeEventListener("mousemove", handleMouseMove);
      nav.removeEventListener("mouseenter", handleMouseEnter);
      nav.removeEventListener("mouseleave", handleMouseLeave);
      if (spotlightRaf.current !== null) cancelAnimationFrame(spotlightRaf.current);
    };
  }, [activeIndex, tweenVar]);

  // Handle Ambience movement
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);

    if (activeItem) {
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeItem.getBoundingClientRect();
      const targetX = itemRect.left - navRect.left + itemRect.width / 2;
      tweenVar(nav, "--ambience-x", ambienceX, ambienceRaf, targetX);
    }

    return () => {
      if (ambienceRaf.current !== null) cancelAnimationFrame(ambienceRaf.current);
    };
  }, [activeIndex, tweenVar]);

  const handleItemClick = (item: NavItem, index: number) => {
    setActiveIndex(index);
    onItemClick?.(item, index);
  };

  return (
    <div className={cn("relative flex items-center justify-center", className)}>
      <nav
        ref={navRef}
        style={
          {
            "--spotlight-color": "rgba(192, 132, 252, 0.2)",
            "--ambience-color": "rgba(168, 85, 247, 1)",
          } as React.CSSProperties
        }
        className="relative h-10 transition-all duration-300 overflow-hidden bg-transparent"
      >
        <ul className="relative flex items-center h-full px-2 gap-1 z-10">
          {items.map((item, idx) => (
            <li key={idx} className="relative h-full flex items-center justify-center">
              <a
                href={item.href}
                data-index={idx}
                onClick={(e) => {
                  e.preventDefault();
                  handleItemClick(item, idx);
                }}
                className={cn(
                  "px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-colors duration-200 rounded-lg",
                  activeIndex === idx
                    ? "text-white font-bold"
                    : "text-neutral-400 hover:text-white"
                )}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        {/* 1. Moving Spotlight Beam */}
        <div
          className="pointer-events-none absolute bottom-0 left-0 w-full h-full z-[1] transition-opacity duration-300 rounded-lg"
          style={{
            opacity: isHovering ? 1 : 0,
            background: `radial-gradient(120px circle at var(--spotlight-x, 50%) 100%, var(--spotlight-color) 0%, transparent 60%)`,
          }}
        />

        {/* 2. Active Ambience Underline */}
        <div
          className="pointer-events-none absolute bottom-0 left-0 w-full h-[2px] z-[2] transition-opacity duration-300"
          style={{
            opacity: activeIndex >= 0 ? 1 : 0,
            background: `radial-gradient(70px circle at var(--ambience-x, 50%) 0%, var(--ambience-color) 0%, transparent 100%)`,
          }}
        />
      </nav>
    </div>
  );
}
