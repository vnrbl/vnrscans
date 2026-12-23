import { NextResponse } from "next/server";
import { normalizePaymentConfig } from "@/lib/payment-gateways";
import {
  getAllGatewaysServerStatus,
  isAdminUser,
  loadLivePaymentConfig,
} from "@/lib/payment-server";
import { NO_STORE_HEADERS } from "@/lib/security";
import { getAuthenticatedUser, getSupabaseAdmin } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const [paymentConfig, gateways] = await Promise.all([
    loadLivePaymentConfig(),
    Promise.resolve(getAllGatewaysServerStatus()),
  ]);

  let isAdmin = false;
  if (req.headers.get("authorization")) {
    const user = await getAuthenticatedUser(req).catch(() => null);
    if (user) {
      isAdmin = await isAdminUser(user.id).catch(() => false);
    }
  }

  const defaultStatus = gateways[paymentConfig.defaultGateway] || gateways.stripe;

  if (isAdmin) {
    return NextResponse.json(
      {
        paymentConfig,
        gateways,
        configured: defaultStatus.configured,
        webhookConfigured: defaultStatus.webhookConfigured,
        mode: defaultStatus.mode,
        provider: paymentConfig.defaultGateway,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const publicGateways = Object.fromEntries(
    Object.entries(gateways).map(([id, status]) => [id, { configured: status.configured }])
  );

  return NextResponse.json(
    {
      paymentConfig: {
        country: paymentConfig.country,
        defaultGateway: paymentConfig.defaultGateway,
        enabledGateways: paymentConfig.enabledGateways,
        nprRate: paymentConfig.nprRate,
        inrRate: paymentConfig.inrRate,
      },
      gateways: publicGateways,
      configured: defaultStatus.configured,
      provider: paymentConfig.defaultGateway,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function PUT(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
    }
    const adminOk = await isAdminUser(user.id);
    if (!adminOk) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const body = await req.json().catch(() => ({}));
    const normalized = normalizePaymentConfig(body);

    const admin = getSupabaseAdmin();
    const { error } = await admin.from("site_settings").upsert({
      id: "global",
      payment_config: normalized,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;

    return NextResponse.json(
      {
        saved: true,
        paymentConfig: normalized,
        gateways: getAllGatewaysServerStatus(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[api/vip/gateway-status] PUT error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to save payment settings." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
