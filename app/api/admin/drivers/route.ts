import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const targetCompanyId = context.companyId!;

                    // Fetch both TransportDriver profiles and Rider/Driver users
                    const [transportDrivers, riderUsers] = await Promise.all([
                      prisma.transportDriver.findMany({
                        where: { companyId: targetCompanyId },
                        include: {
                          user: {
                            select: {
                              id: true,
                              name: true,
                              email: true,
                              phone: true,
                              image: true,
                            },
                          },
                        },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
      prisma.user.findMany({
        where: {
          companyId: targetCompanyId,
          role: { in: ["RIDER", "DRIVER", "STAFF"] },
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          image: true,
          role: true,
        },
        take: 200,
      }),
      ]);

    // Format consolidated driver list
    const drivers = transportDrivers.map((td) => ({
      id: td.id,
      userId: td.userId,
      name: td.user?.name || td.licenseNo || "Unnamed Driver",
      email: td.user?.email || null,
      phone: td.user?.phone || null,
      licenseNumber: td.licenseNo,
      status: td.status,
      vehicleId: null,
      vehicle: null,
      rating: 5.0,
      totalTrips: 0,
      source: "transportDriver",
    }));

        // Add any riders who don't have a TransportDriver profile yet
        const existingUserIds = new Set(transportDrivers.map((td) => td.userId).filter(Boolean));
        for (const rider of riderUsers) {
          if (!existingUserIds.has(rider.id)) {
            drivers.push({
              id: rider.id,
              userId: rider.id,
              name: rider.name || "Driver",
              email: rider.email,
              phone: rider.phone,
              licenseNumber: "N/A",
              status: "AVAILABLE",
              vehicleId: null,
              vehicle: null,
              rating: 5.0,
              totalTrips: 0,
              source: "userRider",
            });
          }
        }

        return NextResponse.json({ drivers });
      } catch (error: any) {
        console.error("Error fetching drivers:", error);
        return NextResponse.json({ error: "Failed to fetch drivers" }, { status: 500 });
      }
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
