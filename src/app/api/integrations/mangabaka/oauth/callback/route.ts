import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  MANGABAKA_OAUTH_TOKEN_URL,
  getMangaBakaMyProfile,
} from "@/lib/mangabaka";
import {
  encryptMangaBakaSecret,
  writeUserIntegrationsRecord,
} from "@/lib/mangabaka-vault";

export const dynamic = "force-dynamic";

const PKCE_COOKIE_NAME = "mm_mb_oauth_pkce";

function verifyCookiePayload(raw: string): {
  uid: string;
  state: string;
  verifier: string;
  redirectUri: string;
  exp: number;
} | null {
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const secret =
    process.env.MANGABAKA_VAULT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "mommyscans-pkce-cookie-key";
  try {
    const jsonStr = Buffer.from(parts[0], "base64url").toString("utf8");
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(jsonStr)
      .digest("base64url");
    if (
      expectedSig.length !== parts[1].length ||
      !crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(parts[1]))
    ) {
      return null;
    }
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const backUrl = new URL("/profile/integrations", req.nextUrl.origin);
  const clearAndRedirect = (statusParam: string, reason?: string) => {
    backUrl.searchParams.set("mangabaka", statusParam);
    if (reason) backUrl.searchParams.set("reason", reason.slice(0, 140));
    const res = NextResponse.redirect(backUrl, 302);
    res.cookies.delete(PKCE_COOKIE_NAME);
    return res;
  };

  const oauthErr = req.nextUrl.searchParams.get("error");
  if (oauthErr) {
    return clearAndRedirect("error", req.nextUrl.searchParams.get("error_description") || oauthErr);
  }

  const code = req.nextUrl.searchParams.get("code") || "";
  const state = req.nextUrl.searchParams.get("state") || "";
  const cookieRaw = req.cookies.get(PKCE_COOKIE_NAME)?.value || "";
  const session = cookieRaw ? verifyCookiePayload(cookieRaw) : null;

  if (!code || !state || !session || session.state !== state) {
    return clearAndRedirect("error", "Invalid or expired OAuth state");
  }

  const clientId =
    process.env.MANGABAKA_CLIENT_ID || process.env.NEXT_PUBLIC_MANGABAKA_CLIENT_ID || "";
  const clientSecret = process.env.MANGABAKA_CLIENT_SECRET || "";
  if (!clientId) {
    return clearAndRedirect("error", "Missing MangaBaka OAuth client configuration");
  }

  try {
    const form = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: session.redirectUri,
      client_id: clientId,
      code_verifier: session.verifier,
    });
    if (clientSecret) form.set("client_secret", clientSecret);

    const tokRes = await fetch(MANGABAKA_OAUTH_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    });
    const tokJson = (await tokRes.json().catch(() => null)) as any;
    if (!tokRes.ok || !tokJson?.access_token) {
      return clearAndRedirect(
        "error",
        tokJson?.error_description || tokJson?.error || "Token exchange failed"
      );
    }

    const profRes = await getMangaBakaMyProfile({
      kind: "oauth",
      accessToken: String(tokJson.access_token),
    });
    const profObj: any = profRes.data?.data ?? profRes.data ?? {};
    const username =
      String(
        profObj.username ||
          profObj.name ||
          profObj.preferred_username ||
          "mangabaka_reader"
      )
        .replace(/^@/, "")
        .slice(0, 48) || "mangabaka_reader";

    const nowIso = new Date().toISOString();
    const cipher = encryptMangaBakaSecret(session.uid, {
      kind: "oauth",
      accessToken: String(tokJson.access_token),
      refreshToken: tokJson.refresh_token ? String(tokJson.refresh_token) : null,
      expiresAt:
        typeof tokJson.expires_at === "number"
          ? tokJson.expires_at
          : tokJson.expires_in
            ? Math.floor(Date.now() / 1000) + Number(tokJson.expires_in)
            : null,
      username,
      linkedAt: nowIso,
    });

    await writeUserIntegrationsRecord(session.uid, (prev) => {
      const providers =
        prev.providers && typeof prev.providers === "object" ? { ...prev.providers } : {};
      providers.mangabaka = {
        ...(providers.mangabaka || {}),
        connected: true,
        username,
        lastSync: nowIso,
        syncEnabled: providers.mangabaka?.syncEnabled ?? true,
        conflictMode: providers.mangabaka?.conflictMode ?? "RemoteWins",
        syncComments: false,
      };
      return {
        ...prev,
        providers,
        _server_mangabaka_vault: cipher,
      };
    });

    return clearAndRedirect("connected");
  } catch (err: any) {
    return clearAndRedirect("error", err?.message || "OAuth callback failed");
  }
}
