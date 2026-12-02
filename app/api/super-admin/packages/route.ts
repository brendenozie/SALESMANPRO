import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || "";
  const ghubaOnly = searchParams.get("ghubaOnly") === "true";

  const where: any = {};
  if (ghubaOnly) where.showOnGhuba = true;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { company: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const [packages, totalPackages, publishedPackages, ghubaPackages, customerPackages, redemptions] =
    await Promise.all([
      prisma.storePackage.findMany({
        where,
        include: {
          company: { select: { id: true, name: true, slug: true } },
          _count: { select: { components: true, tiers: true, customerPackages: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.storePackage.count(),
      prisma.storePackage.count({ where: { isPublished: true } }),
      prisma.storePackage.count({ where: { showOnGhuba: true, isPublished: true } }),
      prisma.customerPackage.findMany({
        select: { status: true, totalPaid: true, refundedAmount: true },
        take: 2000,
      }),
      prisma.packageRedemption.count({ where: { status: "COMPLETED" } }),
    ]);

  let grossRevenue = 0;
  let totalRefunded = 0;
  let activeEntitlements = 0;

  for (const cp of customerPackages) {
    if (cp.status !== "PENDING_PAYMENT") {
      grossRevenue += cp.totalPaid || 0;
      totalRefunded += cp.refundedAmount || 0;
    }
    if (cp.status === "ACTIVE" || cp.status === "PARTIALLY_REDEEMED") {
      activeEntitlements++;
    }
  }

  return formatResponse(
    true,
    {
      packages,
      stats: {
        totalPackages,
        publishedPackages,
        ghubaPackages,
        activeEntitlements,
        totalRedemptions: redemptions,
        grossRevenue: Number(grossRevenue.toFixed(2)),
        netRevenue: Number((grossRevenue - totalRefunded).toFixed(2)),
      },
    },
    "Platform packages fetched",
    200,
  );
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"],
});
