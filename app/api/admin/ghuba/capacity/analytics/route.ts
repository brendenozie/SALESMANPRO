import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async () => {
    try {
      // 1. Total Ghuba sellers
      const ghubaCompanies = await prisma.company.findMany({
        where: {
          OR: [{ storeOrigin: "GHUBA" }, { showOnGhuba: true }],
        },
        select: {
          id: true,
          name: true,
          slug: true,
          createdAt: true,
          subscriptionCompanies: {
            select: { id: true, status: true, plan: { select: { name: true } } },
          },
          Subscription: {
            select: { id: true, status: true, plan: { select: { name: true } } },
          },
        },
        take: 1000,
      });

      const totalSellers = ghubaCompanies.length;
      const companyIds = ghubaCompanies.map((c) => c.id);

      // 2. Active listings per company
      const activeListingsGroup = await prisma.marketplaceListings.groupBy({
        by: ["companyId"],
        where: {
          companyId: { in: companyIds },
          status: "ACTIVE",
          showOnGhuba: true,
          ghubaStatus: { not: "REJECTED" },
          isAvailable: true,
        },
        _count: { id: true },
      });

      const activeListingsMap = new Map<string, number>();
      let totalActiveListings = 0;
      activeListingsGroup.forEach((g) => {
        if (g.companyId) {
          activeListingsMap.set(g.companyId, g._count.id);
          totalActiveListings += g._count.id;
        }
      });

      // 3. Completed capacity purchases
      const purchases = await (prisma as any).listingCapacityPurchase.findMany({
        where: {
          companyId: { in: companyIds },
          status: "COMPLETED",
        },
        include: {
          package: { select: { id: true, name: true, listingSlots: true } },
        },
        take: 5000,
      });

      const purchasedCapacityByCompany = new Map<string, number>();
      const packageStatsMap = new Map<
        string,
        { name: string; count: number; revenue: number; slots: number }
      >();

      let totalCapacityRevenue = 0;
      let totalPurchasedSlots = 0;
      const payingCompaniesSet = new Set<string>();

      for (const p of purchases) {
        totalCapacityRevenue += p.amountPaid || 0;
        totalPurchasedSlots += p.slotsGranted || 0;
        payingCompaniesSet.add(p.companyId);

        const existingComp = purchasedCapacityByCompany.get(p.companyId) || 0;
        purchasedCapacityByCompany.set(p.companyId, existingComp + (p.slotsGranted || 0));

        const pkgName = p.package?.name || "Growth Package";
        const existingPkg = packageStatsMap.get(pkgName) || {
          name: pkgName,
          count: 0,
          revenue: 0,
          slots: 0,
        };
        existingPkg.count += 1;
        existingPkg.revenue += p.amountPaid || 0;
        existingPkg.slots += p.slotsGranted || 0;
        packageStatsMap.set(pkgName, existingPkg);
      }

      // 4. Sellers approaching limits (usage >= 80%) & SalesmanPro subscribers
      let sellersApproachingLimit = 0;
      let sellersAtLimit = 0;
      let subscribedToSalesmanPro = 0;

      for (const c of ghubaCompanies) {
        const activeCount = activeListingsMap.get(c.id) || 0;
        const purchased = purchasedCapacityByCompany.get(c.id) || 0;
        const hasActiveSub =
          c.subscriptionCompanies.some(
            (s) => s.status === "ACTIVE" || s.status === "TRIALING"
          ) || c.Subscription.some((s) => s.status === "ACTIVE");
        if (hasActiveSub) subscribedToSalesmanPro++;

        const baseSlots = 10;
        const totalCapacity = baseSlots + purchased;
        const usage = totalCapacity > 0 ? (activeCount / totalCapacity) * 100 : 100;

        if (activeCount >= totalCapacity) {
          sellersAtLimit++;
        } else if (usage >= 80) {
          sellersApproachingLimit++;
        }
      }

      const freeToPaidCapacityConversionRate =
        totalSellers > 0
          ? Math.round((payingCompaniesSet.size / totalSellers) * 1000) / 10
          : 0;

      const ghubaToSalesmanProConversionRate =
        totalSellers > 0
          ? Math.round((subscribedToSalesmanPro / totalSellers) * 1000) / 10
          : 0;

      const averageListingsPerSeller =
        totalSellers > 0 ? Math.round((totalActiveListings / totalSellers) * 10) / 10 : 0;

      const totalSystemCapacity = totalSellers * 10 + totalPurchasedSlots;
      const overallUtilizationPercent =
        totalSystemCapacity > 0
          ? Math.round((totalActiveListings / totalSystemCapacity) * 1000) / 10
          : 0;

      const packageBreakdown = Array.from(packageStatsMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      );

      return NextResponse.json({
        success: true,
        summary: {
          totalSellers,
          totalActiveListings,
          sellersApproachingLimit,
          sellersAtLimit,
          payingSellersCount: payingCompaniesSet.size,
          subscribedToSalesmanPro,
          totalCapacityRevenue,
          totalPurchasedSlots,
          freeToPaidCapacityConversionRate,
          ghubaToSalesmanProConversionRate,
          averageListingsPerSeller,
          overallUtilizationPercent,
        },
        packageBreakdown,
      });
    } catch (error) {
      console.error("Error in superadmin capacity analytics:", error);
      return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] }
);

