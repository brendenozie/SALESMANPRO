import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Expertise } from "@prisma/client";

export const GET = withApiHandler(
  async (_request, { params }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true, currency: true, settings: { select: { currency: true } } },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const companyId = companyRecord.id;
    const currency = companyRecord.settings?.currency || companyRecord.currency || "KES";

    try {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const travelExpertise: Expertise[] = [
        "ADVENTURE_TRAVEL",
        "FAMILY_VACATIONS",
        "LUXURY_TRAVEL",
        "ECOTOURISM",
        "CRUISES",
        "CULTURAL_TOURS",
        "HONEYMOONS",
      ];

      const cacheKey = buildTenantCacheKey(companyId, "travel", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch {}

      const [
        totalDestinations,
        totalBookings,
        revenueData,
        financialSummary,
        activeTourGuides,
        upcomingToursCount,
        upcomingToursList,
      ] = await prisma.$transaction([
        prisma.destination.count({ where: { companyId } }),
        prisma.booking.count({ where: { companyId } }),
        prisma.booking.aggregate({
          _sum: { amountPaid: true, totalPrice: true },
          where: {
            companyId,
            createdAt: { gte: monthStart },
            status: { in: ["CONFIRMED", "COMPLETED"] },
          },
        }),
        prisma.booking.aggregate({
          _sum: { totalPrice: true, amountPaid: true, balanceDue: true, refundAmount: true },
          where: { companyId, status: { not: "CANCELLED" } },
        }),
        prisma.expert.count({
          where: { companyId, status: "ACTIVE", expertise: { hasSome: travelExpertise } },
        }),
        prisma.booking.count({
          where: { companyId, startDate: { gte: now }, status: "CONFIRMED" },
        }),
        prisma.booking.findMany({
          where: { companyId, startDate: { gte: now }, status: "CONFIRMED" },
          take: 3,
          orderBy: { startDate: "asc" },
          select: {
            id: true,
            title: true,
            startDate: true,
            destination: { select: { name: true } },
          },
        }),
      ]);

      const monthlyRevenue = revenueData._sum.amountPaid || revenueData._sum.totalPrice || 0;
      const grossBookingValue = financialSummary._sum.totalPrice || 0;
      const amountCollected = financialSummary._sum.amountPaid || 0;
      const outstandingBalance =
        financialSummary._sum.balanceDue ?? Math.max(0, grossBookingValue - amountCollected);
      const totalRefunds = financialSummary._sum.refundAmount || 0;

      const responseData = {
        stats: {
          currency,
          totalDestinations,
          totalBookings,
          monthlyRevenue,
          grossBookingValue,
          amountCollected,
          outstandingBalance,
          totalRefunds,
          activeTourGuides,
          upcomingTours: upcomingToursCount,
        },
        tours: upcomingToursList.map((tour) => ({
          id: tour.id,
          title: tour.title || "Untitled Tour",
          date:
            tour.startDate?.toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
              day: "numeric",
            }) || "N/A",
          location: tour.destination?.name || "Multiple Locations",
        })),
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Cache Set Error:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching travel dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, {
        message: "Failed to fetch dashboard data",
        error: errorMessage,
      });
    }
  },
  { requireAuth: true, requireTenant: true },
);
