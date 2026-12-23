import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NO_STORE_HEADERS } from "@/lib/security";
import { COSMETIC_CATALOG, COSMETIC_MAP } from "@/lib/cosmetics/catalog";
import { ACHIEVEMENT_CATALOG } from "@/lib/achievements/catalog";
import { authenticateBearerUser, loadUserCosmeticsState } from "@/lib/cosmetics/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const dynamic = "force-dynamic";

const ManualGrantSchema = z.object({
  targetUserId: z.string().uuid(),
  cosmeticId: z.string().min(1).max(80),
  action: z.enum(["grant", "revoke"]),
  reason: z.string().trim().min(3).max(300),
});

export async function GET(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  if (!auth || !auth.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const targetUserId = req.nextUrl.searchParams.get("userId");
  let userSnapshot = null;
  if (targetUserId && z.string().uuid().safeParse(targetUserId).success) {
    userSnapshot = await loadUserCosmeticsState(targetUserId);
  }

  let auditLogs: unknown[] = [];
  let migrationActive = false;
  try {
    const { data, error } = await (supabaseAdmin as any)
      .from("cosmetic_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error) {
      migrationActive = true;
      auditLogs = data ?? [];
    }
  } catch {
    migrationActive = false;
  }

  return NextResponse.json(
    {
      migrationActive,
      catalog: COSMETIC_CATALOG,
      achievements: ACHIEVEMENT_CATALOG,
      auditLogs,
      userSnapshot,
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  if (!auth || !auth.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const parsed = ManualGrantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid grant payload (reason min 3 chars required)",
        details: parsed.error.flatten(),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!COSMETIC_MAP.has(parsed.data.cosmeticId)) {
    return NextResponse.json(
      { error: "Unknown cosmetic ID" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    // Run as the verified admin so the existing RPC checks the role and logs auth.uid().
    const actor = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: req.headers.get("authorization")! } },
      },
    );
    const { data, error } = await actor.rpc("admin_manage_cosmetic_entitlement", {
      _target_user_id: parsed.data.targetUserId,
      _cosmetic_id: parsed.data.cosmeticId,
      _action: parsed.data.action,
      _reason: parsed.data.reason,
    });
    if (error) {
      return NextResponse.json(
        {
          error:
            "The change could not be recorded. Check your role, the user and the catalogue entry.",
        },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json({ ok: true, result: data }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Database error" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
