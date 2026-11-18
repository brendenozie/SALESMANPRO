import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import crypto from "crypto";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { PaymentMethodType, PaymentStatus, OrderChannel } from "@prisma/client";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
    if (!PAYSTACK_SECRET_KEY) {
      console.error("[MPESAV1_WEBHOOK_CONFIG_ERROR] PAYSTACK_SECRET_KEY missing");
      return NextResponse.json({ error: "Webhook verification unavailable" }, { status: 500 });
    }

    const rawBody = await req.text();
    const signature = req.headers.get("x-paystack-signature") || "";
    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 400 });
    }

    const expectedSignature = crypto
      .createHmac("sha512", PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest("hex");

    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expectedSignature, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      console.error("❌ Invalid Paystack signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const data = event.data;

    if (event.event === "charge.success") {
      const reference = String(data?.reference || "");
      const amount = Number(data?.amount || 0) / 100;

      const order = reference
        ? await prisma.customerOrder.findFirst({
            where: {
              OR: [{ trackingNumber: reference }, { transactionReference: reference }],
            },
          })
        : null;

      if (order) {
        const expected = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
        if (expected > 0 && amount < expected - 1) {
          console.warn(`[MPESAV1_UNDERPAYMENT] Order ${order.id}: got ${amount}, expected ${expected}`);
          return NextResponse.json({ success: true, warning: "Underpayment flagged" });
        }

        await syncAuthoritativePayment({
          orderId: order.id,
          transactionId: String(data?.id || reference),
          providerTransactionId: String(data?.id || reference),
          internalReference: reference,
          amount,
          currency: data?.currency || "NGN",
          provider: PaymentMethodType.PAYSTACK,
          channel: order.channel || OrderChannel.WEBSITE,
          status: PaymentStatus.COMPLETED,
          companyId: order.companyId,
          metadata: data,
          paidAt: new Date(),
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Paystack webhook error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
