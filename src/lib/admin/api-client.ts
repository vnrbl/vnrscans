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

export async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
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
