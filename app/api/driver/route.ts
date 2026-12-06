import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/**
 * GET /api/driver
 * Returns the authenticated driver's profile and active delivery summary.
 * (Previously this file was a misplaced copy of /api/plans.)
 */
export const GET = withApiHandler(
  async (_request, context) => {
    const userId = context.user!.id;
    const companyId = context.companyId!;

    const driverProfile = await prisma.transportDriver.findFirst({
      where: { userId, companyId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, image: true } },
      },
    });

    if (!driverProfile) {
      return NextResponse.json(
        { success: false, message: "Driver profile not found for this company" },
        { status: 404 }
      );
    }

    const activeDeliveries = await prisma.delivery.findMany({
      where: {
        companyId,
        OR: [{ driverProfileId: driverProfile.id }, { riderId: userId }],
        status: {
          in: [
            "DRIVER_ASSIGNED",
            "ASSIGNED",
            "DRIVER_EN_ROUTE_TO_PICKUP",
            "ARRIVED_AT_PICKUP",
            "PICKED_UP",
            "IN_TRANSIT",
            "INPROGRESS",
            "OUT_FOR_DELIVERY",
          ],
        },
      },
      orderBy: { scheduledFor: "asc" },
      take: 25,
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        customerName: true,
        pickupAddress: true,
        deliveryAddress: true,
        scheduledFor: true,
      },
    });

    return NextResponse.json({
      success: true,
      driver: driverProfile,
      activeDeliveries,
    });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "STAFF", "DRIVER"],
  }
);
