"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type AdminThemePreference = "dark" | "light" | "system";
export type ResolvedAdminTheme = "dark" | "light";

const ADMIN_THEME_STORAGE_KEY = "mommyscans_admin_ui_theme_v1";

type AdminThemeContextValue = {
  preference: AdminThemePreference;
  resolvedTheme: ResolvedAdminTheme;
  setPreference: (pref: AdminThemePreference) => void;
};

const AdminThemeContext = createContext<AdminThemeContextValue>({
  preference: "dark",
  resolvedTheme: "dark",
  setPreference: () => {},
});

function resolveAdminTheme(pref: AdminThemePreference): ResolvedAdminTheme {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

function applyAdminDomAttributes(pref: AdminThemePreference, resolved: ResolvedAdminTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-admin-workspace", "true");
  root.setAttribute("data-admin-theme", resolved);
  root.setAttribute("data-admin-theme-pref", pref);
  root.setAttribute("data-custom-cursor", "off");
  root.removeAttribute("data-display-font");
  root.removeAttribute("data-theme-style");
  root.removeAttribute("data-color-theme");
  root.style.colorScheme = resolved;
  root.classList.remove("dark", "light");
  root.classList.add(resolved);
}

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<AdminThemePreference>("dark");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedAdminTheme>("dark");

  useEffect(() => {
    let saved: AdminThemePreference = "dark";
    try {
      const raw = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
      if (raw === "dark" || raw === "light" || raw === "system") {
        saved = raw;
      }
    } catch {
      // ignore storage failures
    }
    const resolved = resolveAdminTheme(saved);
    setPreferenceState(saved);
    setResolvedTheme(resolved);
    applyAdminDomAttributes(saved, resolved);
  }, []);

  useEffect(() => {
    if (preference !== "system" || typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      const next = mql.matches ? "light" : "dark";
      setResolvedTheme(next);
      applyAdminDomAttributes("system", next);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [preference]);

  const setPreference = useCallback((next: AdminThemePreference) => {
    const resolved = resolveAdminTheme(next);
    setPreferenceState(next);
    setResolvedTheme(resolved);
    try {
      localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
    applyAdminDomAttributes(next, resolved);
  }, []);

  return (
    <AdminThemeContext.Provider value={{ preference, resolvedTheme, setPreference }}>
      {children}
    </AdminThemeContext.Provider>
  );
}

export function useAdminTheme() {
  return useContext(AdminThemeContext);
}
