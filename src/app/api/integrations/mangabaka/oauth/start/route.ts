import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { NO_STORE_HEADERS } from "@/lib/security";
import { MANGABAKA_OAUTH_AUTHORIZE_URL } from "@/lib/mangabaka";

export const dynamic = "force-dynamic";

const PKCE_COOKIE_NAME = "mm_mb_oauth_pkce";

function base64Url(buf: Buffer): string {
  return buf.toString("base64url");
}

function signCookiePayload(payloadJson: string): string {
  const secret =
    process.env.MANGABAKA_VAULT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "mommyscans-pkce-cookie-key";
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payloadJson)
    .digest("base64url");
  return `${Buffer.from(payloadJson, "utf8").toString("base64url")}.${sig}`;
}

export async function POST(req: NextRequest) {
  const clientId =
    process.env.MANGABAKA_CLIENT_ID || process.env.NEXT_PUBLIC_MANGABAKA_CLIENT_ID || "";
  if (!clientId) {
    return NextResponse.json(
      {
        error:
          "MangaBaka OAuth Client ID is not configured in environment variables yet. Use your Personal Access Token (mb-...) to connect immediately.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const auth = req.headers.get("authorization") || "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!token || !sbUrl || !sbKey) {
    return NextResponse.json(
      { error: "Sign in to MommyScans before linking MangaBaka." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const sb = createClient(sbUrl, sbKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userRes } = await sb.auth.getUser(token);
  if (!userRes?.user?.id) {
    return NextResponse.json(
      { error: "Session expired. Please sign in again." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(
    crypto.createHash("sha256").update(codeVerifier).digest()
  );
  const state = base64Url(crypto.randomBytes(24));

  const origin = req.nextUrl.origin;
  const redirectUri =
    process.env.MANGABAKA_REDIRECT_URI ||
    `${origin}/api/integrations/mangabaka/oauth/callback`;

  const authUrl = new URL(MANGABAKA_OAUTH_AUTHORIZE_URL);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set(
    "scope",
    "openid profile library.read library.write offline_access"
  );
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  const cookieValue = signCookiePayload(
    JSON.stringify({
      uid: userRes.user.id,
      state,
      verifier: codeVerifier,
      redirectUri,
      exp: Date.now() + 10 * 60 * 1000,
    })
  );

  const res = NextResponse.json(
    { authorizeUrl: authUrl.toString() },
    { headers: NO_STORE_HEADERS }
  );
  res.cookies.set(PKCE_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: "/api/integrations/mangabaka/oauth",
    maxAge: 600,
  });
  return res;
}
