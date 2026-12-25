import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { bookShipment, findLogisticsCompany, ShipmentError } from "@/lib/logistics/shipments";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";

const bodySchema = z.object({}).passthrough();

/** Books a shipment from the website. Prices come from the business's own rates; a booking without one asks for a quote. */
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`shipment-book:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }
  try {
    const parsed = await parseJsonBody(req, bodySchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data as any;
    const company = await findLogisticsCompany(body.companyId || body.companySlug);
    if (!company) return NextResponse.json({ success: false, error: "Business not found" }, { status: 404 });

    const session = await getAuthSession().catch(() => null);
    const booked = await bookShipment({ company, body, user: session?.user as any });
    const { delivery, price } = booked;
    // A repeated submit may come from someone else who typed the same thing, so it gets no key to the booking.
    const token = booked.duplicate && !body.idempotencyKey ? null : buildSignedTrackingToken(company.id, delivery.trackingNumber);
    const query = `tracking=${encodeURIComponent(delivery.trackingNumber)}${token ? `&token=${encodeURIComponent(token)}` : ""}`;
    return NextResponse.json({
      success: true,
      duplicate: booked.duplicate,
      message: booked.duplicate ? "Booking already received" : delivery.status === "REQUESTED" ? "Request received" : "Delivery booked successfully",
      status: delivery.status,
      needsQuote: delivery.totalAmount === null,
      trackingNumber: delivery.trackingNumber,
      trackingToken: token,
      orderNumber: booked.orderId,
      orderId: booked.orderId,
      deliveryId: delivery.id,
      invoiceNumber: booked.invoiceNumber,
      quote: price.priced ? price.quote : null,
      total: delivery.totalAmount,
      currency: company.currency || "KES",
      companySlug: company.slug,
      paymentStatus: delivery.status === "PENDING_PAYMENT" ? "PENDING_PAYMENT" : delivery.status === "REQUESTED" ? "NOT_DUE" : "PAY_ON_DELIVERY",
      checkoutUrl: `/site/${company.slug}/logistics/${delivery.status === "PENDING_PAYMENT" ? "checkout" : "trackorder"}?${query}`,
    });
  } catch (error: any) {
    if (error instanceof ShipmentError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    console.error("[LOGISTICS_BOOK_ERROR]", error);
    return NextResponse.json({ success: false, error: "Your booking could not be saved. Please try again." }, { status: 500 });
  }
}
