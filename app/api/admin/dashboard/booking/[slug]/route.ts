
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
  async (_request, context) => {
    const slugOrId = context.params?.slug as string;

    if (!slugOrId) {
        return formatResponse(false, null, "Company ID is required", 400);
    }

    try {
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
        return formatResponse(false, null, "Company not found", 404);
      }

      if (
        context.user?.role !== "SUPER_ADMIN" &&
        context.companyId &&
        company.id !== context.companyId
      ) {
        return formatResponse(false, null, "Forbidden: Cross-tenant dashboard access denied", 403);
      }

      const companyId = company.id;
      const cacheKey = buildTenantCacheKey(companyId, "booking", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const now = new Date();
      const todayStart = getStartOfDay(now);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      // --- KPI STATS (Converged ServiceBooking + Legacy Booking) ---
      const [legacyUpcoming, sbUpcoming] = await Promise.all([
        prisma.booking.count({
          where: { companyId, status: "PENDING", startTime: { gte: todayStart } },
        }),
        prisma.serviceBooking.count({
          where: {
            companyId,
            status: { in: ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"] },
            bookingDate: { gte: todayStart },
          },
        }),
      ]);
      const upcomingBookingsCount = legacyUpcoming + sbUpcoming;

      const [legacyClientsCount, consumerCount] = await Promise.all([
        prisma.client.count({ where: { companyId } }),
        prisma.consumer.count({ where: { companyId } }),
      ]);
      const activeClientsCount = legacyClientsCount + consumerCount;

      const [legacyCompletedMonth, sbCompletedMonth] = await Promise.all([
        prisma.booking.count({
          where: { companyId, status: "COMPLETED", startTime: { gte: monthStart } },
        }),
        prisma.serviceBooking.count({
          where: { companyId, status: "COMPLETED", bookingDate: { gte: monthStart } },
        }),
      ]);
      const completedBookingsMonthCount = legacyCompletedMonth + sbCompletedMonth;

      // Stat 4: Hours This Week
      const weekStart = getStartOfDay(new Date());
      weekStart.setDate(weekStart.getDate() - weekStart.getDay()); // Start of the current week (Sunday)

      const [completedBookingsWeek, completedSbWeek] = await Promise.all([
        prisma.booking.findMany({
          where: {
            companyId,
            status: "COMPLETED",
            startTime: { gte: weekStart },
            endTime: { not: null },
          },
          select: { startTime: true, endTime: true },
        }),
        prisma.serviceBooking.findMany({
          where: {
            companyId,
            status: "COMPLETED",
            bookingDate: { gte: weekStart },
          },
          select: { durationMinutes: true },
        }),
      ]);

      const hoursWorkedWeek =
        completedBookingsWeek.reduce((total, booking) => {
          if (booking.startTime && booking.endTime) {
            const durationMillis =
              booking.endTime.getTime() - booking.startTime.getTime();
            return total + durationMillis / (1000 * 60 * 60);
          }
          return total;
        }, 0) +
        completedSbWeek.reduce(
          (total: number, sb: any) => total + (sb.durationMinutes || 30) / 60,
          0,
        );

      // --- LISTS FOR UI ---
      const [upcomingSbAppointments, upcomingLegacyAppointments] = await Promise.all([
        prisma.serviceBooking.findMany({
          where: {
            companyId,
            status: { in: ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"] },
            bookingDate: { gte: todayStart },
          },
          take: 4,
          orderBy: { bookingDate: "asc" },
          select: {
            id: true,
            status: true,
            bookingDate: true,
            startTime: true,
            customerName: true,
          },
        }),
        prisma.appointment.findMany({
          where: {
            companyId,
            status: { in: ["SCHEDULED", "PENDING"] },
            date: { gte: todayStart },
          },
          take: 4,
          orderBy: { date: "asc" },
          select: {
            id: true,
            status: true,
            date: true,
            user: { select: { name: true } },
          },
        }),
      ]);

      // --- CHART DATA ---
      // Chart 1: Booking Volume Trend (Last 7 Days)
      const bookingVolumeTrend = await Promise.all(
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

      // Chart 2: Monthly Conversion/Completion Rate
      const [conversionRateData, sbConversionData] = await Promise.all([
        prisma.booking.groupBy({
          by: ['status'],
          where: { companyId, startTime: { gte: monthStart } },
          _count: { id: true },
        }),
        prisma.serviceBooking.groupBy({
          by: ['status'],
          where: { companyId, bookingDate: { gte: monthStart } },
          _count: { id: true },
        }),
      ]);

      const countStatus = (status: string) =>
        (conversionRateData.find((d: any) => d.status === status)?._count.id || 0) +
        (sbConversionData.find((d: any) => d.status === status)?._count.id || 0);

      const monthlyConversion = {
        PENDING: countStatus('PENDING'),
        CONFIRMED: countStatus('CONFIRMED'),
        COMPLETED: countStatus('COMPLETED'),
        CANCELLED: countStatus('CANCELLED'),
      };

      // --- Final Response ---
      const responseData = {
        stats: {
          upcomingBookings: upcomingBookingsCount,
          totalClients: activeClientsCount,
          completedSessions: completedBookingsMonthCount,
          hoursThisWeek: Math.round(hoursWorkedWeek),
        },
        appointments: [
          ...upcomingSbAppointments.map((sb: any) => ({
            id: sb.id,
            name: sb.customerName || 'Unknown Client',
            type: sb.status === 'PENDING' ? 'New Appointment' : 'Service Booking',
            time: sb.startTime,
            date: sb.bookingDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          })),
          ...upcomingLegacyAppointments.map((a) => ({
            id: a.id,
            name: a.user?.name || 'Unknown Client',
            type: a.status === 'PENDING' ? 'New Appointment' : 'Consultation',
            time: a.date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
            date: a.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          })),
        ].slice(0, 4),
        charts: {
            bookingVolume: bookingVolumeTrend,
            monthlyConversion: monthlyConversion,
        }
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache booking dashboard data:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching booking appointments dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage });
    }
  },
  { requireAuth: true }
);