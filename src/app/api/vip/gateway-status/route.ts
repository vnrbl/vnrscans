import { NextResponse } from "next/server";
import { getStripeGatewayConfig } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getStripeGatewayConfig();
  return NextResponse.json({
    configured: cfg.configured,
    webhookConfigured: cfg.webhookConfigured,
    mode: cfg.mode,
    provider: cfg.provider,
  });
}
