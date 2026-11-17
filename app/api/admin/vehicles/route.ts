import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

              const vehicles = await prisma.transportVehicle.findMany({
                where: { companyId },
                include: {
                  transportShifts: {
                    where: { status: "IN_PROGRESS" },
                    include: { driver: { include: { user: true } } },
                    take: 1,
                  },
            },
            orderBy: { createdAt: "desc" },
            take: 200,
          });

            const mapped = vehicles.map((v) => {
              const typeMap: any = {
                BUS: "Heavy-Duty",
                VAN: "Delivery Van",
                CAR: "Medium Truck",
                MOTORCYCLE: "Motorbike",
                HEAVY_DUTY: "Heavy-Duty",
              };

              const statusMap: any = {
                ACTIVE: "available",
                MAINTENANCE: "maintenance",
                INACTIVE: "out-of-service",
                RETIRED: "out-of-service",
              };

            return {
              id: v.id,
              vin: `VIN-${v.registration}`,
              plateNumber: v.registration,
              model: `${v.make} ${v.model}`,
              type: typeMap[v.type] || "Medium Truck",
              status: statusMap[v.status] || "available",
              fuelLevel: 85,
              healthScore: 92,
              assignedDriver: v.transportShifts?.[0]?.driver?.user?.name || "Unassigned",
              lastService: "Recently Inspected",
            };
          });

        return NextResponse.json({ success: true, data: mapped });
      } catch (error: any) {
        console.error("[ADMIN_VEHICLES_GET_ERROR]", error);
        return NextResponse.json({ success: false, message: "Failed to fetch vehicles" }, { status: 500 });
      }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
