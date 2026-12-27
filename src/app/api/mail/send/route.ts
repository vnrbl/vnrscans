import { z } from "zod";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";
import { createRateLimiter } from "@/lib/security";
import { sendDomainEmail } from "@/lib/mail-service";

export const dynamic = "force-dynamic";

const mailSendLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 25,
  maxEntries: 500,
});

const RecipientItemSchema = z.union([
  z.string().trim().min(3).max(320),
  z.object({
    email: z.string().trim().email().max(254),
    name: z.string().trim().max(120).optional().nullable(),
  }),
]);

const SendMailSchema = z.object({
  fromAddress: z.string().trim().email().max(254),
  to: z.array(RecipientItemSchema).max(40).default([]),
  cc: z.array(RecipientItemSchema).max(20).optional().default([]),
  bcc: z.array(RecipientItemSchema).max(20).optional().default([]),
  replyTo: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  subject: z.string().trim().max(200).default("(no subject)"),
  textBody: z.string().max(150_000).optional().default(""),
  htmlBody: z.string().max(250_000).optional().default(""),
  appendSignature: z.boolean().optional().default(true),
  threadId: z.string().uuid().optional().nullable(),
  inReplyToMessageId: z.string().uuid().optional().nullable(),
  saveAsDraft: z.boolean().optional().default(false),
  draftThreadId: z.string().uuid().optional().nullable(),
  attachments: z
    .array(
      z.object({
        filename: z.string().trim().min(1).max(160),
        mimeType: z.string().trim().min(1).max(120),
        base64: z.string().min(1).max(18_000_000),
      })
    )
    .max(8)
    .optional()
    .default([]),
});

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const limit = mailSendLimiter.check(guard.auth.userId);
  if (!limit.allowed) {
    return adminJson({ error: "Rate limit exceeded. Please wait a moment." }, 429);
  }

  const raw = await req.json().catch(() => null);
  const parsed = SendMailSchema.safeParse(raw);
  if (!parsed.success) {
    return adminJson(
      { error: parsed.error.issues[0]?.message || "Invalid email payload" },
      400
    );
  }

  const data = parsed.data;
  try {
    const result = await sendDomainEmail({
      fromAddress: data.fromAddress,
      to: data.to,
      cc: data.cc,
      bcc: data.bcc,
      replyTo: data.replyTo || null,
      subject: data.subject,
      textBody: data.textBody,
      htmlBody: data.htmlBody,
      appendSignature: data.appendSignature,
      threadId: data.threadId || null,
      inReplyToMessageId: data.inReplyToMessageId || null,
      saveAsDraft: data.saveAsDraft,
      draftThreadId: data.draftThreadId || null,
      attachments: data.attachments,
      sentByUserId: guard.auth.userId,
    });

    if (!result.ok) {
      return adminJson({ error: result.error || "Failed to dispatch email" }, 400);
    }

    return adminJson({
      ok: true,
      threadId: result.threadId,
      messageId: result.messageId,
      providerMessageId: result.providerMessageId,
      thread: result.thread ?? null,
      message: result.message ?? null,
      savedAsDraft: data.saveAsDraft,
    });
  } catch (err: any) {
    console.error("[api/mail/send] Unexpected send exception:", err);
    return adminJson(
      { error: err?.message || "Unexpected mail dispatch failure" },
      500
    );
  }
}
