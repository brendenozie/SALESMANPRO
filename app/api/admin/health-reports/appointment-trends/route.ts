import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

async function getAppointmentTrends(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const { adminSlug } = context.params || {};
  const { searchParams } = new URL(request.url);

  const period = searchParams.get("period") || "monthly";
  const startDateParam = searchParams.get("startDate") || "";
  const endDateParam = searchParams.get("endDate") || "";

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    adminSlug,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const cacheKey = buildTenantCacheKey(companyId, "appointment-trends", {
    period,
    startDate: startDateParam,
    endDate: endDateParam,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  let startDate: Date;
  let endDate: Date;

  if (startDateParam && endDateParam) {
    startDate = new Date(startDateParam);
    endDate = new Date(endDateParam);
  } else {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    if (period === "monthly") {
      endDate = new Date(now);
      startDate = new Date(now);
      startDate.setMonth(now.getMonth() - 3);
    } else if (period === "weekly") {
      endDate = new Date(now);
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 28);
    } else {
      endDate = new Date(now);
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
    }
  }

  if (!endDateParam) {
    endDate.setDate(endDate.getDate() + 1);
  }

  const companyUserIds = (
    await prisma.user.findMany({
      where: {
        OR: [{ companyId }, { Company: { some: { id: companyId } } }],
      },
      select: { id: true },
      take: 1000,
    })
  ).map((u) => u.id);

  const appointments = await prisma.appointment.findMany({
    where: {
      OR: [
        { companyId },
        ...(companyUserIds.length > 0 ? [{ userId: { in: companyUserIds } }] : []),
      ],
      date: {
        gte: startDate,
        lt: endDate,
      },
    },
    orderBy: { date: "asc" },
    take: 1000,
    select: {
      date: true,
      status: true,
    },
  });

  const trendsData: {
    [key: string]: { total: number; completed: number; cancelled: number; scheduled: number };
  } = {};

  appointments.forEach((appt) => {
    let key: string;
    const apptDate = new Date(appt.date);

    if (period === "monthly") {
      key = `${apptDate.getFullYear()}-${(apptDate.getMonth() + 1).toString().padStart(2, "0")}`;
    } else if (period === "weekly") {
      const firstDayOfYear = new Date(apptDate.getFullYear(), 0, 1);
      const pastDays = (apptDate.getTime() - firstDayOfYear.getTime()) / 86400000;
      key = `${apptDate.getFullYear()}-W${Math.ceil(pastDays / 7).toString().padStart(2, "0")}`;
    } else {
      key = apptDate.toISOString().split("T")[0];
    }

    if (!trendsData[key]) {
      trendsData[key] = { total: 0, completed: 0, cancelled: 0, scheduled: 0 };
    }
    trendsData[key].total++;
    if (appt.status === "COMPLETED") trendsData[key].completed++;
    else if (appt.status === "CANCELED") trendsData[key].cancelled++;
    else if (appt.status === "PENDING" || appt.status === "CONFIRMED") {
      trendsData[key].scheduled++;
    }
  });

  const sortedKeys = Object.keys(trendsData).sort();
  const formattedData = sortedKeys.map((key) => ({
    period: key,
    ...trendsData[key],
  }));

  const payload = {
    reportName: "Appointment Trends",
    period: `${new Date(startDate).toLocaleDateString()} to ${new Date(endDate).toLocaleDateString()}`,
    data: formattedData,
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {
    console.error("Error caching appointment trends:", e);
  }

  return formatResponse(
    true,
    payload,
    "Appointment trends report generated successfully",
    200,
  );
}

export const GET = withApiHandler(getAppointmentTrends, {
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
