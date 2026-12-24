/**
 * app/api/site/[slug]/me/purchases/route.ts
 *
 * Dedicated Purchases & Transaction History API for Consumers
 * Returns all purchases, entitlements, and order records for the authenticated consumer.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const email = session.user.email || "";

    const { slug } = await params;
    const company = await prisma.company.findFirst({
      where: isValidObjectId(slug) ? { OR: [{ slug }, { id: slug }] } : { slug },
      select: { id: true, name: true, slug: true, currency: true },
    });
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const companyId = company.id;
    const currency = company.currency || "KES";

    // 1. Fetch digital content access records (Media / Videos / Articles)
    const accessRecords = await prisma.contentAccess.findMany({
      take: 200,
      where: {
        OR: [
          ...(userId ? [{ userId }, { consumerId: userId }] : []),
          ...(email ? [{ customerId: email }] : []),
        ],
        ...(companyId ? { companyId } : {}) },
      orderBy: { createdAt: "desc" },
    });

    // 2. Fetch customer order records
    const orders = await prisma.customerOrder.findMany({
      take: 200,
      where: {
        OR: [
          ...(userId ? [{ consumerId: userId }] : []),
          ...(email ? [{ email }] : []),
        ],
        ...(companyId ? { companyId } : {}) },
      orderBy: { createdAt: "desc" },
      include: {
        items: true },
    });

    // Map into unified purchase items
    const purchases = accessRecords.map((acc) => ({
      id: acc.id,
      contentId: acc.contentId,
      contentType: acc.contentType,
      reference: acc.orderId || `ACC-${acc.id.slice(-6).toUpperCase()}`,
      amount: acc.amount || 0,
      currency: acc.currency || currency,
      status: acc.paymentStatus,
      accessGranted: acc.paymentStatus === "COMPLETED",
      date: acc.createdAt,
      type: "DIGITAL_MEDIA",
    }));

    return NextResponse.json({
      success: true,
      purchases,
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.trackingNumber || o.id.slice(-8).toUpperCase(),
        total: o.totalFinalPrice ?? o.totalPrice ?? 0,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        date: o.createdAt,
        itemsCount: o.items?.length || 0,
      })),
      currency,
      totalSpent: purchases
        .filter((p) => p.status === "COMPLETED")
        .reduce((sum, p) => sum + (p.amount || 0), 0),
    });
  } catch (error: any) {
    console.error("[GET_USER_PURCHASES_ERROR]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
