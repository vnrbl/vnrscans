import { NextResponse } from "next/server";
import { normalizePaymentConfig } from "@/lib/payment-gateways";
import {
  getAllGatewaysServerStatus,
  isAdminUser,
  loadLivePaymentConfig,
} from "@/lib/payment-server";
import { getAuthenticatedUser, getSupabaseAdmin } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const [paymentConfig, gateways] = await Promise.all([
    loadLivePaymentConfig(),
    Promise.resolve(getAllGatewaysServerStatus()),
  ]);

  const defaultStatus = gateways[paymentConfig.defaultGateway] || gateways.stripe;

  return NextResponse.json({
    paymentConfig,
    gateways,
    configured: defaultStatus.configured,
    webhookConfigured: defaultStatus.webhookConfigured,
    mode: defaultStatus.mode,
    provider: paymentConfig.defaultGateway,
  });
}

export async function PUT(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const adminOk = await isAdminUser(user.id);
    if (!adminOk) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const normalized = normalizePaymentConfig(body);

    const admin = getSupabaseAdmin();
    const { error } = await admin.from("site_settings").upsert({
      id: "default",
      payment_config: normalized,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;

    return NextResponse.json({
      saved: true,
      paymentConfig: normalized,
      gateways: getAllGatewaysServerStatus(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to save payment settings." },
      { status: 500 }
    );
  }
}
