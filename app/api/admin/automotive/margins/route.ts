import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/**
 * GET /api/admin/automotive/margins
 * Returns vehicle-level acquisition cost, selling price, gross profit, and stock valuation.
 */
    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          const vehicles = await prisma.product.findMany({
            where: { companyId },
            select: {
              id: true,
              name: true,
              make: true,
              model: true,
              year: true,
              vin: true,
              costPrice: true,
              sellingPrice: true,
              finalPrice: true,
              quantity: true,
              isAvailable: true,
              supplierName: true,
            },
            orderBy: { createdAt: "desc" },
            take: 200,
          });

          const rows = vehicles.map((v) => {
            const cost = Number(v.costPrice || 0);
            const sell = Number(v.finalPrice || v.sellingPrice || 0);
            const grossProfit = sell - cost;
            const marginPct = sell > 0 ? Number(((grossProfit / sell) * 100).toFixed(1)) : 0;
            return {
              ...v,
              costPrice: cost,
              effectiveSellingPrice: sell,
              grossProfit,
              marginPct,
            };
          });

          const totalCostValuation = rows.reduce((s, r) => s + r.costPrice * Math.max(1, r.quantity || 1), 0);
          const totalRetailValuation = rows.reduce((s, r) => s + r.effectiveSellingPrice * Math.max(1, r.quantity || 1), 0);

                return NextResponse.json({
                  success: true,
                  data: {
                    summary: {
                      vehicleCount: rows.length,
                      totalCostValuation,
                      totalRetailValuation,
                      projectedGrossProfit: totalRetailValuation - totalCostValuation,
                    },
                    vehicles: rows,
                  },
      });
} catch (error: any) {
  console.error("[AUTOMOTIVE_MARGINS_GET_ERROR]", error);
  return NextResponse.json({ success: false, message: "Failed to compute margins" }, { status: 500 });
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
