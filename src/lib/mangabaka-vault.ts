import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  MANGABAKA_OAUTH_REVOKE_URL,
  MANGABAKA_OAUTH_TOKEN_URL,
  type MangaBakaAuthCredential,
} from "@/lib/mangabaka";

export type StoredMangaBakaSecret =
  | {
      kind: "pat";
      token: string;
      username: string;
      linkedAt: string;
    }
  | {
      kind: "oauth";
      accessToken: string;
      refreshToken?: string | null;
      expiresAt?: number | null;
      username: string;
      linkedAt: string;
    };

function deriveVaultKey(): Buffer {
  const material =
    process.env.MANGABAKA_VAULT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.REVALIDATE_SECRET ||
    "mommyscans-dev-local-vault-fallback-key";
  return crypto
    .createHash("sha256")
    .update(`mommyscans:mangabaka:vault:v1:${material}`)
    .digest();
}

export function encryptMangaBakaSecret(
  userId: string,
  secret: StoredMangaBakaSecret
): string {
  const key = deriveVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`uid:${userId}`, "utf8"));
  const plaintext = Buffer.from(JSON.stringify(secret), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptMangaBakaSecret(
  userId: string,
  ciphertext: string
): StoredMangaBakaSecret | null {
  if (!ciphertext || typeof ciphertext !== "string" || !ciphertext.startsWith("v1.")) {
    return null;
  }
  const parts = ciphertext.split(".");
  if (parts.length !== 4) return null;
  try {
    const key = deriveVaultKey();
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const enc = Buffer.from(parts[3], "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(`uid:${userId}`, "utf8"));
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(dec);
    if (!parsed || (parsed.kind !== "pat" && parsed.kind !== "oauth")) return null;
    return parsed as StoredMangaBakaSecret;
  } catch {
    return null;
  }
}

export async function readUserIntegrationsRecord(userId: string): Promise<Record<string, any>> {
  const { data } = await supabaseAdmin
    .from("profile_integrations")
    .select("state")
    .eq("user_id", userId)
    .maybeSingle();
  if (data?.state && typeof data.state === "object" && !Array.isArray(data.state)) {
    return { ...(data.state as Record<string, any>) };
  }
  return {};
}

export async function writeUserIntegrationsRecord(
  userId: string,
  updater: (prev: Record<string, any>) => Record<string, any>
): Promise<Record<string, any>> {
  const prev = await readUserIntegrationsRecord(userId);
  const next = updater(prev);
  // Always preserve server-encrypted vault unless updater explicitly set it to null/deleted
  if (
    prev._server_mangabaka_vault &&
    !("_server_mangabaka_vault" in next)
  ) {
    next._server_mangabaka_vault = prev._server_mangabaka_vault;
  }
  if (next._server_mangabaka_vault === null) {
    delete next._server_mangabaka_vault;
  }
  await supabaseAdmin.from("profile_integrations").upsert(
    {
      user_id: userId,
      state: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  return next;
}

// Single-flight refresh lock per userId (MangaBaka OAuth retires refresh tokens with zero grace window)
const inflightRefreshes = new Map<string, Promise<MangaBakaAuthCredential | null>>();

export async function resolveActiveMangaBakaCredential(
  userId: string
): Promise<{
  credential: MangaBakaAuthCredential;
  secret: StoredMangaBakaSecret;
} | null> {
  const state = await readUserIntegrationsRecord(userId);
  const rawCipher = state?._server_mangabaka_vault;
  if (typeof rawCipher !== "string") return null;
  const secret = decryptMangaBakaSecret(userId, rawCipher);
  if (!secret) return null;

  if (secret.kind === "pat") {
    return {
      credential: { kind: "pat", token: secret.token },
      secret,
    };
  }

  // OAuth token: check if still valid (refresh 2 minutes before expiry)
  const nowSec = Math.floor(Date.now() / 1000);
  if (!secret.expiresAt || secret.expiresAt > nowSec + 120) {
    return {
      credential: { kind: "oauth", accessToken: secret.accessToken },
      secret,
    };
  }

  if (!secret.refreshToken) return null;

  const existingRefresh = inflightRefreshes.get(userId);
  if (existingRefresh) {
    const cred = await existingRefresh;
    return cred ? { credential: cred, secret } : null;
  }

  const refreshPromise = (async (): Promise<MangaBakaAuthCredential | null> => {
    try {
      const clientId =
        process.env.MANGABAKA_CLIENT_ID || process.env.NEXT_PUBLIC_MANGABAKA_CLIENT_ID || "";
      const clientSecret = process.env.MANGABAKA_CLIENT_SECRET || "";
      if (!clientId) return null;

      const params = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: secret.refreshToken!,
        client_id: clientId,
      });
      if (clientSecret) params.set("client_secret", clientSecret);

      const res = await fetch(MANGABAKA_OAUTH_TOKEN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: params.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const tok = (await res.json()) as any;
      if (!tok?.access_token) return null;

      const updatedSecret: StoredMangaBakaSecret = {
        kind: "oauth",
        accessToken: String(tok.access_token),
        refreshToken: tok.refresh_token ? String(tok.refresh_token) : secret.refreshToken,
        expiresAt:
          typeof tok.expires_at === "number"
            ? tok.expires_at
            : tok.expires_in
              ? Math.floor(Date.now() / 1000) + Number(tok.expires_in)
              : null,
        username: secret.username,
        linkedAt: secret.linkedAt,
      };
      const newCipher = encryptMangaBakaSecret(userId, updatedSecret);
      await writeUserIntegrationsRecord(userId, (prev) => ({
        ...prev,
        _server_mangabaka_vault: newCipher,
      }));

      return { kind: "oauth", accessToken: updatedSecret.accessToken };
    } catch {
      return null;
    } finally {
      inflightRefreshes.delete(userId);
    }
  })();

  inflightRefreshes.set(userId, refreshPromise);
  const refreshed = await refreshPromise;
  return refreshed ? { credential: refreshed, secret } : null;
}

export async function revokeMangaBakaOAuthIfNeeded(secret: StoredMangaBakaSecret | null) {
  if (!secret || secret.kind !== "oauth" || !secret.refreshToken) return;
  const clientId =
    process.env.MANGABAKA_CLIENT_ID || process.env.NEXT_PUBLIC_MANGABAKA_CLIENT_ID || "";
  const clientSecret = process.env.MANGABAKA_CLIENT_SECRET || "";
  if (!clientId) return;
  try {
    const params = new URLSearchParams({
      token: secret.refreshToken,
      token_type_hint: "refresh_token",
      client_id: clientId,
    });
    if (clientSecret) params.set("client_secret", clientSecret);
    await fetch(MANGABAKA_OAUTH_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      signal: AbortSignal.timeout(5000),
    });
  } catch {}
}
