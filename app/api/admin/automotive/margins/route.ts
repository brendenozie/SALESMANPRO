import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

/**
 * GET /api/admin/automotive/margins?companyId=...
 * Returns vehicle-level acquisition cost, selling price, gross profit, and stock valuation.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const tenantScope = await resolveAuthorizedCompany(auth.user, searchParams.get("companyId"));
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return NextResponse.json(
        { success: false, message: tenantScope.error || "Forbidden" },
        { status: tenantScope.status || 403 }
      );
    }

    const vehicles = await prisma.product.findMany({
      where: { companyId: tenantScope.companyId },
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
    return NextResponse.json({ success: false, message: error?.message || "Failed to compute margins" }, { status: 500 });
  }
}
