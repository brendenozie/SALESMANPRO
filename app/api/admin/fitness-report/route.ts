import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveCompany, getFitnessReportData, periodStart } from "@/server/services/fitnessService";
import { outstandingBalance, sumIncome } from "@/lib/fitness/reports";
import { FITNESS_BOOKING, HOLDS_PLACE } from "@/lib/fitness/rules";

const getReportsLogic = async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const companyIdFromContext = context?.companyId;
  if (!companyIdFromContext) {
    return formatResponse(false, null, "Authorized tenant companyId is required", 403);
  }
  const company = await resolveCompany(companyIdFromContext);
  if (!company) {
    return formatResponse(false, null, "Company not found for the given identifier.", 404);
  }

  const period = searchParams.get("period") || "last30days";
  const cacheKey = buildTenantCacheKey(company.id, "fitness-report", { period });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const companyId = company.id;
  const dateRange = { gte: periodStart(period), lte: new Date() };

  const { income, ...baseMetrics } = await getFitnessReportData(companyId, period);

  // Booking Type Distribution (for chart)
  const bookingTypeDistribution = await prisma.booking.groupBy({
    by: ["bookingType"],
    where: { companyId, ...FITNESS_BOOKING, status: { in: [...HOLDS_PLACE] }, startTime: dateRange },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
  });
  const formattedBookingTypes = bookingTypeDistribution.map((item) => ({ name: item.bookingType.replace(/_/g, " "), value: item._count.id }));

  // The same payments as the total, spread over days or months.
  const trendData: { name: string; revenue: number }[] = [];
  const now = new Date();
  if (period === "lastyear" || period === "alltime") {
    for (let i = 11; i >= 0; i--) {
      const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const to = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      trendData.push({ name: from.toLocaleString("en-US", { month: "short", year: "2-digit" }), revenue: sumIncome(income, from, to) });
    }
  } else {
    for (let i = period === "last7days" ? 7 : 30; i >= 0; i--) {
      const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 23, 59, 59, 999);
      trendData.push({ name: from.toLocaleString("en-US", { day: "numeric", month: "short" }), revenue: sumIncome(income, from, to) });
    }
  }
  const [currency, outstanding] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).then((c) => c?.currency || "KES"),
    outstandingBalance(companyId),
  ]);
  const bySource = (["memberships", "sessions", "orders"] as const).map((source) => ({ name: source, value: sumIncome(income.filter((x) => x.source === source)) }));

  const reportSummary = {
    period: period,
    currency,
    outstandingBalance: outstanding,
    revenueBySource: bySource,
    totalRevenue: parseFloat(baseMetrics.totalRevenue.toFixed(2)),
    newMembers: baseMetrics.newMembers,
    totalMembers: baseMetrics.totalMembers,
    activeMembers: baseMetrics.activeMembers,
    attendanceRate: baseMetrics.attendanceRate,
    classAttendanceRate: baseMetrics.classAttendanceRate,
    totalBookings: baseMetrics.totalBookings,
    checkInsCount: baseMetrics.checkInsCount,
    mostBookedTrainer: baseMetrics.mostBookedTrainer,
    topPerformingClass: baseMetrics.topPerformingClass,
    equipmentRequiringMaint: baseMetrics.equipmentRequiringMaint,
    bookingTypeChartData: formattedBookingTypes,
    revenueTrendChartData: trendData,
  };

  try {
    await cacheSet(cacheKey, reportSummary, 60);
  } catch (e) {}

  return formatResponse(true, reportSummary, "Reports fetched successfully", 200);
};

export const GET = withApiHandler(getReportsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "reports.sales", "finance.view", "finance.reports"] });
