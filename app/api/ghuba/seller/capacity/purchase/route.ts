import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import prisma from "@/server/db/prismadb";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;
    const body = await req.json().catch(() => ({}));
    const { packageId, returnUrl } = body;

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
    const reference = `GHUBA-CAP-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    // Create initial PENDING purchase record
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

    // Initialize Paystack checkout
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
      authorizationUrl: paystackData.data.authorization_url,
      accessCode: paystackData.data.access_code,
      reference,
      package: {
        id: pkg.id,
        name: pkg.name,
        slots: pkg.listingSlots,
        price: effectivePrice,
        currency: pkg.currency,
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

