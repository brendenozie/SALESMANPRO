import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { isFullyRefundedCharge, syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { getAuthSession } from "@/lib/auth";

/**
 * Manual payment verification route
 * Examples:
 *  - /api/payments/verify?provider=paystack&reference=abc123
 *  - /api/payments/verify?provider=mpesa&checkoutRequestId=xyz456
 */
export async function GET(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const session = await getAuthSession().catch(() => null);
  if (!session?.user) {
    return NextResponse.json(
      { success: false, message: "Unauthorized: Authentication required for manual payment verification" },
      { status: 401 },
    );
  }

  const isAuthorizedForOrder = (order: { companyId?: string | null; email?: string | null; phone?: string | null }) => {
    const user = session.user as any;
    const role = String(user.role || "").toUpperCase();
    if (role === "SUPER_ADMIN") return true;
    if (
      user.companyId &&
      order.companyId &&
      String(user.companyId) === String(order.companyId) &&
      ["ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(role)
    ) {
      return true;
    }
    if (user.email && order.email && String(user.email).trim().toLowerCase() === String(order.email).trim().toLowerCase()) {
      return true;
    }
    return false;
  };
  try {
    const { searchParams } = new URL(req.url);
    const provider = searchParams.get("provider");
    const reference = searchParams.get("reference"); // Paystack
    const checkoutRequestId = searchParams.get("checkoutRequestId"); // M-Pesa

    if (!provider) {
      return NextResponse.json(
        { success: false, message: "Missing provider (paystack/mpesa)" },
        { status: 400 }
      );
    }

    let result: any = null;

    /* -------------------------------------------------------------------------- */
    /*                              PAYSTACK VERIFICATION                         */
    /* -------------------------------------------------------------------------- */
    if (provider === "paystack") {
      if (!reference) {
        return NextResponse.json(
          { success: false, message: "Missing Paystack reference" },
          { status: 400 }
        );
      }

      const paystackCreds = getPlatformPaystackCredentials();
      const PAYSTACK_SECRET_KEY = paystackCreds.secretKey || process.env.PAYSTACK_SECRET_KEY;
      if (!PAYSTACK_SECRET_KEY) {
        throw new Error("Missing Paystack secret key");
      }

      const response = await fetch(
        `https://api.paystack.co/transaction/verify/${reference}`,
        {
          headers: {
            Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
          },
        }
      );

      const data = await response.json();
      if (!response.ok || !data.status) {
        const failureUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/failed`);
        failureUrl.searchParams.set(
          "message",
          `Failed to verify Paystack payment: ${data.message || 'Unknown error'}`
        );
        return NextResponse.redirect(failureUrl);
        // return NextResponse.json(
        //   { success: false, message: "Failed to verify Paystack payment", data },
        //   { status: 400 }
        // );
      }

      const paymentStatus = data.data.status;
      const amount = data.data.amount / 100;
      const transactionId = data.data.id;
      const email = data.data.customer?.email || null;

      // Find order by reference (tracking number or transactionId)
      const order = await prisma.customerOrder.findFirst({
        where: {
          OR: [{ trackingNumber: reference }, { transactionId: reference }],
        },
      });

      if (!order) {
        const failureUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/failed`);
        failureUrl.searchParams.set(
          "message",
          "Order not found for provided Paystack reference"
        );
        return NextResponse.redirect(failureUrl);
      }

      if (!isAuthorizedForOrder(order)) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Not authorized to verify this order" },
          { status: 403 },
        );
      }

      // If payment succeeded, update both order and payment records
      if (await isFullyRefundedCharge(order, { transactionId: String(transactionId), reference })) {
        // The money went back to the customer, so this old confirmation must not reopen the order.
      } else if (paymentStatus === "success") {
        await syncAuthoritativePayment({
          orderId: order.id,
          transactionId: transactionId.toString(),
          providerTransactionId: transactionId.toString(),
          internalReference: reference,
          amount,
          provider: "PAYSTACK",
          channel: order.channel || "WEBSITE",
          status: "COMPLETED",
          companyId: order.companyId,
          paidAt: new Date(),
        });
      } else {
        await prisma.customerOrder.update({
          where: { id: order.id },
          data: { paymentStatus: "FAILED", status: "FAILED" },
        });
      }

      result = {
        provider: "paystack",
        status: paymentStatus,
        amount,
        orderTracking: order.trackingNumber,
      };
    }

    /* -------------------------------------------------------------------------- */
    /*                                M-PESA VERIFICATION                         */
    /* -------------------------------------------------------------------------- */
    else if (provider === "mpesa") {
      if (!checkoutRequestId) {
       const failureUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/failed`);
        failureUrl.searchParams.set("message", "Missing M-Pesa checkoutRequestId");
        return NextResponse.redirect(failureUrl);
          // return NextResponse.json(
          //   { success: false, message: "Missing M-Pesa checkoutRequestId" },
          //   { status: 400 }
          // );
      }

      // Look up the order that was created during STK push
      const order = await prisma.customerOrder.findFirst({
        where: {
          OR: [
            { transactionId: checkoutRequestId },
            { transactionReference: checkoutRequestId },
          ],
        },
      });

      if (!order) {
        const failureUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/failed`);
        failureUrl.searchParams.set(
          "message",
          "Order not found for provided M-Pesa CheckoutRequestID"
        );
        return NextResponse.redirect(failureUrl);
      }

      if (!isAuthorizedForOrder(order)) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Not authorized to verify this order" },
          { status: 403 },
        );
      }

      if (order.paymentStatus === "COMPLETED") {
        result = {
          provider: "mpesa",
          status: "COMPLETED",
          orderTracking: order.trackingNumber,
        };
      } else {
        result = {
          provider: "mpesa",
          status: order.paymentStatus,
          message: "Status from local record (no live query available)",
          orderTracking: order.trackingNumber,
        };
      }
    }

    /* -------------------------------------------------------------------------- */
    /*                                UNKNOWN PROVIDER                            */
    /* -------------------------------------------------------------------------- */
    else {
      const failureUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/failed`);
      failureUrl.searchParams.set("message", "Unsupported provider (use paystack or mpesa)");
      return NextResponse.redirect(failureUrl);
      // return NextResponse.json(
      //   { success: false, message: "Unsupported provider (use paystack or mpesa)" },
      //   { status: 400 }
      // );
    }

    const successUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/success`);
    successUrl.searchParams.set("trackingNumber", result.orderTracking);
    return NextResponse.redirect(successUrl);
    // return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    console.error("Payment verification error:", error);
    const failureUrl = new URL(`${process.env.NEXT_PUBLIC_BASE_URL}/subscription/failed`);
    failureUrl.searchParams.set("message", "Payment verification failed");
    return NextResponse.redirect(failureUrl);
  }
}
