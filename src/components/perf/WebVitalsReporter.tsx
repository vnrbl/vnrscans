"use client";

import { useEffect, useRef } from "react";
import { useReportWebVitals } from "next/web-vitals";
import {
  COOKIE_CONSENT_EVENT,
  performanceCookiesAllowed,
} from "@/lib/cookie-settings";

type RumEvent = {
  name: string;
  value: number;
  rating: string;
  routeGroup: string;
  navType?: string;
  deviceMemoryBucket?: string;
  coresBucket?: string;
  effectiveType?: string;
};

const SESSION_SAMPLE_KEY = "vnr_rum_sampled";
const SAMPLE_RATE = 0.1;

function mapRouteGroup(pathname: string): string {
  if (pathname === "/" || pathname === "") return "/";
  if (pathname === "/home") return "/home";
  if (pathname.startsWith("/browse")) return "/browse";
  if (pathname.startsWith("/novels")) return "/novels";
  if (pathname.startsWith("/rankings")) return "/rankings";
  if (pathname.startsWith("/search")) return "/search";
  if (pathname.startsWith("/tags")) return "/tags";
  if (pathname.startsWith("/vip")) return "/vip";
  if (pathname.startsWith("/library") || pathname.startsWith("/followed") || pathname.startsWith("/reading-history")) {
    return "/library";
  }
  if (pathname.startsWith("/profile")) return "/profile";
  if (pathname.startsWith("/admin")) return "/admin";
  if (/^\/title\/[^/]+\/[^/]+/.test(pathname)) return "/title/[slug]/[chapter]";
  if (/^\/title\/[^/]+/.test(pathname)) return "/title/[slug]";
  return "/other";
}

function getDeviceBuckets() {
  if (typeof navigator === "undefined") return {};
  const nav = navigator as unknown as {
    deviceMemory?: number;
    hardwareConcurrency?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  const mem = nav.deviceMemory;
  const cores = nav.hardwareConcurrency;
  return {
    deviceMemoryBucket:
      typeof mem !== "number" ? "unknown" : mem <= 2 ? "<=2" : mem <= 4 ? "3-4" : "8+",
    coresBucket:
      typeof cores !== "number" ? "unknown" : cores <= 2 ? "<=2" : cores <= 4 ? "3-4" : cores <= 8 ? "5-8" : "8+",
    effectiveType: nav.connection?.effectiveType || "unknown",
    saveData: Boolean(nav.connection?.saveData),
  };
}

/**
 * Privacy-safe, 10%-sampled Real-User Monitoring (Core Web Vitals).
 * Never transmits raw URLs, slugs, query strings, user IDs, or reading history.
 */
export function WebVitalsReporter() {
  const queueRef = useRef<RumEvent[]>([]);
  const enabledRef = useRef<boolean | null>(null);

  const isSampled = () => {
    if (typeof window === "undefined") return false;
    // Strictly enforce real cookie consent: zero telemetry beacons unless performance cookies are accepted
    if (!performanceCookiesAllowed()) {
      queueRef.current = [];
      return false;
    }
    if (enabledRef.current !== null) return enabledRef.current;
    const buckets = getDeviceBuckets();
    if (buckets.saveData) {
      enabledRef.current = false;
      return false;
    }
    try {
      const existing = window.sessionStorage.getItem(SESSION_SAMPLE_KEY);
      if (existing === "1" || existing === "0") {
        enabledRef.current = existing === "1";
        return enabledRef.current;
      }
      const picked = Math.random() < SAMPLE_RATE;
      window.sessionStorage.setItem(SESSION_SAMPLE_KEY, picked ? "1" : "0");
      enabledRef.current = picked;
      return picked;
    } catch {
      enabledRef.current = false;
      return false;
    }
  };

  useReportWebVitals((metric) => {
    if (!isSampled()) return;
    if (!["LCP", "INP", "CLS", "TTFB", "FCP"].includes(metric.name)) return;
    const buckets = getDeviceBuckets();
    const routeGroup = mapRouteGroup(window.location.pathname);
    queueRef.current.push({
      name: metric.name,
      value: Math.round(metric.name === "CLS" ? metric.value * 10000 : metric.value) / (metric.name === "CLS" ? 10000 : 1),
      rating: metric.rating || "good",
      routeGroup,
      navType: metric.navigationType || "navigate",
      deviceMemoryBucket: buckets.deviceMemoryBucket,
      coresBucket: buckets.coresBucket,
      effectiveType: buckets.effectiveType,
    });
    if (queueRef.current.length >= 6) {
      const payload = JSON.stringify({ events: queueRef.current.splice(0, 6) });
      try {
        navigator.sendBeacon?.("/api/rum", new Blob([payload], { type: "application/json" }));
      } catch {
        // Ignore beacon errors when blocked or unloading
      }
    }
  });

  useEffect(() => {
    const flush = () => {
      if (!queueRef.current.length) return;
      if (!performanceCookiesAllowed()) {
        queueRef.current = [];
        return;
      }
      const payload = JSON.stringify({ events: queueRef.current.splice(0, 10) });
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon("/api/rum", new Blob([payload], { type: "application/json" }));
        }
      } catch {
        // Ignore beacon errors when blocked or unloading
      }
    };
    const onConsentUpdate = () => {
      if (!performanceCookiesAllowed()) {
        queueRef.current = [];
        enabledRef.current = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsentUpdate);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, onConsentUpdate);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  return null;
}
