import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { CheckInStatus, EducatorStatus, FitnessMembershipStatus } from "@prisma/client";

export const GET = withApiHandler(
  async (_request, { params, user, companyId: contextCompanyId }) => {
    const rawCompanyIdentifier = (params?.slug as string) || contextCompanyId || "";
    const scope = await resolveAuthorizedCompany(user, rawCompanyIdentifier);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(
        false,
        { message: scope.error || "Authorized tenant companyId is required" },
        scope.error || "Forbidden",
        scope.status || 403
      );
    }
    const companyId = scope.companyId;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "fitness-dashboard-v2", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const weekStart = new Date(todayStart);
      weekStart.setDate(weekStart.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1));

      const [
        totalMembers,
        totalTrainers,
        monthlyCheckins,
        classesThisWeek,
        sessionsToday,
        newMembersThisMonth,
        sessions,
        weeklyCheckIns,
        classAttendanceRaw,
      ] = await prisma.$transaction([
        prisma.consumer.count({ where: { companyId } }),
        prisma.educator.count({ where: { companyId, status: EducatorStatus.ACTIVE } }),
        prisma.gymCheckIn.count({
          where: { companyId, status: CheckInStatus.SUCCESS, checkInTime: { gte: monthStart } },
        }),
        prisma.booking.count({ where: { companyId, bookingType: "CLASS", startTime: { gte: weekStart } } }),
        prisma.booking.count({ where: { companyId, startTime: { gte: todayStart, lte: todayEnd } } }),
        prisma.fitnessMembership.count({
          where: { companyId, status: FitnessMembershipStatus.ACTIVE, startDate: { gte: monthStart } },
        }),
        prisma.booking.findMany({
          where: { companyId, startTime: { gte: todayStart, lte: todayEnd } },
          take: 5,
          orderBy: { startTime: "asc" },
          select: { id: true, title: true, startTime: true, educator: { select: { user: { select: { name: true } } } } },
        }),
        prisma.gymCheckIn.findMany({
          where: { companyId, status: CheckInStatus.SUCCESS, checkInTime: { gte: weekStart } },
          select: { checkInTime: true },
        }),
        prisma.booking.groupBy({
          by: ["title"],
          where: { companyId, bookingType: "CLASS", startTime: { gte: monthStart } },
          _count: { id: true },
          orderBy: { _count: { id: "desc" } },
          take: 5,
        }),
      ]);

      // Aggregate weekly check-ins by day (Mon..Sun)
      const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const dayCounts = [0, 0, 0, 0, 0, 0, 0];
      for (const ci of weeklyCheckIns) {
        const jsDay = new Date(ci.checkInTime).getDay(); // 0=Sun..6=Sat
        const idx = jsDay === 0 ? 6 : jsDay - 1;
        dayCounts[idx] += 1;
      }
      const checkInTrends = dayLabels.map((label, idx) => ({ label, count: dayCounts[idx] }));

      const totalClassBookings = classAttendanceRaw.reduce((acc, row) => acc + row._count.id, 0);
      const classAttendance = classAttendanceRaw.map((row) => ({
        title: row.title || "Group Class",
        count: row._count.id,
        percentage: totalClassBookings > 0 ? Math.round((row._count.id / totalClassBookings) * 100) : 0,
      }));

      const responseData = {
        stats: { totalMembers, totalTrainers, monthlyCheckins, classesThisWeek, sessionsToday },
        membershipGoal: { target: 50, achieved: newMembersThisMonth },
        sessions: sessions.map((s) => ({
          id: s.id,
          title: s.title || "Personal Training",
          time: s.startTime?.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) || "N/A",
          instructor: s.educator?.user?.name || "Unassigned",
        })),
        charts: {
          checkInTrends,
          classAttendance,
        },
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch { }

      return formatResponse(true, responseData, "Fitness dashboard metrics retrieved", 200);
    } catch (error) {
      console.error("[FITNESS_DASHBOARD_FETCH_ERROR]", error);
      return formatResponse(false, { message: "Internal server error" }, "Error fetching fitness dashboard", 500);
    }
  },
  { requireAuth: true, requireTenant: true }
);
