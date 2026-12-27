import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

const SuppressionCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  reason: z
    .enum(["manual_block", "hard_bounce", "spam_complaint", "spoof_attempt"])
    .default("manual_block"),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function POST(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const raw = await req.json().catch(() => null);
  const parsed = SuppressionCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return adminJson({ error: "Valid email address is required" }, 400);
  }

  const { data, error } = await (supabaseAdmin as any)
    .from("mail_suppressions")
    .upsert(
      {
        email: parsed.data.email,
        reason: parsed.data.reason,
        notes: parsed.data.notes || null,
        created_by: guard.auth.userId,
      },
      { onConflict: "email" }
    )
    .select("*")
    .single();

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true, suppression: data }, 201);
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return adminJson({ error: "Suppression ID is required" }, 400);

  const { error } = await (supabaseAdmin as any)
    .from("mail_suppressions")
    .delete()
    .eq("id", id);

  if (error) return adminJson({ error: error.message }, 500);
  return adminJson({ ok: true });
}
