import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { customerAccess, ShipmentError } from "@/lib/logistics/shipments";
import { startShipmentPayment } from "@/lib/logistics/shipmentPayment";

const bodySchema = z.object({}).passthrough();

/** Starts a payment. Anyone who knows the number may pay a shipment; choosing to pay later is for the person who booked. */
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`shipment-pay:${ip}`, TIER_LIMITS.checkout.limit, TIER_LIMITS.checkout.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many payment requests" }, { status: 429 });
  }
  try {
    const parsed = await parseJsonBody(req, bodySchema);
    if (!parsed.success) return parsed.response;
    const { trackingNumber, method, phoneNumber, email, token, phone } = parsed.data as any;
    if (!trackingNumber || !method) return NextResponse.json({ error: "trackingNumber and payment method are required" }, { status: 400 });

    const d = await prisma.delivery.findUnique({
      where: { trackingNumber: String(trackingNumber).trim() },
      include: { company: { select: { slug: true } }, CustomerOrders: { take: 1, select: { consumerId: true, email: true } } },
    });
    if (!d) return NextResponse.json({ error: "Delivery booking not found" }, { status: 404 });
    if (String(method).toUpperCase() === "CASH_ON_DELIVERY") {
      const session = await getAuthSession().catch(() => null);
      const { owner } = await customerAccess(d, { token, phone, user: session?.user as any });
      if (!owner) return NextResponse.json({ error: "Open the link we sent you to change how you pay" }, { status: 403 });
    }
    const base = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;
    const started = await startShipmentPayment({
      companyId: d.companyId, deliveryId: d.id, method, phone: phoneNumber, email,
      returnUrl: `${base}/api/logistics/pay/verify?provider=paystack`,
    });
    return NextResponse.json({ success: true, ...started });
  } catch (error: any) {
    if (error instanceof ShipmentError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[LOGISTICS_PAY_ERROR]", error);
    return NextResponse.json({ error: "Failed to initiate payment" }, { status: 500 });
  }
}
