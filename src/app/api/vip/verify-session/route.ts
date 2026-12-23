import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  verifyEsewaResponse,
  verifyKhaltiPayment,
  verifyNowpaymentsPayment,
  verifyPaypalOrder,
  verifyRazorpayPaymentLink,
} from "@/lib/payment-server";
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

    const body: any = await req.json().catch(() => ({}));
    const gateway = String(body?.gateway || "stripe").trim().toLowerCase();

    if (gateway === "paypal") {
      const orderId = String(body?.orderId || body?.token || "").trim();
      if (!orderId) return NextResponse.json({ error: "Missing PayPal order token." }, { status: 400 });
      const result = await verifyPaypalOrder(orderId, user.id);
      return NextResponse.json(result);
    }

    if (gateway === "khalti") {
      const pidx = String(body?.pidx || "").trim();
      const purchaseOrderId = body?.purchaseOrderId ? String(body.purchaseOrderId) : null;
      if (!pidx) return NextResponse.json({ error: "Missing Khalti pidx." }, { status: 400 });
      const result = await verifyKhaltiPayment(pidx, purchaseOrderId, user.id);
      return NextResponse.json(result);
    }

    if (gateway === "esewa") {
      const data = String(body?.data || "").trim();
      if (!data) return NextResponse.json({ error: "Missing eSewa verification data." }, { status: 400 });
      const result = await verifyEsewaResponse(data, user.id);
      return NextResponse.json(result);
    }

    if (gateway === "razorpay") {
      const paymentLinkId = String(body?.paymentLinkId || "").trim();
      if (!paymentLinkId) {
        return NextResponse.json({ error: "Missing Razorpay payment link ID." }, { status: 400 });
      }
      const result = await verifyRazorpayPaymentLink(paymentLinkId, user.id);
      return NextResponse.json(result);
    }

    if (gateway === "nowpayments") {
      const paymentId = String(body?.paymentId || "").trim();
      if (!paymentId) {
        return NextResponse.json({ active: false, pending: true });
      }
      const result = await verifyNowpaymentsPayment(paymentId, user.id);
      return NextResponse.json(result);
    }

    if (gateway === "lemonsqueezy") {
      // Lemon Squeezy confirms via webhook asynchronously; tell UI to refresh status
      return NextResponse.json({ active: false, pending: true });
    }

    // Default: Stripe
    const cfg = getStripeGatewayConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        { error: "Stripe payment gateway is not configured." },
        { status: 503 }
      );
    }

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
      session.mode === "subscription" && session.status === "complete" &&
      (session.payment_status === "paid" || session.payment_status === "no_payment_required");
    if (!paid) {
      return NextResponse.json(
        { active: false, status: session.payment_status || session.status },
        { status: 200 }
      );
    }

    const result = await activateVipFromStripeSession(session);
    return NextResponse.json(
      {
        active: true,
        planId: result.planId,
        billingCycle: result.billingCycle,
        expiresAt: result.expiresAt,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[api/vip/verify-session] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to verify payment session." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
