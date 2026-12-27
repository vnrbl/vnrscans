"use client";

import { supabase } from "@/integrations/supabase/client";

export class AdminApiError extends Error {
  status: number;
  conflictUpdatedAt?: string | null;

  constructor(message: string, status: number, conflictUpdatedAt?: string | null) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.conflictUpdatedAt = conflictUpdatedAt;
  }
}

let cachedToken: { token: string; expiresAt: number } | null = null;
let authListenerBound = false;

function ensureAuthListener() {
  if (authListenerBound || typeof window === "undefined") return;
  authListenerBound = true;
  try {
    supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        const expMs = session.expires_at ? session.expires_at * 1000 : Date.now() + 60_000;
        cachedToken = {
          token: session.access_token,
          expiresAt: Math.min(Date.now() + 25_000, expMs - 15_000),
        };
      } else {
        cachedToken = null;
      }
    });
  } catch {
    // ignore listener errors
  }
}

export async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  ensureAuthListener();
  const headers: Record<string, string> = {};
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    headers.Authorization = `Bearer ${cachedToken.token}`;
    return headers;
  }
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      const expMs = session.expires_at ? session.expires_at * 1000 : Date.now() + 60_000;
      cachedToken = {
        token: session.access_token,
        expiresAt: Math.min(Date.now() + 25_000, expMs - 15_000),
      };
      headers.Authorization = `Bearer ${session.access_token}`;
    }
  } catch {
    // session unavailable
  }
  return headers;
}

export async function adminApiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const authHeaders = await getAdminAuthHeaders();
  const mergedHeaders: Record<string, string> = {
    ...authHeaders,
    ...(init.body && !(init.body instanceof FormData)
      ? { "Content-Type": "application/json" }
      : {}),
    ...((init.headers as Record<string, string>) || {}),
  };

  const res = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: mergedHeaders,
  });

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const msg =
      (payload && typeof payload.error === "string" && payload.error) ||
      `Request failed with HTTP ${res.status}`;
    throw new AdminApiError(msg, res.status, payload?.currentUpdatedAt ?? null);
  }

  return payload as T;
}
