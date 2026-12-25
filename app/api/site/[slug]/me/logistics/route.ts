import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getOrderViewer } from "@/lib/orders/orderViewer";
import { bucketOf } from "@/lib/logistics/deliveryStatusGroups";
import { findLogisticsCompany } from "@/lib/logistics/shipments";
import { shipmentsOf } from "@/lib/logistics/customerShipments";
import { CUSTOMER_CANCELLABLE, CUSTOMER_CHANGEABLE, isRealProof, statusLabel } from "@/lib/logistics/shipmentView";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";

/** A signed-in customer's shipments with this business. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  try {
    const session = await getAuthSession();
    const viewer = await getOrderViewer(session?.user as any);
    if (!session?.user || !viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const company = await findLogisticsCompany((await params).slug);
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const [deliveries, savedAddresses] = await Promise.all([
      prisma.delivery.findMany({
        where: { companyId: company.id, ...shipmentsOf(viewer) },
        include: {
          CustomerOrders: { take: 1, select: { id: true, paymentOption: true, paymentStatus: true, invoices: { take: 1, select: { invoiceNumber: true, status: true } } } },
          rider: { select: { name: true } },
          vehicle: { select: { registration: true } },
          tracking: { orderBy: { recordedAt: "desc" }, take: 20 },
          proofs: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.address.findMany({ where: { userId: viewer.id }, take: 20 }).catch(() => []),
    ]);

    const rows = deliveries.map((d) => {
      const bucket = bucketOf(d.status);
      const order = d.CustomerOrders[0];
      const proof = d.proofs.find((p) => isRealProof(p));
      const deliveredAt = d.tracking.find((t) => t.status === "DELIVERED")?.recordedAt ?? null;
      return {
        id: d.id, trackingNumber: d.trackingNumber, token: buildSignedTrackingToken(company.id, d.trackingNumber),
        status: d.status, statusLabel: statusLabel(d.status), bucket,
        pickupAddress: d.pickupAddress, deliveryAddress: d.deliveryAddress,
        senderName: d.senderName, senderPhone: d.senderPhone, recipientName: d.recipientName, recipientPhone: d.recipientPhone,
        packageDescription: d.packageDescription, packageWeightKg: d.packageWeightKg || d.weightKg, serviceType: d.serviceType,
        fee: d.totalAmount, paid: order?.paymentStatus === "COMPLETED", paymentStatus: order?.paymentStatus || null, paymentOption: order?.paymentOption || null,
        invoiceNumber: order?.invoices?.[0]?.invoiceNumber || null,
        scheduledFor: d.scheduledFor, createdAt: d.createdAt, deliveredAt,
        driver: d.rider?.name || d.riderName || null, vehicle: d.vehicle?.registration || null, latestTracking: d.tracking[0] ? { status: d.tracking[0].status, at: d.tracking[0].recordedAt } : null,
        orderNumber: order?.id || null, hasProof: bucket === "delivered" && Boolean(proof), proofRecipient: bucket === "delivered" ? proof?.recipientName || null : null,
        canCancel: CUSTOMER_CANCELLABLE.includes(d.status), canReschedule: CUSTOMER_CHANGEABLE.includes(d.status),
      };
    });
    const closed = ["delivered", "cancelled", "returned"];
    const active = rows.filter((r) => !closed.includes(r.bucket));
    const done = rows.filter((r) => closed.includes(r.bucket));
    return NextResponse.json({
      success: true,
      currency: company.currency || "KES",
      user: { id: viewer.id, name: session.user.name, email: session.user.email, image: session.user.image },
      stats: {
        activeCount: active.length,
        completedCount: rows.filter((r) => r.bucket === "delivered").length,
        totalDeliveries: rows.length,
        totalSpent: rows.filter((r) => r.paid).reduce((sum, r) => sum + Number(r.fee || 0), 0),
      },
      activeDeliveries: active,
      completedDeliveries: done,
      savedAddresses,
    });
  } catch (error) {
    console.error("[ME_LOGISTICS_ERROR]", error);
    return NextResponse.json({ error: "Failed to load customer profile" }, { status: 500 });
  }
}
