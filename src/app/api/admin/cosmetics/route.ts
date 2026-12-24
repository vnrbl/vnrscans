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
  cosmeticId: z.string().min(1).max(80).optional(),
  cosmeticIds: z.array(z.string().min(1).max(80)).min(1).max(1000).optional(),
  action: z.enum(["grant", "revoke"]),
  reason: z.string().trim().min(3).max(300),
});

interface ProfileRow {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_vip: boolean | null;
  vip_tier: string | null;
}

function sanitizeSearchTerm(raw: string): string {
  return raw.trim().slice(0, 64).replace(/[%_,()\\]/g, "");
}

export async function GET(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  if (!auth || !auth.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const targetUserId = req.nextUrl.searchParams.get("userId");
  const rawQuery = req.nextUrl.searchParams.get("q") || "";
  const safeQuery = sanitizeSearchTerm(rawQuery);

  let userSnapshot = null;
  if (targetUserId && z.string().uuid().safeParse(targetUserId).success) {
    userSnapshot = await loadUserCosmeticsState(targetUserId);
  }

  // Search users by username, display_name, or exact UUID (defaults to 15 most recent)
  let users: ProfileRow[] = [];
  try {
    let query = supabaseAdmin
      .from("profiles")
      .select("user_id, username, display_name, avatar_url, is_vip, vip_tier")
      .order("created_at", { ascending: false })
      .limit(15);

    if (safeQuery) {
      if (z.string().uuid().safeParse(safeQuery).success) {
        query = query.eq("user_id", safeQuery);
      } else {
        query = query.or(`username.ilike.%${safeQuery}%,display_name.ilike.%${safeQuery}%`);
      }
    }

    const { data } = await query;
    users = (data ?? []) as ProfileRow[];
  } catch {
    users = [];
  }

  let auditLogs: Array<Record<string, unknown>> = [];
  let migrationActive = false;
  try {
    const { data, error } = await (supabaseAdmin as any)
      .from("cosmetic_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error) {
      migrationActive = true;
      const rows = (data ?? []) as Array<Record<string, unknown>>;
      const logUserIds = Array.from(
        new Set(rows.map((r) => String(r.target_user_id || "")).filter((id) => z.string().uuid().safeParse(id).success)),
      );
      const profileMap = new Map<string, ProfileRow>();
      if (logUserIds.length > 0) {
        const { data: profRows } = await supabaseAdmin
          .from("profiles")
          .select("user_id, username, display_name, avatar_url, is_vip, vip_tier")
          .in("user_id", logUserIds);
        for (const p of (profRows ?? []) as ProfileRow[]) {
          profileMap.set(p.user_id, p);
        }
      }
      auditLogs = rows.map((r) => {
        const p = profileMap.get(String(r.target_user_id || ""));
        return {
          ...r,
          target_username: p?.username ?? null,
          target_display_name: p?.display_name ?? null,
        };
      });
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
      users,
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

  const requestedIds = Array.from(
    new Set(
      parsed.data.cosmeticIds?.length
        ? parsed.data.cosmeticIds
        : parsed.data.cosmeticId
          ? [parsed.data.cosmeticId]
          : [],
    ),
  );

  if (requestedIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one cosmetic item." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  for (const id of requestedIds) {
    if (!COSMETIC_MAP.has(id)) {
      return NextResponse.json(
        { error: `Unknown cosmetic ID: ${id}` },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  }

  // Skip default items during bulk operations so audit logs stay clean
  const targetIds =
    requestedIds.length > 1
      ? requestedIds.filter((id) => COSMETIC_MAP.get(id)?.eligibilityType !== "default")
      : requestedIds;

  if (targetIds.length === 0) {
    return NextResponse.json(
      { error: "No non-default items to grant or revoke." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Supabase configuration missing on server." },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    // Run as the verified admin so the RPC checks role and logs auth.uid()
    const actor = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: req.headers.get("authorization")! } },
    });

    const failed: Array<{ id: string; error: string }> = [];
    let succeeded = 0;

    if (targetIds.length > 1) {
      const { data: batchRes, error: batchErr } = await actor.rpc(
        "admin_manage_cosmetic_entitlements_batch",
        {
          _target_user_id: parsed.data.targetUserId,
          _cosmetic_ids: targetIds,
          _action: parsed.data.action,
          _reason: parsed.data.reason,
        },
      );
      if (!batchErr && batchRes) {
        succeeded = Number((batchRes as { count?: number }).count ?? targetIds.length);
      } else {
        for (const id of targetIds) {
          const { error } = await actor.rpc("admin_manage_cosmetic_entitlement", {
            _target_user_id: parsed.data.targetUserId,
            _cosmetic_id: id,
            _action: parsed.data.action,
            _reason: parsed.data.reason,
          });
          if (error) failed.push({ id, error: error.message });
          else succeeded += 1;
        }
      }
    } else {
      for (const id of targetIds) {
        const { error } = await actor.rpc("admin_manage_cosmetic_entitlement", {
          _target_user_id: parsed.data.targetUserId,
          _cosmetic_id: id,
          _action: parsed.data.action,
          _reason: parsed.data.reason,
        });
        if (error) {
          failed.push({ id, error: error.message });
        } else {
          succeeded += 1;
        }
      }
    }

    if (succeeded === 0) {
      return NextResponse.json(
        {
          error:
            "The change could not be recorded. Check your role, the user and the catalogue entry.",
          failed,
        },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, count: succeeded, failed },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Database error" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
