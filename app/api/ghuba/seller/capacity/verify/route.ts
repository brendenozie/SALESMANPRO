import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { completeCapacityPurchase, resolveListingEntitlements } from "@/lib/marketplace/listingCapacityService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const url = new URL(req.url);
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref");
  const isJson = req.headers.get("accept")?.includes("application/json") || url.searchParams.get("format") === "json";

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://salesmanpro.store";

  if (!reference) {
    if (isJson) {
      return NextResponse.json({ error: "Missing transaction reference" }, { status: 400 });
    }
    return NextResponse.redirect(`${baseUrl}/ghuba/seller?capacity_error=missing_reference`);
  }

  try {
    // 1. Check local database first for M-Pesa or already completed purchase
    const existingPurchase = await (prisma as any).listingCapacityPurchase.findFirst({
      where: {
        OR: [
          { reference },
          { metadata: { path: ["checkoutRequestId"], equals: reference } },
        ],
      },
    });

    if (existingPurchase) {
      if (existingPurchase.status === "COMPLETED") {
        const updatedEntitlements = await resolveListingEntitlements(existingPurchase.companyId);
        if (isJson) {
          return NextResponse.json({
            success: true,
            status: "COMPLETED",
            message: `Successfully added ${existingPurchase.slotsGranted} marketplace listing slots!`,
            slotsGranted: existingPurchase.slotsGranted,
            totalCapacity: updatedEntitlements.totalCapacity,
            remainingSlots: updatedEntitlements.remainingSlots,
            receiptNumber: existingPurchase.receiptNumber,
          });
        }
        return NextResponse.redirect(
          `${baseUrl}/ghuba/seller?capacity_success=true&slots=${existingPurchase.slotsGranted}&total=${updatedEntitlements.totalCapacity}`
        );
      }

      if (existingPurchase.gateway === "MPESA") {
        if (existingPurchase.status === "FAILED") {
          const failReason = (existingPurchase.metadata as any)?.resultDesc || "Payment was not completed";
          if (isJson) {
            return NextResponse.json(
              { success: false, status: "FAILED", error: failReason },
              { status: 400 }
            );
          }
          return NextResponse.redirect(`${baseUrl}/ghuba/seller?capacity_error=${encodeURIComponent(failReason)}`);
        }

        // Still PENDING
        if (isJson) {
          return NextResponse.json({
            success: false,
            pending: true,
            status: "PENDING",
            message: "Awaiting customer M-Pesa PIN confirmation...",
          });
        }
        return NextResponse.redirect(`${baseUrl}/ghuba/seller?capacity_pending=true`);
      }
    }

    // 2. Server-side verification directly with Paystack API for Card transactions
    const paystackCreds = getPlatformPaystackCredentials();
    const paystackSecret = paystackCreds.secretKey || process.env.PAYSTACK_SECRET_KEY || "";

    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
      },
    });

    const verifyData = await verifyRes.json();

    if (!verifyData.status || verifyData.data.status !== "success") {
      console.warn("[Capacity Verify Failed]:", verifyData);
      if (isJson) {
        return NextResponse.json(
          { error: verifyData.message || "Payment verification failed" },
          { status: 400 }
        );
      }
      return NextResponse.redirect(
        `${baseUrl}/ghuba/seller?capacity_error=${encodeURIComponent(verifyData.message || "verification_failed")}`
      );
    }

    const data = verifyData.data;
    const metadata = data.metadata || {};
    const companyId = metadata.companyId;
    const slotsGranted = Number(metadata.slotsGranted || 50);
    const amountPaid = Number(data.amount) / 100;
    const currency = data.currency || "KES";
    const packageId = metadata.packageId;
    const userId = metadata.userId;

    if (!companyId) {
      if (isJson) {
        return NextResponse.json({ error: "Missing companyId in transaction metadata" }, { status: 400 });
      }
      return NextResponse.redirect(`${baseUrl}/ghuba/seller?capacity_error=invalid_metadata`);
    }

    // 3. Authoritative idempotent completion & audit logging
    const completionResult = await completeCapacityPurchase({
      companyId,
      reference,
      amountPaid,
      currency,
      packageId,
      slotsGranted,
      gateway: "PAYSTACK",
      userId,
      receiptNumber: `PAYSTACK-${data.id}`,
      metadata: {
        paystackId: data.id,
        paidAt: data.paid_at,
        customerEmail: data.customer?.email,
      },
    });

    const updatedEntitlements = await resolveListingEntitlements(companyId);

    if (isJson) {
      return NextResponse.json({
        success: true,
        status: "COMPLETED",
        message: `Successfully added ${slotsGranted} marketplace listing slots!`,
        slotsGranted,
        totalCapacity: updatedEntitlements.totalCapacity,
        remainingSlots: updatedEntitlements.remainingSlots,
        receiptNumber: completionResult.purchase.receiptNumber,
      });
    }

    return NextResponse.redirect(
      `${baseUrl}/ghuba/seller?capacity_success=true&slots=${slotsGranted}&total=${updatedEntitlements.totalCapacity}`
    );
  } catch (error: any) {
    console.error("Error in capacity verify GET:", error);
    if (isJson) {
      return NextResponse.json(
        { error: error?.message || "Internal server error verifying transaction" },
        { status: 500 }
      );
    }
    return NextResponse.redirect(`${baseUrl}/ghuba/seller?capacity_error=server_error`);
  }
}
