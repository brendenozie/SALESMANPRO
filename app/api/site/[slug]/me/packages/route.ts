import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
import { redeemPackageEntitlement } from "@/lib/packages/packageFulfilment";

const bookFromPackageSchema = z.object({
  customerPackageId: z.string().min(1),
  entitlementId: z.string().min(1),
  claimType: z.enum(["SERVICE_BOOKING", "PRODUCT_CLAIM"]).optional(),
  bookingDate: z.string().optional(),
  startTime: z.string().default("10:00"),
  quantity: z.coerce.number().int().min(1).default(1),
  notes: z.string().optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
    }

    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const userId = (session.user as any).id;
    const email = session.user.email || undefined;

    const consumer = userId
      ? await prisma.consumer.findUnique({ where: { userId }, select: { id: true } })
      : null;

    const orClauses: any[] = [];
    if (userId) orClauses.push({ userId });
    if (consumer?.id) orClauses.push({ consumerId: consumer.id });
    if (email) orClauses.push({ customerEmail: email });

    if (orClauses.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const packages = await prisma.customerPackage.findMany({
      where: {
        companyId: company.id,
        OR: orClauses,
      },
      include: {
        entitlements: true,
        redemptions: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
    });

    // Attach any pending auto-renewal CustomerOrder so the customer can pay directly
    const pkgIds = packages.map((p) => p.id);
    const renewalOrderByPkgId = new Map<string, { id: string; totalFinalPrice: number | null; createdAt: Date }>();
    if (pkgIds.length > 0) {
      const renewalLogs = await prisma.packageAuditLog.findMany({
        where: {
          companyId: company.id,
          customerPackageId: { in: pkgIds },
          action: "SUBSCRIPTION_RENEWAL_QUEUED",
        },
        orderBy: { createdAt: "desc" },
        select: { customerPackageId: true, metadata: true },
      });

      const candidateOrderIds: string[] = [];
      const orderIdToPkgId = new Map<string, string>();
      for (const log of renewalLogs) {
        const orderId = (log.metadata as any)?.renewalOrderId;
        if (log.customerPackageId && typeof orderId === "string" && !orderIdToPkgId.has(orderId)) {
          candidateOrderIds.push(orderId);
          orderIdToPkgId.set(orderId, log.customerPackageId);
        }
      }

      if (candidateOrderIds.length > 0) {
        const pendingOrders = await prisma.customerOrder.findMany({
          where: {
            id: { in: candidateOrderIds },
            companyId: company.id,
            paymentStatus: "PENDING",
            status: { not: "CANCELLED" },
          },
          select: { id: true, totalFinalPrice: true, createdAt: true },
        });
        for (const ord of pendingOrders) {
          const pkgId = orderIdToPkgId.get(ord.id);
          if (pkgId && !renewalOrderByPkgId.has(pkgId)) {
            renewalOrderByPkgId.set(pkgId, ord);
          }
        }
      }
    }

    const enrichedPackages = packages.map((p) => ({
      ...p,
      pendingRenewalOrder: renewalOrderByPkgId.get(p.id) || null,
    }));

    return NextResponse.json({ success: true, data: enrichedPackages });
  } catch (error: any) {
    console.error("[CUSTOMER_PACKAGES_GET_ERROR]", error);
    return NextResponse.json({ success: false, message: "Failed to load purchased packages" }, { status: 500 });
  }
}

/**
 * POST /api/site/[slug]/me/packages
 * Allows a customer to book an eligible service directly from an active purchased package entitlement.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
    }

    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const parsed = await parseJsonBody(request, bookFromPackageSchema);
    if (!parsed.success) return parsed.response;

    const userId = (session.user as any).id;
    const email = session.user.email || undefined;
    const consumer = userId
      ? await prisma.consumer.findUnique({ where: { userId }, select: { id: true } })
      : null;

    const cp = await prisma.customerPackage.findFirst({
      where: {
        id: parsed.data.customerPackageId,
        companyId: company.id,
        OR: [
          ...(userId ? [{ userId }] : []),
          ...(consumer?.id ? [{ consumerId: consumer.id }] : []),
          ...(email ? [{ customerEmail: email }] : []),
        ],
      },
      include: { entitlements: true },
    });

    if (!cp) {
      return NextResponse.json({ success: false, message: "Purchased package not found" }, { status: 404 });
    }

    const ent = cp.entitlements.find((e) => e.id === parsed.data.entitlementId);
    const qty = Math.max(1, parsed.data.quantity ?? 1);
    if (!ent || ent.remainingUnits < qty || ent.status !== "ACTIVE") {
      return NextResponse.json({ success: false, message: "Entitlement is not available for redemption" }, { status: 400 });
    }

    const isProductClaim =
      parsed.data.claimType === "PRODUCT_CLAIM" ||
      (!parsed.data.bookingDate && ent.componentType !== "SERVICE");

    if (isProductClaim) {
      const redemptionResult = await redeemPackageEntitlement({
        companyId: company.id,
        customerPackageId: cp.id,
        entitlementId: ent.id,
        unitsUsed: qty,
        actorUserId: userId,
        notes: parsed.data.notes || `Zero-checkout claim via Package ${cp.voucherCode}: ${ent.title}`,
      });

      return NextResponse.json({
        success: true,
        data: { claimType: "PRODUCT_CLAIM", redemption: redemptionResult },
        message: `Claimed ${qty}x ${ent.title} from your package (KES 0)!`,
      });
    }

    if (!parsed.data.bookingDate) {
      return NextResponse.json({ success: false, message: "Please select a booking date" }, { status: 400 });
    }

    const bookingDateObj = new Date(parsed.data.bookingDate);
    if (isNaN(bookingDateObj.getTime())) {
      return NextResponse.json({ success: false, message: "Invalid booking date" }, { status: 400 });
    }

    const booking = await prisma.serviceBooking.create({
      data: {
        companyId: company.id,
        marketplaceListingId: ent.targetId && /^[0-9a-fA-F]{24}$/.test(ent.targetId) ? ent.targetId : null,
        orderId: cp.orderId,
        customerPackageId: cp.id,
        consumerId: consumer?.id ?? cp.consumerId ?? null,
        customerName: cp.customerName || session.user.name || "Customer",
        customerPhone: cp.customerPhone || "N/A",
        customerEmail: cp.customerEmail || email || null,
        pricingModel: "PACKAGE",
        bookingDate: bookingDateObj,
        startTime: parsed.data.startTime,
        endTime: parsed.data.startTime,
        durationMinutes: 60,
        basePrice: 0,
        totalAmount: 0,
        paymentStatus: "COMPLETED",
        status: "CONFIRMED",
        channel: "WEBSITE",
        notes: parsed.data.notes || `Booked via Package ${cp.voucherCode}: ${ent.title}`,
      },
    });

    const redemptionResult = await redeemPackageEntitlement({
      companyId: company.id,
      customerPackageId: cp.id,
      entitlementId: ent.id,
      unitsUsed: qty,
      actorUserId: userId,
      serviceBookingId: booking.id,
      notes: `Customer self-booking for ${parsed.data.bookingDate} ${parsed.data.startTime}`,
      idempotencyKey: `booking:${booking.id}`,
    });

    await prisma.serviceBooking.update({
      where: { id: booking.id },
      data: { packageRedemptionId: redemptionResult.redemption.id },
    });

    return NextResponse.json({
      success: true,
      data: { booking, redemption: redemptionResult },
      message: "Service booked from your package successfully!",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to book service from package" },
      { status: 400 },
    );
  }
}
