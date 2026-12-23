import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendNewUserNotification } from "@/lib/email";
import {
  NO_STORE_HEADERS,
  createRateLimiter,
  getClientIp,
  verifySupabaseBearerUser,
} from "@/lib/security";

const SignupNotifySchema = z.object({
  email: z.string().email().max(254),
  userId: z.string().uuid().optional(),
  username: z.string().max(64).optional(),
});

const ipLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 3, maxEntries: 1000 });
const userLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 2, maxEntries: 1000 });

export async function POST(req: NextRequest) {
  try {
    // Require a valid authenticated Supabase session so anonymous callers cannot spam emails
    const auth = await verifySupabaseBearerUser(req);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    const ip = getClientIp(req);
    if (!ipLimiter.check(ip).allowed || !userLimiter.check(auth.userId).allowed) {
      return NextResponse.json(
        { error: "Too many notification requests." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = SignupNotifySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { email, userId, username } = parsed.data;

    // Prevent notifying on behalf of another user's ID or email address
    if (userId && userId !== auth.userId) {
      return NextResponse.json(
        { error: "User mismatch" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    if (auth.email && email.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json(
        { error: "Email mismatch" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const canonicalEmail = auth.email || email;
    const payload = {
      email: canonicalEmail,
      userId: auth.userId,
      username: username || null,
      created_at: new Date().toISOString(),
    };

    const workerUrl = (process.env.WORKER_URL || process.env.CLOUDFLARE_WORKER_URL || "").trim();
    const webhookSecret = (
      process.env.WEBHOOK_SECRET ||
      process.env.SUPABASE_WEBHOOK_SECRET ||
      ""
    ).trim();

    if (workerUrl) {
      fetch(`${workerUrl.replace(/\/$/, "")}/email/new-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(webhookSecret ? { "x-webhook-secret": webhookSecret } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8_000),
      }).catch(() => {});

      return NextResponse.json({ success: true, via: "worker" }, { headers: NO_STORE_HEADERS });
    }

    sendNewUserNotification({
      email: canonicalEmail,
      username: username || null,
      userId: auth.userId,
      createdAt: new Date().toISOString(),
    }).catch((e) => console.error("[notify-signup] send failed:", e instanceof Error ? e.message : "unknown"));

    return NextResponse.json({ success: true, via: "direct" }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[/api/notify-signup] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Internal error" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
