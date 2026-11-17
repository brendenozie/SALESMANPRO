import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

export const GET = withApiHandler(
  async (_request, { params, user, companyId: authorizedCompanyId }) => {
    const requestedSlugOrId = params?.slug as string;

    if (!requestedSlugOrId) {
      return formatResponse(false, null, "Company ID is required", 400);
    }

    const resolved = await resolveAuthorizedHealthcareCompany(
      authorizedCompanyId,
      requestedSlugOrId,
      user?.role,
    );
    if (resolved.error) return resolved.error;
    const companyId = resolved.company.id;

    try {
      const cacheKey = buildTenantCacheKey(companyId, "healthcare", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const now = new Date();
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(now);
      todayEnd.setHours(23, 59, 59, 999);

      const totalActivePatients = await prisma.patient.count({
        where: { user: { companyId, status: "ACTIVE" } },
      });

      const upcomingAppointments = await prisma.appointment.count({
        where: {
          companyId,
          status: { in: ["SCHEDULED", "PENDING", "CONFIRMED"] },
          date: { gte: todayStart, lte: todayEnd },
        },
      });

      const unsignedDocuments = await prisma.prescription.count({
        where: { companyId, status: "PENDING" },
      });

      const activePhysicians = await prisma.doctor.count({
        where: { companyId, status: "ACTIVE" },
      });

      const revenueAggregate = await prisma.patientInvoices.aggregate({
        _sum: { amount: true },
        where: {
          companyId,
          status: "PAID",
          invoiceDate: { gte: todayStart, lte: todayEnd },
        },
      });
      const todaysRevenue = revenueAggregate._sum.amount || 0;

      const criticalAlerts = await prisma.task.findMany({
        where: {
          companyId,
          priority: "HIGH",
          status: "PENDING",
        },
        take: 2,
        select: { id: true, taskName: true, dueTime: true },
      });

      const recentActivitiesRaw = await prisma.userActivity.findMany({
        where: { user: { companyId } },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { id: true, activityType: true, details: true, createdAt: true },
      });

      const recentActivities = recentActivitiesRaw.map((act) => ({
        id: act.id,
        type: act.activityType,
        description: `Activity of type "${act.activityType}" was recorded.`,
        time: act.createdAt?.toLocaleTimeString() || "N/A",
      }));

      const responseData = {
        metrics: {
          totalActivePatients,
          upcomingAppointments,
          unsignedDocuments,
          activePhysicians,
          todaysRevenue,
        },
        criticalAlerts,
        recentActivities,
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache healthcare dashboard data:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching healthcare dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, {
        message: "Failed to fetch dashboard data",
        error: errorMessage,
      });
    }
  },
  { requireAuth: true, allowedRoles: HEALTHCARE_STAFF_ROLES },
);
