import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

import { isAppointmentStatus } from "@/lib/healthcare/appointments";
import { ownsRecords } from "@/lib/auth/tenantRecords";
import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getCompanyAndUserIds(
  authorizedCompanyId: string | undefined,
  adminSlug: string | undefined,
  userRole: string | undefined,
) {
  const resolved = await resolveAuthorizedHealthcareCompany(
    authorizedCompanyId,
    adminSlug,
    userRole,
  );
  if (resolved.error) return resolved.error;
  const company = resolved.company;

  const companyUserIds = (
    await prisma.user.findMany({
      where: {
        OR: [{ companyId: company.id }, { Company: { some: { id: company.id } } }],
      },
      select: { id: true },
    })
  ).map((u) => u.id);

  return { company, companyUserIds };
}

async function getAppointments(
  request: Request,
  context: { params: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const { adminSlug } = context.params || {};
  const { searchParams } = new URL(request.url);

  const authResult = await getCompanyAndUserIds(
    context.companyId,
    adminSlug,
    context.user?.role,
  );
  if (!("company" in authResult)) return authResult;

  const { company, companyUserIds } = authResult;

  const filterStatus = searchParams.get("status");
  const searchKeyword = searchParams.get("search");
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const page = parseInt(searchParams.get("page") || "1", 10);
  const limit = clampLimit(searchParams.get("limit"), 10, 100);
  const sortBy = searchParams.get("sortBy") || "date";
  const sortOrder = searchParams.get("sortOrder") || "asc";

  if (isNaN(page) || page < 1 || isNaN(limit) || limit < 1) {
    return formatResponse(
      false,
      null,
      "Pagination parameters 'page' and 'limit' must be positive integers.",
      400,
    );
  }

  const validSortBy = ["date", "status", "createdAt"];
  if (!validSortBy.includes(sortBy)) {
    return formatResponse(false, null, "Invalid sortBy parameter.", 400);
  }

  const validSortOrder = ["asc", "desc"];
  if (!validSortOrder.includes(sortOrder)) {
    return formatResponse(false, null, "Invalid sortOrder parameter.", 400);
  }

  const cacheKey = buildTenantCacheKey(company.id, "health-appointemnts", {
    filterStatus: filterStatus || "All",
    searchKeyword: searchKeyword || "",
    startDate: startDate || "",
    endDate: endDate || "",
    page,
    limit,
    sortBy,
    sortOrder,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const whereClause: any = {
    OR: [{ companyId: company.id }, { userId: { in: companyUserIds } }],
  };

  if (filterStatus && filterStatus !== "All") {
    whereClause.status = filterStatus;
  }

  if (startDate || endDate) {
    whereClause.date = {};
    if (startDate) {
      whereClause.date.gte = new Date(startDate);
    }
    if (endDate) {
      const endOfDay = new Date(endDate);
      endOfDay.setDate(endOfDay.getDate() + 1);
      whereClause.date.lt = endOfDay;
    }
  }

  if (searchKeyword) {
    whereClause.AND = [
      {
        OR: [
          { user: { name: { contains: searchKeyword, mode: "insensitive" } } },
          { user: { email: { contains: searchKeyword, mode: "insensitive" } } },
          {
            OrderItem: {
              some: {
                marketplaceListing: { name: { contains: searchKeyword, mode: "insensitive" } },
              },
            },
          },
        ],
      },
    ];
  }

  const skip = (page - 1) * limit;

  const [totalItems, appointments] = await prisma.$transaction([
    prisma.appointment.count({ where: whereClause }),
    prisma.appointment.findMany({
      where: whereClause,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
      select: {
        id: true,
        date: true,
        status: true,
        service: true,
        createdAt: true,
        user: { select: { id: true, name: true } },
        doctor: { include: { User: { select: { name: true } } } },
        OrderItem: {
          select: { marketplaceListing: { select: { name: true } } },
          take: 1,
        },
      },
    }),
  ]);

  const formattedAppointments = appointments.map((appt) => ({
    id: appt.id,
    patientName: appt.user?.name || "N/A",
    doctorName: appt.doctor?.User?.name || "N/A",
    date: new Date(appt.date).toISOString().split("T")[0],
    time: new Date(appt.date).toISOString().slice(11, 16),
    status: appt.status,
    service:
      appt.OrderItem[0]?.marketplaceListing?.name || appt.service || "N/A Service",
  }));

  const payload = {
    appointments: formattedAppointments,
    totalItems,
    totalPages: Math.ceil(totalItems / limit),
    currentPage: page,
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {}

  return formatResponse(true, payload, "Appointments list fetched successfully", 200);
}

async function createAppointment(
  request: Request,
  context: { params: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const { adminSlug } = context.params || {};
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const { userId, date, time, serviceId, doctorId, status = "PENDING", companyId: bodyCompanyId } =
    body;

  if (!userId || !date || !serviceId) {
    return formatResponse(
      false,
      null,
      "Missing required fields: userId, date, serviceId",
      400,
    );
  }

  const authResult = await getCompanyAndUserIds(
    context.companyId,
    adminSlug || bodyCompanyId,
    context.user?.role,
  );
  if (!("company" in authResult)) return authResult;

  const { company } = authResult;

  const patientUser = await prisma.user.findFirst({
    where: {
      id: userId,
      OR: [{ companyId: company.id }, { Company: { some: { id: company.id } } }],
    },
    select: { id: true },
  });
  if (!patientUser) {
    return formatResponse(
      false,
      null,
      "Patient not found or not associated with this company",
      404,
    );
  }

  const serviceListing = await prisma.marketplaceListings.findUnique({
    where: { id: serviceId, companyId: company.id },
    select: { id: true, name: true, sellingPrice: true },
  });
  if (!serviceListing) {
    return formatResponse(
      false,
      null,
      "Service not found or not associated with this company",
      404,
    );
  }

  if (doctorId && !(await ownsRecords(company.id, "doctor", doctorId))) {
    return formatResponse(false, null, "Doctor not found in this clinic", 404);
  }
  if (!isAppointmentStatus(status)) return formatResponse(false, null, "Invalid appointment status", 400);
  const appointmentDateTime = new Date(`${date}T${String(time || "00:00").slice(0, 5)}:00.000Z`);

  const newAppointment = await prisma.appointment.create({
    data: {
      userId: patientUser.id,
      companyId: company.id,
      ...(doctorId ? { doctorId } : {}),
      service: serviceListing.name,
      date: appointmentDateTime,
      status,
      OrderItem: {
        create: {
          marketplaceListing: { connect: { id: serviceListing.id } },
          quantity: 1,
          price: serviceListing.sellingPrice,
          status: "PENDING",
          date,
          timeSlot: time,
          order: {
            create: {
              status: "PENDING",
              consumerId: patientUser.id,
              companyId: company.id,
            },
          },
        },
      },
    },
    include: {
      OrderItem: { include: { marketplaceListing: true } },
    },
  });

  try {
    await cacheDel(`tenant:${company.id}:health-appointemnts:*`);
    await cacheDel(`admin:health-appointemnts:*`);
  } catch (e) {}

  return formatResponse(
    true,
    { message: "Appointment created successfully", appointment: newAppointment },
    "Appointment created successfully",
    201,
  );
}

export const GET = withApiHandler(getAppointments, { allowedRoles: HEALTHCARE_STAFF_ROLES });
export const POST = withApiHandler(createAppointment, { allowedRoles: HEALTHCARE_STAFF_ROLES });
