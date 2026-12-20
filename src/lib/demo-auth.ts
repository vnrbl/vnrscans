import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/integrations/supabase/client";

/**
 * Local Demo Admin credentials — ONLY active when Supabase is NOT configured
 * (`!isSupabaseConfigured()`). Automatically disabled the moment real Supabase
 * environment variables are set in `.env.local` or production hosting.
 */
export const DEMO_ADMIN_CREDENTIALS = {
  email: "admin@demo.local",
  username: "admin",
  password: "AdminDemo123!",
  userId: "demo-admin-00000000-0000-0000-0000-000000000001",
} as const;

export const DEMO_AUTH_STORAGE_KEY = "template_demo_admin_session";
export const DEMO_AUTH_EVENT = "template-demo-auth-change";

function buildDemoUser(): User {
  return {
    id: DEMO_ADMIN_CREDENTIALS.userId,
    aud: "authenticated",
    role: "authenticated",
    email: DEMO_ADMIN_CREDENTIALS.email,
    email_confirmed_at: "2026-01-01T00:00:00.000Z",
    phone: "",
    confirmed_at: "2026-01-01T00:00:00.000Z",
    last_sign_in_at: new Date().toISOString(),
    app_metadata: {
      provider: "demo",
      providers: ["demo"],
      roles: ["admin", "moderator", "uploader"],
    },
    user_metadata: {
      username: DEMO_ADMIN_CREDENTIALS.username,
      full_name: "Demo Admin",
      role: "admin",
    },
    identities: [],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: new Date().toISOString(),
    is_anonymous: false,
  } as User;
}

export function getDemoAdminUser(): User | null {
  if (typeof window === "undefined") return null;
  if (isSupabaseConfigured()) return null;
  try {
    return window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY) === "1"
      ? buildDemoUser()
      : null;
  } catch {
    return null;
  }
}

export function isDemoAdminSession(): boolean {
  return Boolean(getDemoAdminUser());
}

export function signInDemoAdmin(
  identifier: string,
  password: string
): { ok: true; user: User } | { ok: false; error: string } {
  if (isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Demo admin login is disabled when Supabase is configured.",
    };
  }

  const normalizedId = identifier.trim().toLowerCase();
  const validId =
    normalizedId === DEMO_ADMIN_CREDENTIALS.username ||
    normalizedId === DEMO_ADMIN_CREDENTIALS.email;

  if (!validId || password !== DEMO_ADMIN_CREDENTIALS.password) {
    return {
      ok: false,
      error: `Invalid demo credentials. Use "${DEMO_ADMIN_CREDENTIALS.email}" (or "${DEMO_ADMIN_CREDENTIALS.username}") and "${DEMO_ADMIN_CREDENTIALS.password}".`,
    };
  }

  const user = buildDemoUser();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DEMO_AUTH_STORAGE_KEY, "1");
      window.localStorage.setItem("vnr_cached_user", JSON.stringify(user));
      window.localStorage.setItem("vnr_is_admin", "true");
      window.localStorage.setItem("vnr_is_mod", "true");
      window.localStorage.setItem("vnr_is_uploader", "true");
      window.dispatchEvent(new Event(DEMO_AUTH_EVENT));
    } catch {}
  }

  return { ok: true, user };
}

export function signOutDemoAdmin(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
    window.localStorage.removeItem("vnr_cached_user");
    window.localStorage.removeItem("vnr_is_admin");
    window.localStorage.removeItem("vnr_is_mod");
    window.localStorage.removeItem("vnr_is_uploader");
    window.dispatchEvent(new Event(DEMO_AUTH_EVENT));
  } catch {}
}
