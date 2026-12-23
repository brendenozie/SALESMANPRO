import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

                const transportRoutes = await prisma.transportRoute.findMany({
                  where: { companyId },
                  include: {
                    vehicle: true,
                    transportShifts: {
                      include: { driver: { include: { user: true } } },
                      take: 1,
                    },
                  },
          orderBy: { createdAt: "desc" },
          take: 200,
      });

    const mapped = transportRoutes.map((r, idx) => ({
      id: r.id,
      routeCode: `RT-${r.name.slice(0, 3).toUpperCase()}-${idx + 101}`,
      origin: r.startPoint,
      destination: r.endPoint,
      status: "active" as const,
      distance: 45,
      progress: 65,
      priority: "Standard" as const,
      driverName: r.transportShifts?.[0]?.driver?.user?.name || "Unassigned",
      eta: "45 mins",
      cargoType: "Parcel & Freight",
    }));

return NextResponse.json({ success: true, data: mapped });
    } catch (error: any) {
  console.error("[ADMIN_ROUTES_GET_ERROR]", error);
  return NextResponse.json({ success: false, message: "Failed to fetch routes" }, { status: 500 });
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"] }
);
