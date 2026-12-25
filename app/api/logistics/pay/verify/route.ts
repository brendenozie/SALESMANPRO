import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { checkCardPayment, checkMpesaPayment } from "@/lib/logistics/shipmentPayment";
import { shipmentUrl } from "@/lib/logistics/shipmentNotifier";

/** Where a gateway sends the customer back, and what a waiting page asks. The answer always comes from the gateway. */
export async function GET(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }
  try {
    const params = new URL(req.url).searchParams;
    const provider = (params.get("provider") || "").toLowerCase();
    const reference = (params.get("reference") || "").trim();

    if (provider === "paystack" && reference) {
      const result = await checkCardPayment(reference);
      if (!result) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
      const company = await prisma.company.findUnique({ where: { id: result.companyId }, select: { id: true, slug: true } });
      const page = company ? shipmentUrl(company, result.trackingNumber, false) : null;
      const target = page ? new URL(page) : new URL("/", req.nextUrl.origin);
      if (!result.paid) target.pathname = target.pathname.replace(/trackorder$/, "checkout");
      target.searchParams.set("payment", result.paid ? "received" : "failed");
      return NextResponse.redirect(target);
    }

    if (provider === "mpesa" && reference) {
      const d = await prisma.delivery.findUnique({
        where: { trackingNumber: reference },
        select: { CustomerOrders: { take: 1, select: { id: true, transactionReference: true, paymentStatus: true } } },
      });
      const order = d?.CustomerOrders[0];
      if (!order) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
      const paid = order.paymentStatus === "COMPLETED" || (await checkMpesaPayment(order));
      return NextResponse.json({ success: true, paid, status: paid ? "CONFIRMED" : "PENDING_PAYMENT" });
    }
    return NextResponse.json({ error: "Invalid verification parameters" }, { status: 400 });
  } catch (error) {
    console.error("[LOGISTICS_PAY_VERIFY_ERROR]", error);
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}
