import { NextResponse } from "next/server";
import {
  activateVipFromStripeSession,
  getAuthenticatedUser,
  getStripeGatewayConfig,
  stripeRequest,
} from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cfg = getStripeGatewayConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        { error: "Stripe payment gateway is not configured." },
        { status: 503 }
      );
    }

    const body: any = await req.json().catch(() => ({}));
    const sessionId = String(body?.sessionId || "").trim();
    if (!sessionId.startsWith("cs_")) {
      return NextResponse.json({ error: "Invalid Stripe session ID." }, { status: 400 });
    }

    const session = await stripeRequest(
      `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription`,
      "GET"
    );

    const ownerId = String(session?.metadata?.user_id || session?.client_reference_id || "").trim();
    if (ownerId !== user.id) {
      return NextResponse.json({ error: "Session does not belong to your account." }, { status: 403 });
    }

    const paid =
      session.payment_status === "paid" ||
      session.payment_status === "no_payment_required" ||
      session.status === "complete";
    if (!paid) {
      return NextResponse.json(
        { active: false, status: session.payment_status || session.status },
        { status: 200 }
      );
    }

    const result = await activateVipFromStripeSession(session);
    return NextResponse.json({
      active: true,
      planId: result.planId,
      billingCycle: result.billingCycle,
      expiresAt: result.expiresAt,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to verify Stripe checkout session." },
      { status: 500 }
    );
  }
}
