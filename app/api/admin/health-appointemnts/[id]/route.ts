import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function authorizeAppointmentAccess(
  authorizedCompanyId: string | undefined,
  adminSlug: string | undefined,
  userRole: string | undefined,
  appointmentId: string,
) {
  const resolved = await resolveAuthorizedHealthcareCompany(
    authorizedCompanyId,
    adminSlug,
    userRole,
  );
  if (resolved.error) {
    return {
      success: false as const,
      data: null,
      error: "Company not found or access denied.",
      status: 403,
    };
  }
  const company = resolved.company;

  const companyUserIds = (
    await prisma.user.findMany({
      take: 1000,
      where: {
        OR: [{ companyId: company.id }, { Company: { some: { id: company.id } } }],
      },
      select: { id: true },
    })
  ).map((u) => u.id);

  const appointmentCheck = await prisma.appointment.findFirst({
    where: {
      id: appointmentId,
      OR: [{ companyId: company.id }, { userId: { in: companyUserIds } }],
    },
    select: { id: true },
  });

  if (!appointmentCheck) {
    return {
      success: false as const,
      data: null,
      error: "Appointment not found or not associated with this company.",
      status: 404,
    };
  }

  return {
    success: true as const,
    data: { company, companyUserIds },
    error: null,
    status: 200,
  };
}

async function getAppointment(
  _request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const authCheck = await authorizeAppointmentAccess(
    context.companyId,
    adminSlug,
    context.user?.role,
    id,
  );
  if (authCheck.success === false) {
    return formatResponse(false, null, authCheck.error, authCheck.status);
  }

  const companyId = authCheck.data.company.id;
  const cacheKey = buildTenantCacheKey(companyId, "health-appointemnts", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    select: {
      id: true,
      date: true,
      status: true,
      service: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true, phone: true } },
      doctor: { include: { User: { select: { name: true } } } },
      OrderItem: {
        select: {
          marketplaceListing: { select: { id: true, name: true, sellingPrice: true } },
        },
      },
    },
  });

  if (!appointment) {
    return formatResponse(false, null, "Appointment not found.", 404);
  }

  const formattedAppointment = {
    ...appointment,
    patientName: appointment.user?.name || "N/A",
    patientEmail: appointment.user?.email || "N/A",
    patientPhone: appointment.user?.phone || "N/A",
    doctorName: appointment.doctor?.User?.name || "N/A",
    service:
      appointment.OrderItem[0]?.marketplaceListing?.name ||
      appointment.service ||
      "N/A Service",
    serviceId: appointment.OrderItem[0]?.marketplaceListing?.id || null,
    servicePrice: appointment.OrderItem[0]?.marketplaceListing?.sellingPrice || 0,
    date: new Date(appointment.date).toISOString().split("T")[0],
    time: new Date(appointment.date).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };

  try {
    await cacheSet(cacheKey, formattedAppointment, 60);
  } catch (e) { }

  return formatResponse(
    true,
    formattedAppointment,
    "Appointment details fetched successfully",
    200,
  );
}

async function updateAppointment(
  request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { date, time, status } = body;

  const authCheck = await authorizeAppointmentAccess(
    context.companyId,
    adminSlug,
    context.user?.role,
    id,
  );
  if (authCheck.success === false) {
    return formatResponse(false, null, authCheck.error, authCheck.status);
  }

  const updateData: any = {};
  if (date && time) {
    updateData.date = new Date(`${date}T${time}`);
  } else if (date) {
    updateData.date = new Date(date);
  }
  if (status) {
    updateData.status = status;
  }

  const updatedAppointment = await prisma.appointment.update({
    where: { id },
    data: updateData,
  });

  try {
    await cacheDel(`tenant:${authCheck.data.company.id}:health-appointemnts:*`);
    await cacheDel(`admin:health-appointemnts:*`);
  } catch (e) { }

  return formatResponse(
    true,
    { message: "Appointment updated successfully", appointment: updatedAppointment },
    "Appointment updated successfully",
    200,
  );
}

async function deleteAppointment(
  _request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const authCheck = await authorizeAppointmentAccess(
    context.companyId,
    adminSlug,
    context.user?.role,
    id,
  );
  if (authCheck.success === false) {
    return formatResponse(false, null, authCheck.error, authCheck.status);
  }

  await prisma.orderItem.deleteMany({
    where: { appointmentId: id },
  });

  await prisma.appointment.delete({
    where: { id },
  });

  try {
    await cacheDel(`tenant:${authCheck.data.company.id}:health-appointemnts:*`);
    await cacheDel(`admin:health-appointemnts:*`);
  } catch (e) { }

  return formatResponse(
    true,
    { message: "Appointment deleted successfully" },
    "Appointment deleted successfully",
    200,
  );
}

export const GET = withApiHandler(getAppointment, { allowedRoles: HEALTHCARE_STAFF_ROLES });
export const PUT = withApiHandler(updateAppointment, { allowedRoles: HEALTHCARE_STAFF_ROLES });
export const DELETE = withApiHandler(deleteAppointment, { allowedRoles: HEALTHCARE_STAFF_ROLES });
