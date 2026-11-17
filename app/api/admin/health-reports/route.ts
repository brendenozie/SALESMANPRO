import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

  export const GET = withApiHandler(
    async (
      request: Request,
      context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
    ) => {
      const { searchParams } = new URL(request.url);
      const resolved = await resolveAuthorizedHealthcareCompany(
        context.companyId,
        context.params?.adminSlug || searchParams.get("companyId"),
        context.user?.role,
      );
      if (resolved.error) return resolved.error;
      const companyId = resolved.company.id;

      const startDate = searchParams.get("startDate") || "";
      const endDate = searchParams.get("endDate") || "";

      const cacheKey = buildTenantCacheKey(companyId, "health-reports-summary", {
        startDate,
        endDate,
      });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const dateFilter: any = {};
      if (startDate) dateFilter.gte = new Date(startDate);
      if (endDate) dateFilter.lte = new Date(endDate);
      const hasDateFilter = Object.keys(dateFilter).length > 0;

      const [
        totalPatients,
        totalDoctors,
        totalAppointments,
        completedAppointments,
        canceledAppointments,
        totalPrescriptions,
        dispensedPrescriptions,
        paidRevenueAgg,
        pendingRevenueAgg,
      ] = await Promise.all([
        prisma.patient.count({ where: { user: { companyId } } }),
        prisma.doctor.count({ where: { companyId, status: "ACTIVE" } }),
        prisma.appointment.count({
          where: { companyId, ...(hasDateFilter ? { date: dateFilter } : {}) },
        }),
        prisma.appointment.count({
          where: {
            companyId,
            status: "COMPLETED",
            ...(hasDateFilter ? { date: dateFilter } : {}),
          },
        }),
        prisma.appointment.count({
          where: {
            companyId,
            status: "CANCELED",
            ...(hasDateFilter ? { date: dateFilter } : {}),
          },
        }),
        prisma.prescription.count({
          where: { companyId, ...(hasDateFilter ? { issuedDate: dateFilter } : {}) },
        }),
        prisma.prescription.count({
          where: {
            companyId,
            status: "DISPENSED",
            ...(hasDateFilter ? { issuedDate: dateFilter } : {}),
          },
        }),
        prisma.patientInvoices.aggregate({
          _sum: { amount: true },
          where: {
            companyId,
            status: "PAID",
            ...(hasDateFilter ? { invoiceDate: dateFilter } : {}),
          },
        }),
        prisma.patientInvoices.aggregate({
          _sum: { amount: true },
          where: {
            companyId,
            status: { in: ["PENDING", "OVERDUE", "PARTIALLY_PAID"] },
            ...(hasDateFilter ? { invoiceDate: dateFilter } : {}),
          },
        }),
      ]);

            const summary = {
              companyId,
              period: startDate && endDate ? `${startDate} to ${endDate}` : "All Time",
              totalPatients,
              totalDoctors,
              appointments: {
                total: totalAppointments,
                completed: completedAppointments,
                canceled: canceledAppointments,
              },
      prescriptions: {
        total: totalPrescriptions,
          dispensed: dispensedPrescriptions,
      },
      financials: {
        paidRevenue: paidRevenueAgg._sum.amount || 0,
          outstandingBalance: pendingRevenueAgg._sum.amount || 0,
      },
    };

  try {
    await cacheSet(cacheKey, summary, 60);
  } catch (e) { }

return formatResponse(true, summary, "Healthcare summary report generated", 200);
  },
{ allowedRoles: HEALTHCARE_STAFF_ROLES },
);
