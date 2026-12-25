import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { dayBoundsInTimeZone } from "@/lib/logistics/dashboardService";
import { DELIVERED, DRIVER_BUSY, FAILED } from "@/lib/logistics/deliveryStatusGroups";
import { isRealProof, money, PIN_PENDING, statusLabel, type ShipmentMessage } from "@/lib/logistics/shipmentView";

/** The deliveries given to the person asking, and nobody else's. */
export async function GET(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  try {
    const session = await getAuthSession();
    const userId = session?.user?.id;
    if (!session || !userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const filter = new URL(req.url).searchParams.get("filter") || "active";

    const driver = await prisma.transportDriver.findUnique({ where: { userId }, select: { id: true, status: true, companyId: true, company: { select: { currency: true } } } });
    // A suspended driver keeps their history but gets no customer details.
    const suspended = Boolean(driver && driver.status !== "ACTIVE");
    const mine = { OR: [{ riderId: userId }, ...(driver ? [{ driverProfileId: driver.id }] : [])] };
    const statuses = filter === "active" ? DRIVER_BUSY : filter === "completed" ? DELIVERED : [...DRIVER_BUSY, ...DELIVERED, ...FAILED];

    const { start } = dayBoundsInTimeZone(process.env.LOGISTICS_TIMEZONE || "Africa/Nairobi");
    const [deliveries, active, doneToday] = await Promise.all([
      suspended
        ? []
        : prisma.delivery.findMany({
            where: { ...mine, status: { in: statuses } },
            include: {
              company: { select: { currency: true } },
              vehicle: { select: { registration: true, model: true } },
              stops: { select: { id: true } },
              tracking: { where: { status: "DELIVERED" }, select: { recordedAt: true }, take: 1 },
              proofs: { orderBy: { createdAt: "desc" } },
              CustomerOrders: { take: 1, select: { paymentStatus: true, paymentOption: true } },
            },
            orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
            take: 200,
          }),
      prisma.delivery.count({ where: { ...mine, status: { in: DRIVER_BUSY } } }),
      // The events cannot be filtered by their delivery (see dashboardService.ts), so they come with it.
      prisma.delivery
        .findMany({ where: { ...mine, status: { in: DELIVERED } }, select: { tracking: { where: { status: { in: DELIVERED }, recordedAt: { gte: start } }, select: { id: true }, take: 1 } }, orderBy: { createdAt: "desc" }, take: 500 })
        .then((rows) => rows.filter((r) => r.tracking.length > 0)),
    ]);

    const current = deliveries.find((d) => DRIVER_BUSY.includes(d.status) && d.vehicle)?.vehicle;
    return NextResponse.json({
      success: true,
      driver: {
        id: driver?.id || userId,
        name: session.user.name,
        email: session.user.email,
        vehicle: current ? { registration: current.registration, model: current.model } : null,
        status: driver?.status || "ACTIVE",
        stats: { activeDeliveries: active, completedToday: doneToday.length, rating: null },
      },
      deliveries: deliveries.map((d) => {
        const order = d.CustomerOrders[0];
        const proof = d.proofs.find((p) => isRealProof(p));
        const collect = order && order.paymentStatus !== "COMPLETED" && order.paymentOption === "CASH_ON_DELIVERY" && d.serviceType ? Number(d.totalAmount || 0) : 0;
        const finished = !DRIVER_BUSY.includes(d.status);
        return {
          id: d.id, trackingNumber: d.trackingNumber, status: d.status, statusLabel: statusLabel(d.status),
          customerName: d.recipientName || d.customerName,
          customerContact: finished ? null : d.recipientPhone || d.customerContact,
          senderName: d.senderName, senderPhone: finished ? null : d.senderPhone,
          pickupAddress: d.pickupAddress, deliveryAddress: d.deliveryAddress, deliveryInstructions: d.deliveryInstructions,
          packageDescription: d.packageDescription, packageWeightKg: d.packageWeightKg || d.weightKg, packageQuantity: d.packageQuantity,
          totalDistanceKm: d.totalDistanceKm, estimatedTravelTime: d.estimatedTravelTime, scheduledFor: d.scheduledFor,
          // Moving jobs keep their list of rooms and items here as JSON.
          notes: d.packageType === "moving" ? null : d.notes, moving: readMoving(d.packageType, d.notes),
          vehicle: d.vehicle ? `${d.vehicle.model} (${d.vehicle.registration})` : null,
          stopsCount: d.stops.length,
          needsPin: d.proofs.some((p) => p.otpCode && p.notes === PIN_PENDING),
          collectOnDelivery: collect > 0 ? { amount: collect, label: money(collect, d.company.currency) } : null,
          hasProof: Boolean(proof),
          proof: proof ? { type: proof.type, recipientName: proof.recipientName, createdAt: proof.createdAt } : null,
          deliveredAt: d.tracking[0]?.recordedAt || null,
          messages: ((d.messages || []) as unknown as ShipmentMessage[]).filter((m) => m.from === "DRIVER" || m.to === "DRIVER" || (m.from === "CUSTOMER" && m.kind === "INSTRUCTION")),
        };
      }),
    });
  } catch (error) {
    console.error("[DRIVER_DELIVERIES_ERROR]", error);
    return NextResponse.json({ error: "Failed to fetch driver deliveries" }, { status: 500 });
  }
}

function readMoving(type: string | null, notes: string | null) {
  if (type !== "moving" || !notes) return null;
  try {
    const m = JSON.parse(notes).movingDetails;
    return {
      rooms: m.roomsCount, crew: m.crewSize, originFloor: m.originFloor, destinationFloor: m.destinationFloor, packing: Boolean(m.packingService), assembly: Boolean(m.assemblyService),
      accessNotes: m.accessNotes || null, inventory: Array.isArray(m.inventory) ? m.inventory : [],
    };
  } catch {
    return null;
  }
}
