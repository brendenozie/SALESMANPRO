import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { isFullyRefundedCharge, syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { SERVICE_BASE_SELECT, serviceBaseForCompany } from "@/lib/services/storefrontBase";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { getAuthSession } from "@/lib/auth";
import { getCorsHeaders } from "@/lib/cors";

// ---------------------------
// GLOBAL CORS HEADERS
// ---------------------------
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

// ---------------------------
// OPTIONS (PRE-FLIGHT)
// ---------------------------
export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}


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
  const hostHeader = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const protoHeader = req.headers.get("x-forwarded-proto") || "https";
  const resolvedBaseUrl = hostHeader && !hostHeader.includes("localhost") && !hostHeader.includes("127.0.0.1")
    ? `${protoHeader}://${hostHeader}`
    : (process.env.NEXT_PUBLIC_BASE_URL || (process.env.NODE_ENV === "production" ? "https://salesmanpro.store" : "http://localhost:3000"));

  try {
    const { searchParams } = new URL(req.url);
    const provider = searchParams.get("provider");
    const reference = searchParams.get("reference"); // Paystack
    const checkoutRequestId = searchParams.get("checkoutRequestId"); // M-Pesa

    if (!provider) {
      return withCors(
        { success: false, message: "Missing provider (paystack/mpesa)" },
        400
      );
    }

    let result: any = null;

    const wantsJson =
      searchParams.get("format") === "json" ||
      searchParams.get("json") === "true" ||
      req.headers.get("accept")?.includes("application/json");


    /* -------------------------------------------------------------------------- */
    /*                              PAYSTACK VERIFICATION                         */
    /* -------------------------------------------------------------------------- */
    if (provider === "paystack") {
      if (!reference) {
        if (wantsJson) {
          return withCors({ success: false, message: "Missing Paystack reference" }, 400);
        }
        const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
        failureUrl.searchParams.set("message", "Missing Paystack reference");
        return NextResponse.redirect(failureUrl);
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
        if (wantsJson) {
          return withCors({ success: false, message: "Failed to verify Paystack payment", data }, 400);
        }
        const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
        failureUrl.searchParams.set(
          "message",
          `Failed to verify Paystack payment: ${data.message || 'Unknown error'}`
        );
        return NextResponse.redirect(failureUrl);
      }

      const paymentStatus = data.data.status;
      const amount = data.data.amount / 100;
      const transactionId = data.data.id;
      const email = data.data.customer?.email || null;

      // Find order by trackingNumber, transactionReference, or transactionId
      const order = await prisma.customerOrder.findFirst({
        where: {
          OR: [
            { trackingNumber: reference },
            { transactionReference: reference },
            { transactionId: String(transactionId) },
          ],
        },
        include: {
          Company: { select: { id: true, slug: true } },
        },
      });

      if (!order) {
        // Check if Paystack payment is for a Subscription
        const subPayment = await prisma.subscriptionPayment.findFirst({
          where: { gatewayRef: reference },
          include: { subscription: true },
        });

        if (subPayment) {
          result = {
            provider: "paystack",
            type: "SUBSCRIPTION",
            status: subPayment.status,
            amount: subPayment.amount,
            subscriptionStatus: subPayment.subscription?.status,
            subscriptionId: subPayment.subscriptionId,
          };
          if (wantsJson) {
            return withCors({ success: true, data: result });
          }
          const targetUrl = new URL(`${resolvedBaseUrl}/subscription/success`);
          return NextResponse.redirect(targetUrl);
        }

        // Check if Paystack payment is for AI Credits
        const aiTx = await prisma.aICreditTransaction.findFirst({
          where: {
            OR: [
              { referenceId: reference },
              { idempotencyKey: reference },
            ],
          },
        });

        if (aiTx) {
          result = {
            provider: "paystack",
            type: "AI_CREDITS",
            status: aiTx.status,
            credits: aiTx.amount,
            transactionId: aiTx.id,
          };
          if (wantsJson) {
            return withCors({ success: true, data: result });
          }
          const targetUrl = new URL(`${resolvedBaseUrl}/ai/credits?status=${aiTx.status}`);
          return NextResponse.redirect(targetUrl);
        }

        // Check if Paystack payment is for Email Credits
        const emailTx = await prisma.emailCreditTransaction.findFirst({
          where: {
            OR: [{ gatewayRef: reference }, { idempotencyKey: reference }],
          },
        });

        if (emailTx) {
          if (paymentStatus === "success" && emailTx.status !== "COMPLETED") {
            const { EmailUsageEngine } = await import(
              "@/lib/email/usage/emailUsageEngine"
            );
            const snapshot = (emailTx.packageSnapshot as any) || {};
            await EmailUsageEngine.fulfillVerifiedTopUp({
              companyId: emailTx.companyId,
              pendingTransactionId: emailTx.id,
              packageId: emailTx.packageId,
              packageSnapshot: snapshot,
              credits: Math.abs(emailTx.creditsDelta),
              amountPaid: Number(emailTx.amountPaid || 0),
              currency: emailTx.currency || "KES",
              gateway: "PAYSTACK",
              gatewayRef: reference,
              receiptNumber: reference,
              userId: emailTx.userId,
              expiryMode: snapshot.expiryMode || undefined,
              expiryDays: snapshot.expiryDays ?? null,
              idempotencyKey: emailTx.idempotencyKey,
            });
          }

          const refreshed = await prisma.emailCreditTransaction.findUnique({
            where: { id: emailTx.id },
          });

          result = {
            provider: "paystack",
            type: "EMAIL_CREDITS",
            status: refreshed?.status || emailTx.status,
            credits: Math.abs(emailTx.creditsDelta),
            transactionId: emailTx.id,
          };
          if (wantsJson) {
            return withCors({ success: true, data: result });
          }
          const slugMeta = (emailTx.metadata as any)?.storeSlug;
          const redirectPath = slugMeta
            ? `/admin/${slugMeta}/email-billing?status=${result.status}`
            : `/dashboards?emailBillingStatus=${result.status}`;
          return NextResponse.redirect(new URL(`${resolvedBaseUrl}${redirectPath}`));
        }

        if (wantsJson) {
          return withCors({ success: false, message: "Order or transaction not found for provided Paystack reference" }, 404);
        }
        const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
        failureUrl.searchParams.set(
          "message",
          "Order or transaction not found for provided Paystack reference"
        );
        return NextResponse.redirect(failureUrl);
      }

      // If payment succeeded, update both order and payment records
      if (await isFullyRefundedCharge(order, { transactionId: String(transactionId), reference })) {
        // The money went back to the customer, so this old confirmation must not reopen the order.
      } else if (paymentStatus === "success") {
        const due = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
        if (amount + 0.01 < due) {
          console.error(`[PAYMENT_VERIFY] ${reference}: ${amount} received for an order of ${due}`);
          return wantsJson
            ? withCors({ success: false, message: "The amount paid is less than the order total." }, 400)
            : NextResponse.redirect(
                new URL(`${resolvedBaseUrl}/subscription/failed?message=${encodeURIComponent("The amount paid is less than the order total.")}`)
              );
        }
        // Same identifiers as the webhook, so whichever arrives second changes nothing. This path also
        // confirms bookings and credits the store, which writing the order directly did not.
        await syncAuthoritativePayment({
          orderId: order.id,
          transactionId: String(transactionId),
          providerTransactionId: String(transactionId),
          internalReference: reference,
          amount,
          feeAmount: Number(data.data.fees || 0) / 100,
          currency: data.data.currency || "KES",
          provider: "PAYSTACK",
          channel: order.channel || "WEBSITE",
          status: "COMPLETED",
          companyId: order.companyId,
          metadata: data.data,
          paidAt: data.data.paid_at ? new Date(data.data.paid_at) : new Date(),
        });
      } else if (order.paymentStatus !== "COMPLETED" && ["failed", "abandoned", "reversed"].includes(String(paymentStatus))) {
        await prisma.customerOrder.update({
          where: { id: order.id },
          data: { paymentStatus: "FAILED", deliveryStatus: "Payment Incomplete / Failed" },
        });
      }

      result = {
        provider: "paystack",
        status: paymentStatus,
        amount,
        orderTracking: order.trackingNumber,
        companySlug: order.Company?.slug ?? null,
      };
    }

    /* -------------------------------------------------------------------------- */
    /*                                M-PESA VERIFICATION                         */
    /* -------------------------------------------------------------------------- */
    else if (provider === "mpesa") {
      if (!checkoutRequestId) {
        if (wantsJson) {
          return withCors({ success: false, message: "Missing M-Pesa checkoutRequestId" }, 400);
        }
        const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
        failureUrl.searchParams.set("message", "Missing M-Pesa checkoutRequestId");
        return NextResponse.redirect(failureUrl);
      }

      // Look up the order that was created during STK push
      const order = await prisma.customerOrder.findFirst({
        where: {
          OR: [
            { transactionReference: checkoutRequestId },
            { transactionId: checkoutRequestId },
            { trackingNumber: checkoutRequestId },
          ],
        },
        include: {
          Company: { select: { id: true, slug: true } },
        },
      });

      if (!order) {
        // Check if M-Pesa STK is for a Subscription
        const subPayment = await prisma.subscriptionPayment.findFirst({
          where: { gatewayRef: checkoutRequestId },
          include: { subscription: true },
        });

        if (subPayment) {
          result = {
            provider: "mpesa",
            type: "SUBSCRIPTION",
            status: subPayment.status,
            amount: subPayment.amount,
            subscriptionStatus: subPayment.subscription?.status,
            subscriptionId: subPayment.subscriptionId,
          };
          if (wantsJson) {
            return withCors({ success: true, data: result });
          }
          const targetUrl = new URL(`${resolvedBaseUrl}/subscription/success`);
          return NextResponse.redirect(targetUrl);
        }

        // Check if M-Pesa STK is for AI Credits
        const aiTx = await prisma.aICreditTransaction.findFirst({
          where: {
            OR: [
              { referenceId: checkoutRequestId },
              { idempotencyKey: checkoutRequestId },
            ],
          },
        });

        if (aiTx) {
          result = {
            provider: "mpesa",
            type: "AI_CREDITS",
            status: aiTx.status,
            credits: aiTx.amount,
            transactionId: aiTx.id,
          };
          if (wantsJson) {
            return withCors({ success: true, data: result });
          }
          const targetUrl = new URL(`${resolvedBaseUrl}/ai/credits?status=${aiTx.status}`);
          return NextResponse.redirect(targetUrl);
        }

        if (wantsJson) {
          return withCors({ success: false, message: "Transaction or order not found for provided CheckoutRequestID" }, 404);
        }
        const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
        failureUrl.searchParams.set(
          "message",
          "Transaction or order not found for provided M-Pesa CheckoutRequestID"
        );
        return NextResponse.redirect(failureUrl);
      }

      result = {
        provider: "mpesa",
        status: order.paymentStatus,
        orderStatus: order.status,
        orderTracking: order.trackingNumber,
        companySlug: order.Company?.slug ?? null,
      };
    }

    /* -------------------------------------------------------------------------- */
    /*                                UNKNOWN PROVIDER                            */
    /* -------------------------------------------------------------------------- */
    else {
      if (wantsJson) {
        return withCors({ success: false, message: "Unsupported provider (use paystack or mpesa)" }, 400);
      }
      const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
      failureUrl.searchParams.set("message", "Unsupported provider (use paystack or mpesa)");
      return NextResponse.redirect(failureUrl);
    }

    if (wantsJson) {
      return withCors({ success: true, data: result });
    }

    if (result.orderTracking) {
      const isSuccess = result.status === "success" || result.status === "COMPLETED" || result.orderStatus === "PAID";
      const statusParam = isSuccess ? "success" : "cancel";

      // A booking has its own page, which shows its true state and lets the customer try again.
      const booking = await prisma.serviceBooking.findFirst({
        where: { order: { is: { trackingNumber: result.orderTracking } }, bookingReference: { not: null } },
        select: { companyId: true, bookingReference: true, company: { select: SERVICE_BASE_SELECT } },
      });
      if (booking && result.companySlug) {
        const bookingUrl = new URL(`${resolvedBaseUrl}/site/${result.companySlug}${serviceBaseForCompany(booking.company)}/trackorder`);
        bookingUrl.searchParams.set("token", buildSignedTrackingToken(booking.companyId, booking.bookingReference!));
        return NextResponse.redirect(bookingUrl);
      }

      if (result.companySlug) {
        const storeUrl = new URL(
          `${resolvedBaseUrl}/site/${result.companySlug}/ecommerce/track`
        );
        storeUrl.searchParams.set("trackingNumber", result.orderTracking);
        storeUrl.searchParams.set("status", statusParam);
        return NextResponse.redirect(storeUrl);
      } else {
        const ghubaUrl = new URL(`${resolvedBaseUrl}/ghuba/orderTracking`);
        ghubaUrl.searchParams.set("orderId", result.orderTracking);
        ghubaUrl.searchParams.set("status", statusParam);
        return NextResponse.redirect(ghubaUrl);
      }
    }

    const successUrl = new URL(`${resolvedBaseUrl}/subscription/success`);
    return NextResponse.redirect(successUrl);
  } catch (error: any) {
    console.error("Payment verification error:", error);
    const failureUrl = new URL(`${resolvedBaseUrl}/subscription/failed`);
    failureUrl.searchParams.set("message", error.message || "Internal server error");
    return NextResponse.redirect(failureUrl);
  }
}
