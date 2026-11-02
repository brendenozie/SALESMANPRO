import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

function isAuthorizedSuperadmin(user: any): boolean {
  if (!user) return false;
  return (
    user.role === "SUPER_ADMIN" ||
    user.role === "ADMIN" ||
    user.role === "admin" ||
    user.email === process.env.ADMIN_EMAIL
  );
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isAuthorizedSuperadmin(user)) {
      return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status"); // COMPLETED | PENDING | FAILED
    const companyId = searchParams.get("companyId");
    const limit = parseInt(searchParams.get("limit") || "50", 10);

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
  } catch (error: any) {
    console.error("Error in superadmin GET capacity purchases:", error);
    return NextResponse.json({ error: error?.message || "Failed to load transactions" }, { status: 500 });
  }
}

