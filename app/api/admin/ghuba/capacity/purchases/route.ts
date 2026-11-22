import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async (req) => {
    try {
      const { searchParams } = new URL(req.url);
      const status = searchParams.get("status"); // COMPLETED | PENDING | FAILED
      const companyId = searchParams.get("companyId");
      const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

      if (companyId && !isValidObjectId(companyId)) {
        return NextResponse.json({ error: "Invalid companyId" }, { status: 400 });
      }

      const whereClause: any = {};
      if (status && status !== "ALL") whereClause.status = status;
      if (companyId) whereClause.companyId = companyId;

      const [purchases, audits, totalRevenueResult] = await Promise.all([
        (prisma as any).listingCapacityPurchase.findMany({
          where: whereClause,
          include: {
            company: { select: { id: true, name: true, slug: true, storeOrigin: true } },
            package: { select: { id: true, name: true, listingSlots: true } },
            user: { select: { id: true, name: true, email: true } },
          },
          orderBy: { createdAt: "desc" },
          take: limit,
        }),
        (prisma as any).listingEntitlementAudit.findMany({
          where: companyId ? { companyId } : {},
          include: {
            company: { select: { id: true, name: true, slug: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        (prisma as any).listingCapacityPurchase.aggregate({
          where: { status: "COMPLETED" },
          _sum: { amountPaid: true, slotsGranted: true },
          _count: { id: true },
        }),
      ]);

      return NextResponse.json({
        success: true,
        purchases,
        audits,
        metrics: {
          totalRevenue: totalRevenueResult?._sum?.amountPaid || 0,
          totalSlotsGranted: totalRevenueResult?._sum?.slotsGranted || 0,
          completedTransactions: totalRevenueResult?._count?.id || 0,
        },
      });
    } catch (error) {
      console.error("Error in superadmin GET capacity purchases:", error);
      return NextResponse.json({ error: "Failed to load transactions" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] }
);
