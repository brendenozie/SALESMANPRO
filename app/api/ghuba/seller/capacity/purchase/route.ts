import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import prisma from "@/server/db/prismadb";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { executeStkPush } from "@/lib/payments/mpesa";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

function formatSafaricomPhone(val: string): string {
  let cleaned = (val || "").replace(/\D/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "254" + cleaned.slice(1);
  } else if (cleaned.startsWith("+254")) {
    cleaned = cleaned.slice(1);
  } else if ((cleaned.startsWith("7") || cleaned.startsWith("1")) && cleaned.length === 9) {
    cleaned = "254" + cleaned;
  }
  return cleaned;
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;
    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      packageId,
      returnUrl,
      paymentMethod = "MPESA",
      phone,
      mpesaPhone,
    } = body;

    if (!packageId) {
      return NextResponse.json({ error: "packageId is required" }, { status: 400 });
    }

    // Resolve company
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          { userId },
          ...(auth.user.companyId ? [{ id: auth.user.companyId }] : []),
        ],
      },
      select: { id: true, name: true, slug: true },
    });

    if (!company) {
      return NextResponse.json({ error: "No store found for this seller account" }, { status: 404 });
    }

    // Resolve package
    const pkg = await (prisma as any).listingCapacityPackage.findUnique({
      where: { id: packageId },
    });

    if (!pkg || !pkg.isActive) {
      return NextResponse.json({ error: "Selected package is not available" }, { status: 404 });
    }

    const effectivePrice = pkg.isPromotional && pkg.promoPrice ? pkg.promoPrice : pkg.price;
    const isMpesa = paymentMethod?.toUpperCase() === "MPESA";
    const reference = `GHUBA-CAP-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    // =========================================================================
    // 1. M-PESA EXPRESS (DEFAULT & PRIMARY PAYMENT METHOD)
    // =========================================================================
    if (isMpesa) {
      const rawTargetPhone = mpesaPhone || phone || (auth.user as any)?.phone;
      const formattedPhone = formatSafaricomPhone(rawTargetPhone || "");

      if (!formattedPhone || formattedPhone.length !== 12 || !formattedPhone.startsWith("254")) {
        return NextResponse.json(
          { error: "Please enter a valid Safaricom phone number (e.g. 0712345678 or 0112345678)" },
          { status: 400 }
        );
      }

      // Create initial PENDING purchase record with gateway: "MPESA"
      await (prisma as any).listingCapacityPurchase.create({
        data: {
          companyId: company.id,
          userId,
          packageId: pkg.id,
          slotsGranted: pkg.listingSlots,
          amountPaid: effectivePrice,
          currency: pkg.currency || "KES",
          gateway: "MPESA",
          reference,
          status: "PENDING",
          metadata: {
            packageName: pkg.name,
            phone: formattedPhone,
            initiatedAt: new Date().toISOString(),
          },
        },
      });

      // Trigger Safaricom Daraja STK Push Prompt
      try {
        const stkPushResult = await executeStkPush({
          phoneNumber: formattedPhone,
          amount: Math.max(1, Math.round(effectivePrice)),
          accountReference: `CAP-${pkg.listingSlots}`.substring(0, 12),
          transactionDesc: `Ghuba ${pkg.name}`.substring(0, 32),
        });

        const checkoutRequestId = stkPushResult?.CheckoutRequestID;

        // Persist Daraja checkoutRequestId in purchase metadata for callback matching
        if (checkoutRequestId) {
          await (prisma as any).listingCapacityPurchase.update({
            where: { reference },
            data: {
              metadata: {
                packageName: pkg.name,
                phone: formattedPhone,
                checkoutRequestId,
                merchantRequestId: stkPushResult?.MerchantRequestID,
                initiatedAt: new Date().toISOString(),
              },
            },
          });
        }

        return NextResponse.json({
          success: true,
          method: "MPESA",
          reference,
          checkoutRequestId,
          phone: formattedPhone,
          message: "M-Pesa STK prompt sent! Enter your PIN on your phone.",
          package: {
            id: pkg.id,
            name: pkg.name,
            slots: pkg.listingSlots,
            price: effectivePrice,
            currency: pkg.currency || "KES",
          },
        });
      } catch (stkErr: any) {
        console.error("[Mpesa STK Push Error for Capacity]:", stkErr);
        // Mark purchase as failed
        await (prisma as any).listingCapacityPurchase.update({
          where: { reference },
          data: {
            status: "FAILED",
            metadata: {
              error: stkErr?.message || "Failed to trigger STK push prompt",
            },
          },
        });

        return NextResponse.json(
          { error: stkErr?.message || "Failed to trigger M-Pesa prompt. Please ensure phone is reachable." },
          { status: 500 }
        );
      }
    }

    // =========================================================================
    // 2. PAYSTACK CHECKOUT (ALTERNATIVE PAYMENT METHOD FOR CARDS / BANK)
    // =========================================================================
    // Create initial PENDING purchase record with gateway: "PAYSTACK"
    await (prisma as any).listingCapacityPurchase.create({
      data: {
        companyId: company.id,
        userId,
        packageId: pkg.id,
        slotsGranted: pkg.listingSlots,
        amountPaid: effectivePrice,
        currency: pkg.currency || "KES",
        gateway: "PAYSTACK",
        reference,
        status: "PENDING",
        metadata: {
          packageName: pkg.name,
          initiatedAt: new Date().toISOString(),
        },
      },
    });

    const paystackCreds = getPlatformPaystackCredentials();
    const paystackSecret = paystackCreds.secretKey || process.env.PAYSTACK_SECRET_KEY || "";

    if (!paystackSecret) {
      return NextResponse.json({ error: "Paystack gateway not configured on server" }, { status: 500 });
    }

    const email = auth.user.email || "seller@ghuba.shop";
    const callback =
      returnUrl ||
      `${process.env.NEXT_PUBLIC_BASE_URL || "https://salesmanpro.store"}/api/ghuba/seller/capacity/verify`;

    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: Math.round(effectivePrice * 100), // In kobo/cents
        currency: pkg.currency || "KES",
        reference,
        callback_url: callback,
        metadata: {
          type: "LISTING_CAPACITY",
          purpose: "LISTING_CAPACITY",
          companyId: company.id,
          userId,
          packageId: pkg.id,
          slotsGranted: pkg.listingSlots,
          packageName: pkg.name,
        },
      }),
    });

    const paystackData = await paystackRes.json();

    if (!paystackRes.ok || !paystackData.status) {
      console.error("[Paystack init error]:", paystackData);
      return NextResponse.json(
        { error: paystackData.message || "Failed to initialize payment gateway" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      method: "PAYSTACK",
      authorizationUrl: paystackData.data.authorization_url,
      accessCode: paystackData.data.access_code,
      reference,
      package: {
        id: pkg.id,
        name: pkg.name,
        slots: pkg.listingSlots,
        price: effectivePrice,
        currency: pkg.currency || "KES",
      },
    });
  } catch (error: any) {
    console.error("Error initiating capacity purchase:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to process purchase request" },
      { status: 500 }
    );
  }
}
