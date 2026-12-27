import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";
import { escapeMailHtml, MAIL_DOMAIN } from "@/lib/mail-service";

export const dynamic = "force-dynamic";

const RESERVED_LOCAL_PARTS = new Set([
  "postmaster",
  "mailer-daemon",
  "abuse-daemon",
  "hostmaster",
  "root",
]);

const CreateMailboxSchema = z.object({
  localPart: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9._-]{0,62}$/,
      "Use lowercase letters, numbers, dots, hyphens, or underscores (e.g. press, editor, billing)"
    ),
  displayName: z.string().trim().min(1).max(120),
  roleBadge: z.string().trim().min(1).max(48).default("Team"),
  description: z.string().trim().max(300).optional().nullable(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default("#38BDF8"),
  signatureText: z.string().max(1200).optional().default(""),
  forwardTo: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  autoReplyEnabled: z.boolean().optional().default(false),
  autoReplySubject: z.string().trim().max(180).optional().nullable(),
  autoReplyBody: z.string().max(3000).optional().nullable(),
  dailyQuota: z.number().int().min(10).max(10000).optional().default(500),
});

const UpdateMailboxSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().trim().min(1).max(120).optional(),
  roleBadge: z.string().trim().min(1).max(48).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  signatureText: z.string().max(1200).optional(),
  forwardTo: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  autoReplyEnabled: z.boolean().optional(),
  autoReplySubject: z.string().trim().max(180).optional().nullable(),
  autoReplyBody: z.string().max(3000).optional().nullable(),
  isActive: z.boolean().optional(),
  dailyQuota: z.number().int().min(10).max(10000).optional(),
});

function buildSignatureHtml(displayName: string, address: string, text: string, accent: string): string {
  const cleanText = text.trim();
  if (!cleanText) {
    return `<p style="margin:16px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;"><strong>${escapeMailHtml(
      displayName
    )}</strong><br><a href="https://vnrscans.com" style="color:${escapeMailHtml(
      accent
    )};text-decoration:none;">vnrscans.com</a> · ${escapeMailHtml(address)}</p>`;
  }
  return `<div style="margin:16px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.5;">${escapeMailHtml(
    cleanText
  ).replace(/\n/g, "<br>")}</div>`;
}

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const raw = await req.json().catch(() => null);
  const parsed = CreateMailboxSchema.safeParse(raw);
  if (!parsed.success) {
    return adminJson(
      { error: parsed.error.issues[0]?.message || "Invalid mailbox input" },
      400
    );
  }

  const data = parsed.data;
  if (RESERVED_LOCAL_PARTS.has(data.localPart)) {
    return adminJson({ error: `"${data.localPart}" is a reserved RFC system address` }, 400);
  }

  const fullAddress = `${data.localPart}@${MAIL_DOMAIN}`;
  const sigText =
    data.signatureText.trim() ||
    `—\n${data.displayName}\nhttps://vnrscans.com · ${fullAddress}`;
  const sigHtml = buildSignatureHtml(data.displayName, fullAddress, sigText, data.accentColor);

  const { data: created, error } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .insert({
      local_part: data.localPart,
      domain: MAIL_DOMAIN,
      display_name: data.displayName,
      role_badge: data.roleBadge,
      description: data.description || null,
      accent_color: data.accentColor,
      signature_text: sigText,
      signature_html: sigHtml,
      forward_to: data.forwardTo ? data.forwardTo.trim().toLowerCase() : null,
      auto_reply_enabled: data.autoReplyEnabled,
      auto_reply_subject: data.autoReplySubject || null,
      auto_reply_body: data.autoReplyBody || null,
      is_system: false,
      is_active: true,
      daily_quota: data.dailyQuota,
      created_by: guard.auth.userId,
    })
    .select("*")
    .single();

  if (error) {
    const isDup = /duplicate|unique/i.test(error.message);
    return adminJson(
      {
        error: isDup
          ? `${fullAddress} already exists`
          : error.message,
      },
      isDup ? 409 : 500
    );
  }

  return adminJson({ ok: true, mailbox: created }, 201);
}

export async function PATCH(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const raw = await req.json().catch(() => null);
  const parsed = UpdateMailboxSchema.safeParse(raw);
  if (!parsed.success) {
    return adminJson(
      { error: parsed.error.issues[0]?.message || "Invalid mailbox update" },
      400
    );
  }

  const data = parsed.data;
  const { data: existing } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .select("*")
    .eq("id", data.id)
    .maybeSingle();

  if (!existing) {
    return adminJson({ error: "Mailbox not found" }, 404);
  }

  const nextName = data.displayName ?? existing.display_name;
  const nextAccent = data.accentColor ?? existing.accent_color;
  const nextSigText =
    data.signatureText !== undefined ? data.signatureText : existing.signature_text;

  const patch: Record<string, unknown> = {
    display_name: nextName,
    accent_color: nextAccent,
    signature_text: nextSigText,
    signature_html: buildSignatureHtml(nextName, existing.address, nextSigText, nextAccent),
    updated_at: new Date().toISOString(),
  };

  if (data.roleBadge !== undefined) patch.role_badge = data.roleBadge;
  if (data.description !== undefined) patch.description = data.description;
  if (data.forwardTo !== undefined) {
    patch.forward_to = data.forwardTo ? data.forwardTo.trim().toLowerCase() : null;
  }
  if (data.autoReplyEnabled !== undefined) patch.auto_reply_enabled = data.autoReplyEnabled;
  if (data.autoReplySubject !== undefined) patch.auto_reply_subject = data.autoReplySubject;
  if (data.autoReplyBody !== undefined) patch.auto_reply_body = data.autoReplyBody;
  if (data.isActive !== undefined) patch.is_active = data.isActive;
  if (data.dailyQuota !== undefined) patch.daily_quota = data.dailyQuota;

  const { data: updated, error } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .update(patch)
    .eq("id", data.id)
    .select("*")
    .single();

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true, mailbox: updated });
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return adminJson({ error: "Mailbox ID is required" }, 400);

  const { data: existing } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .select("id, address, is_system")
    .eq("id", id)
    .maybeSingle();

  if (!existing) return adminJson({ error: "Mailbox not found" }, 404);
  if (existing.is_system) {
    return adminJson(
      { error: `${existing.address} is a core platform mailbox and cannot be deleted (you may disable or edit it instead).` },
      400
    );
  }

  const { error } = await (supabaseAdmin as any)
    .from("domain_mailboxes")
    .delete()
    .eq("id", id);

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true });
}
