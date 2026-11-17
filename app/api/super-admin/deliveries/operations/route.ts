import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/super-admin/deliveries/operations: Real-time network operations overview
        export const GET = withApiHandler(
          async () => {
            try {
              const [
                totalRequests,
                searchingRequests,
                activeDeliveries,
                completedDeliveries,
                onlineRiders,
                verifiedRiders,
                pendingVerificationRiders,
                recentRequests,
                disputesCount,
      ] = await Promise.all([
      prisma.deliveryRequest.count(),
      prisma.deliveryRequest.count({
        where: { status: { in: ["SEARCHING_FOR_RIDER", "OFFERED", "BIDDING"] } },
      }),
      prisma.deliveryRequest.count({
        where: {
          status: {
            in: [
              "ASSIGNED",
              "RIDER_EN_ROUTE_TO_PICKUP",
              "ARRIVED_AT_PICKUP",
              "ORDER_COLLECTED",
              "IN_TRANSIT",
              "ARRIVED_AT_DROPOFF",
            ],
          },
        },
      }),
      prisma.deliveryRequest.count({ where: { status: "COMPLETED" } }),
      prisma.riderProfile.count({ where: { isOnline: true } }),
      prisma.riderProfile.count({ where: { verificationStatus: "APPROVED" } }),
      prisma.riderProfile.count({ where: { verificationStatus: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      prisma.deliveryRequest.findMany({
        take: 30,
        orderBy: { createdAt: "desc" },
        include: {
          company: { select: { name: true, contactPhone: true } },
          assignment: {
            include: {
              riderProfile: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  currentLat: true,
                  currentLng: true,
                  vehicles: { take: 1, select: { make: true, model: true, plateNumber: true } },
                },
              },
            },
          },
        },
      }),
      prisma.deliveryDispute.count({ where: { status: "OPEN" } }),
    ]);

    return json({
      success: true,
      metrics: {
        totalRequests,
        searchingRequests,
        activeDeliveries,
        completedDeliveries,
        onlineRiders,
        verifiedRiders,
        pendingVerificationRiders,
        disputesCount,
      },
      recentRequests,
    });
  } catch (error: any) {
    console.error("[SUPER_ADMIN_OPERATIONS_GET_ERROR]", error);
    return json({ success: false, message: "Failed to load operations metrics" }, 500);
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
