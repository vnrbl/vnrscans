import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendNewUserNotification } from "@/lib/email";
import { NO_STORE_HEADERS, timingSafeEqualStr } from "@/lib/security";

const WebhookDbPayloadSchema = z.object({
  type: z.string().max(40).optional(),
  table: z.string().max(64).optional(),
  record: z.object({
    id: z.string().uuid(),
    email: z.string().email().max(254),
    raw_user_meta_data: z
      .object({
        username: z.string().max(64).optional(),
      })
      .passthrough()
      .optional(),
    created_at: z.string().max(64).optional(),
  }),
});

const WebhookDirectPayloadSchema = z.object({
  user_id: z.string().uuid(),
  email: z.string().email().max(254),
  username: z.string().max(64).optional(),
});

const NewUserPayloadSchema = z.union([WebhookDbPayloadSchema, WebhookDirectPayloadSchema]);

export async function POST(req: NextRequest) {
  try {
    const webhookSecret = (
      process.env.WEBHOOK_SECRET ||
      process.env.SUPABASE_WEBHOOK_SECRET ||
      ""
    ).trim();

    // Fail closed when webhook secret is not configured
    if (!webhookSecret || webhookSecret.length < 16) {
      return NextResponse.json(
        { error: "Webhook secret is not configured" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const incomingSecret = (
      req.headers.get("x-webhook-secret") ||
      req.headers.get("x-supabase-webhook-secret") ||
      ""
    ).trim();

    if (!incomingSecret || !timingSafeEqualStr(incomingSecret, webhookSecret)) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid or missing webhook secret" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = NewUserPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid webhook payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let email: string;
    let userId: string;
    let username: string | undefined;
    let createdAt: string | undefined;

    if ("record" in parsed.data) {
      email = parsed.data.record.email;
      userId = parsed.data.record.id;
      username = parsed.data.record.raw_user_meta_data?.username;
      createdAt = parsed.data.record.created_at;
    } else {
      email = parsed.data.email;
      userId = parsed.data.user_id;
      username = parsed.data.username;
      createdAt = new Date().toISOString();
    }

    const workerUrl = (process.env.WORKER_URL || process.env.CLOUDFLARE_WORKER_URL || "").trim();
    if (workerUrl) {
      fetch(`${workerUrl.replace(/\/$/, "")}/webhook/new-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": webhookSecret,
        },
        body: JSON.stringify({
          record: { id: userId, email, raw_user_meta_data: { username }, created_at: createdAt },
        }),
        signal: AbortSignal.timeout(8_000),
      }).catch(() => { /* non-blocking */ });

      return NextResponse.json({ success: true, via: "worker" }, { headers: NO_STORE_HEADERS });
    }

    const result = await sendNewUserNotification({
      email,
      username,
      userId,
      createdAt,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: "Notification delivery failed" },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[/api/webhooks/new-user] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Internal error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
