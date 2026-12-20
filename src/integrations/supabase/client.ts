import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export const REMEMBER_ME_KEY = "sb-remember-me";

const PLACEHOLDER_URL = "https://placeholder.supabase.co";
const PLACEHOLDER_KEY = "placeholder-anon-key";

function getRawSupabaseEnv() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();

  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  return { url, key };
}

/**
 * Returns true only when real Supabase credentials are configured (not blank or template placeholders).
 * When false, public catalog/reader routes fall back cleanly to the bundled commercial-safe demo catalog.
 */
export function isSupabaseConfigured(): boolean {
  const { url, key } = getRawSupabaseEnv();
  if (!url || !key) return false;
  const lowerUrl = url.toLowerCase();
  const lowerKey = key.toLowerCase();
  if (
    lowerUrl.includes("placeholder.supabase.co") ||
    lowerUrl.includes("your_project_ref") ||
    lowerUrl.includes("your-project") ||
    lowerKey.includes("placeholder") ||
    lowerKey.includes("your_supabase")
  ) {
    return false;
  }
  return lowerUrl.startsWith("http://") || lowerUrl.startsWith("https://");
}

function createSwitchableStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;

  const pick = (): Storage =>
    window.localStorage.getItem(REMEMBER_ME_KEY) === "0"
      ? window.sessionStorage
      : window.localStorage;

  const fallback = (): Storage =>
    pick() === window.localStorage ? window.sessionStorage : window.localStorage;

  return {
    getItem: (key) => pick().getItem(key) ?? fallback().getItem(key),
    setItem: (key, value) => {
      pick().setItem(key, value);
      if (key !== REMEMBER_ME_KEY) fallback().removeItem(key);
    },
    removeItem: (key) => {
      pick().removeItem(key);
      fallback().removeItem(key);
    },
    clear: () => pick().clear(),
    key: (index) => pick().key(index),
    get length() {
      return pick().length;
    },
  };
}

function createSupabaseClient() {
  const { url, key } = getRawSupabaseEnv();
  const configured = isSupabaseConfigured();

  const resolvedUrl = configured ? url : PLACEHOLDER_URL;
  const resolvedKey = configured ? key : PLACEHOLDER_KEY;

  return createClient<Database>(resolvedUrl, resolvedKey, {
    auth: {
      storage: createSwitchableStorage(),
      persistSession: configured,
      autoRefreshToken: configured,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});
