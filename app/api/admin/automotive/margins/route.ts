import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { getVehicleStage } from "@/lib/automotive/vehicleStatus";

/**
 * GET /api/admin/automotive/margins
 * Returns vehicle-level acquisition cost, recon cost, selling price, gross profit,
 * days in stock, and ageing price-drop recommendations from marketplaceListings.
 */
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const nowMs = Date.now();

      const listings = await prisma.marketplaceListings.findMany({
        where: { companyId, itemType: "PRODUCT" },
        select: {
          id: true,
          name: true,
          make: true,
          model: true,
          year: true,
          vin: true,
          buyingPrice: true,
          reconCost: true,
          sellingPrice: true,
          finalPrice: true,
          quantity: true,
          isAvailable: true,
          status: true,
          fulfillmentStatus: true,
          listingMarketStatus: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      });

      const rows = listings.map((v) => {
        const acquisitionCost = Number(v.buyingPrice || 0);
        const reconCost = Number(v.reconCost || 0);
        const costBasis = acquisitionCost + reconCost;
        const sell = Number(v.finalPrice || v.sellingPrice || 0);
        const grossProfit = sell - costBasis;
        const marginPct = sell > 0 ? Number(((grossProfit / sell) * 100).toFixed(1)) : 0;
        const daysInStock = v.createdAt
          ? Math.max(0, Math.floor((nowMs - new Date(v.createdAt).getTime()) / (1000 * 60 * 60 * 24)))
          : 0;
        const stage = getVehicleStage(v);
        const isActiveAvailable = stage === "AVAILABLE";
        const ageingPriceDropAlert = isActiveAvailable && daysInStock > 45;

        return {
          ...v,
          stage,
          costPrice: acquisitionCost,
          reconCost,
          totalCostBasis: costBasis,
          effectiveSellingPrice: sell,
          grossProfit,
          marginPct,
          daysInStock,
          ageingPriceDropAlert,
        };
      });

      // Sold and archived vehicles are no longer stock.
      const stock = rows.filter((r) => !["SOLD", "ARCHIVED"].includes(r.stage));
      const totalCostValuation = stock.reduce((s, r) => s + r.totalCostBasis * Math.max(1, r.quantity || 1), 0);
      const totalReconCost = stock.reduce((s, r) => s + r.reconCost * Math.max(1, r.quantity || 1), 0);
      const totalRetailValuation = stock.reduce((s, r) => s + r.effectiveSellingPrice * Math.max(1, r.quantity || 1), 0);
      const ageingAlertCount = rows.filter((r) => r.ageingPriceDropAlert).length;
      // Without a buying price the margin is unknown, not 100%.
      const pricedRows = stock.filter((r) => r.effectiveSellingPrice > 0 && r.totalCostBasis > 0);
      const averageMarginPct =
        pricedRows.length > 0
          ? Number((pricedRows.reduce((s, r) => s + r.marginPct, 0) / pricedRows.length).toFixed(1))
          : 0;

      return NextResponse.json({
        success: true,
        data: {
          summary: {
            vehicleCount: stock.length,
            totalCostValuation,
            totalReconCost,
            totalRetailValuation,
            projectedGrossProfit: totalRetailValuation - totalCostValuation,
            averageMarginPct,
            ageingAlertCount,
          },
          vehicles: rows,
        },
      });
    } catch (error: any) {
      console.error("[AUTOMOTIVE_MARGINS_GET_ERROR]", error);
      return NextResponse.json({ success: false, message: "Failed to compute margins" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "reports.finance"] },
);
