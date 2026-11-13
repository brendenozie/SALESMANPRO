import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

// Helper: start of a given day
const getStartOfDay = (date: Date) => {
  const newDate = new Date(date);
  newDate.setHours(0, 0, 0, 0);
  return newDate;
};

export const GET = withApiHandler(
  async (_request, { params }) => {
    const slugOrId = params?.slug as string;

    try {
      // Find the company by its slug to get the ID

      const cacheKey = buildTenantCacheKey(slugOrId, "serviceprovider", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
      const company = await prisma.company.findFirst({
        where: {
          OR: [
            ...(isObjectId ? [{ id: slugOrId }] : []),
            { slug: slugOrId },
          ],
        },
        select: { id: true },
      });

      if (!company) {
        return formatResponse(false, { message: "Company not found" });
      }

      const companyId = company.id;

      const now = new Date();
      const todayStart = getStartOfDay(now);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      // --- KPI STATS (Converged ServiceBooking + Legacy Booking) ---
      const [legacyBookingsToday, sbBookingsToday] = await Promise.all([
        prisma.booking.count({
          where: { companyId, createdAt: { gte: todayStart } },
        }),
        prisma.serviceBooking.count({
          where: { companyId, createdAt: { gte: todayStart } },
        }),
      ]);
      const newBookingsToday = legacyBookingsToday + sbBookingsToday;

      const [legacyClients, consumerCount] = await Promise.all([
        prisma.client.count({
          where: { companyId, membershipStatus: "ACTIVE" },
        }),
        prisma.consumer.count({
          where: { companyId },
        }),
      ]);
      const activeClients = legacyClients + consumerCount;

      const feedbackReceivedMonth = await prisma.testimonial.count({
        where: { companyId },
      });

      const [completedBookingsMonth, completedSbMonth] = await Promise.all([
        prisma.booking.findMany({
          where: {
            companyId,
            status: "COMPLETED",
            startTime: { gte: monthStart },
            endTime: { not: null },
          },
          select: { startTime: true, endTime: true },
        }),
        prisma.serviceBooking.findMany({
          where: {
            companyId,
            status: "COMPLETED",
            bookingDate: { gte: monthStart },
          },
          select: { durationMinutes: true },
        }),
      ]);

      const hoursWorkedMonth =
        completedBookingsMonth.reduce((total, booking) => {
          if (booking.startTime && booking.endTime) {
            const durationMillis =
              booking.endTime.getTime() - booking.startTime.getTime();
            return total + durationMillis / (1000 * 60 * 60);
          }
          return total;
        }, 0) +
        completedSbMonth.reduce(
          (total, sb) => total + (sb.durationMinutes || 30) / 60,
          0,
        );


      const pendingTasks = await prisma.task.count({
        where: {
          companyId,
          status: 'PENDING',
        },
      });

      // --- LISTS FOR UI ---
      const [upcomingSb, upcomingLegacy] = await Promise.all([
        prisma.serviceBooking.findMany({
          where: {
            companyId,
            status: { in: ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"] },
            bookingDate: { gte: todayStart },
          },
          take: 5,
          orderBy: { bookingDate: "asc" },
          select: {
            id: true,
            notes: true,
            customerName: true,
            bookingDate: true,
            marketplaceListing: { select: { title: true } },
          },
        }),
        prisma.booking.findMany({
          where: {
            companyId,
            status: "PENDING",
            startTime: { gte: now },
          },
          take: 5,
          orderBy: { startTime: "asc" },
          select: {
            id: true,
            title: true,
            startTime: true,
            client: { select: { user: { select: { name: true } } } },
          },
        }),
      ]);

      const upcomingBookings = [
        ...upcomingSb.map((b) => ({
          id: b.id,
          title: b.marketplaceListing?.title || b.notes || "Service Booking",
          clientName: b.customerName || "Unknown Client",
          startTime: b.bookingDate.toISOString(),
        })),
        ...upcomingLegacy.map((b) => ({
          id: b.id,
          title: b.title,
          clientName: b.client.user?.name || "Unknown Client",
          startTime: b.startTime?.toISOString() ?? "",
        })),
      ].slice(0, 5);

      const recentFeedback = await prisma.testimonial.findMany({
        where: { companyId, status: 'APPROVED' },
        take: 3,
        // orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          quote: true,
          authorName: true,
          rating: true,
        }
      });

      // --- CHART DATA ---
      // Chart 1: Service Trends (Bookings in last 7 days)
      const serviceTrends = await Promise.all(
        Array.from({ length: 7 }).map(async (_, i) => {
          const date = new Date();
          date.setDate(date.getDate() - i);
          const dayStart = getStartOfDay(date);
          const dayEnd = new Date(dayStart);
          dayEnd.setHours(23, 59, 59, 999);

          const [legacyCount, sbCount] = await Promise.all([
            prisma.booking.count({
              where: { companyId, createdAt: { gte: dayStart, lte: dayEnd } },
            }),
            prisma.serviceBooking.count({
              where: { companyId, createdAt: { gte: dayStart, lte: dayEnd } },
            }),
          ]);
          return { name: date.toLocaleDateString('en-US', { weekday: 'short' }), value: legacyCount + sbCount };
        })
      ).then((data) => data.reverse());

      // Chart 2: Client Engagement (Booking Status Breakdown)
      const [engagementData, sbEngagement] = await Promise.all([
        prisma.booking.groupBy({
          by: ['status'],
          where: { companyId, createdAt: { gte: monthStart } },
          _count: { id: true },
        }),
        prisma.serviceBooking.groupBy({
          by: ['status'],
          where: { companyId, createdAt: { gte: monthStart } },
          _count: { id: true },
        }),
      ]);

      const countStatus = (status: string) =>
        (engagementData.find((d) => d.status === status)?._count.id || 0) +
        (sbEngagement.find((d) => d.status === status)?._count.id || 0);

      const clientEngagement = {
        PENDING: countStatus('PENDING'),
        CONFIRMED: countStatus('CONFIRMED'),
        COMPLETED: countStatus('COMPLETED'),
        CANCELLED: countStatus('CANCELLED'),
      };

      // --- Final Response ---
      const responseData = {
        stats: {
          newBookings: newBookingsToday,
          activeClients: activeClients,
          feedbackReceived: feedbackReceivedMonth,
          hoursWorked: Math.round(hoursWorkedMonth),
        },
        alerts: {
          pendingTasks,
        },
        lists: {
          upcomingBookings,
          recentFeedback,
        },
        charts: {
          serviceTrends,
          clientEngagement,
        }
      };

      // --- CACHE THE RESPONSE ---
      try {
        await cacheSet(cacheKey, responseData, 60); // Cache for 60 seconds
      } catch (e) {
        console.error("Cache Set Error:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching service provider dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage });
    }
  },
  { requireAuth: true }
);
