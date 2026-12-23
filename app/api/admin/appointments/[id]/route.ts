import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { transitionServiceBookingStatus } from "@/lib/services/serviceLifecycle";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

const isClinicWideStaff = (role?: string | null) =>
  ["ADMIN", "SUPER_ADMIN", "STAFF", "STAFF_MEMBER"].includes(String(role || "").toUpperCase());

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
function formatServiceBookingAsAppointment(sb: any) {
  const dateStr = sb.bookingDate
    ? new Date(sb.bookingDate).toISOString().split("T")[0]
    : "N/A";
  let displayTime = sb.startTime || "09:00";
  const [hRaw, mRaw] = displayTime.split(":");
  const hNum = Number(hRaw);
  if (!isNaN(hNum)) {
    const ampm = hNum >= 12 ? "PM" : "AM";
    const h12 = hNum % 12 || 12;
    displayTime = `${String(h12).padStart(2, "0")}:${(mRaw || "00").padStart(2, "0")} ${ampm}`;
  }
  return {
    id: sb.id,
    patientName: sb.customerName ?? "N/A",
    doctorId: sb.assignedStaffId ?? null,
    doctorName: sb.assignedStaff?.user?.name ?? "N/A",
    date: dateStr,
    time: displayTime,
    status: sb.status,
    service: sb.marketplaceListing?.name || sb.notes || "Service",
    createdAt: sb.createdAt
      ? new Date(sb.createdAt).toISOString().split("T")[0]
      : "N/A",
    source: "SERVICE_BOOKING",
  };
}

function formatAppointmentData(appointment: any) {
  const dateObj = new Date(appointment.date);
  const pad = (n: number) => n.toString().padStart(2, "0");

  let hours = dateObj.getUTCHours();
  const minutes = pad(dateObj.getUTCMinutes());
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;

  return {
    id: appointment.id,
    patientName: appointment.user?.name ?? "N/A",
    doctorId: appointment.doctorId,
    doctorName: appointment.doctor?.User?.name ?? "N/A",
    date:
      dateObj.getUTCFullYear() +
      "-" +
      pad(dateObj.getUTCMonth() + 1) +
      "-" +
      pad(dateObj.getUTCDate()),
    time: `${pad(hours)}:${minutes} ${ampm}`,
    status: appointment.status,
    service: appointment.service ?? "N/A",
    createdAt: appointment.createdAt
      ? new Date(appointment.createdAt).toISOString().split("T")[0]
      : "N/A",
  };
}

const baseSelect = {
  id: true,
  doctorId: true,
  date: true,
  status: true,
  service: true,
  createdAt: true,
  companyId: true,
  user: { select: { name: true, email: true } },
  doctor: { select: { User: { select: { name: true } } } },
};

export const GET = withApiHandler(async (request, context) => {
  
  const authorizedCompanyId = context.companyId || context.user?.companyId;
  const user = context.user;

  if (!user)
    return formatResponse(false, null, "Unauthorized access parameters", 401);

  const resolvedParams = await context.params;
  const { id } = resolvedParams;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid appointment ID", 400);
  }
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const companyId = authorizedCompanyId || requestedCompanyId;

  if (!companyId)
    return formatResponse(
      false,
      null,
      "Company target boundary is required",
      400,
    );
  if (authorizedCompanyId && requestedCompanyId && requestedCompanyId !== authorizedCompanyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const cacheKey = `admin:appointments:${companyId}:item:${id}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached)
      return formatResponse(
        true,
        cached,
        "Fetched single appointment from cache",
        200,
      );
  } catch (e) {}

  try {
    const sb = await prisma.serviceBooking.findFirst({
      where: {
        id,
        companyId,
        ...(isClinicWideStaff(user.role) ? {} : { assignedStaff: { userId: user.id } }),
      },
      include: {
        assignedStaff: { select: { user: { select: { name: true } } } },
        marketplaceListing: { select: { name: true } },
      },
    });

    if (sb) {
      const formattedSb = formatServiceBookingAsAppointment(sb);
      try {
        await cacheSet(cacheKey, formattedSb, 60);
      } catch (e) {}
      return formatResponse(true, formattedSb, "Appointment retrieved successfully", 200);
    }

    const appointment = await prisma.appointment.findFirst({
      where: {
        id,
        companyId,
        ...(isClinicWideStaff(user.role) ? {} : { doctorId: user.id }),
      },
      select: baseSelect,
    });

    if (!appointment)
      return formatResponse(
        false,
        null,
        "Target booking profile record missing",
        404,
      );

    const formatted = formatAppointmentData(appointment);
    try {
      await cacheSet(cacheKey, formatted, 60);
    } catch (e) {}

    return formatResponse(
      true,
      formatted,
      "Appointment retrieved successfully",
      200,
    );
  } catch (error) {
    return formatResponse(
      false,
      null,
      "Data layer querying execution fault",
      500,
    );
  }
}, { requireAuth: true, requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: ["appointment", "serviceBooking"], doctorId: ["doctor", "user", "staffProfile"], assignedStaffId: "staffProfile", bookingId: ["serviceBooking", "booking"] } });

export const PUT = withApiHandler(async (request, context) => {
  
  const authorizedCompanyId = context.companyId || context.user?.companyId;
  const user = context.user;
  if (!user)
    return formatResponse(false, null, "Unauthorized access parameters", 401);

  const resolvedParams = await context.params;
  const { id } = resolvedParams;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid appointment ID", 400);
  }

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { userId, doctorId, service, date, time, status, companyId: requestedCompanyId } = body;
    const companyId = authorizedCompanyId || requestedCompanyId;

    if (!companyId)
      return formatResponse(
        false,
        null,
        "Company context tracker value required",
        400,
      );
    if (authorizedCompanyId && requestedCompanyId && requestedCompanyId !== authorizedCompanyId) {
      return formatResponse(false, null, "Forbidden: Cross-tenant modification denied", 403);
    }

    // P2-3 Adapter: Check ServiceBooking first
    const existingSb = await prisma.serviceBooking.findFirst({
      where: {
        id,
        companyId,
        ...(isClinicWideStaff(user.role) ? {} : { assignedStaff: { userId: user.id } }),
      },
    });

    if (existingSb) {
      let updatedSb: any = existingSb;
      if (status || date || time || (doctorId && isClinicWideStaff(user.role))) {
        const targetStatus =
          status || (date || time ? "RESCHEDULE_REQUESTED" : existingSb.status);
        updatedSb = await transitionServiceBookingStatus({
          bookingId: id,
          companyId,
          toStatus: targetStatus,
          actorId: user.id || "",
          actorRole: user.role || "",
          assignedStaffId: doctorId && isClinicWideStaff(user.role) ? doctorId : undefined,
          newDate: date,
          newStartTime: time ? String(time).slice(0, 5) : undefined,
        });
      }
      if (service !== undefined) {
        updatedSb = await prisma.serviceBooking.update({
          where: { id },
          data: { notes: service },
          include: {
            assignedStaff: { select: { user: { select: { name: true } } } },
            marketplaceListing: { select: { name: true } },
          },
        });
      }
      try {
        await cacheDel(`tenant:${companyId}:appointments:*`);
        await cacheDel(`admin:appointments:*`);
        await cacheDel(`admin:appointments:${companyId}:item:${id}`);
      } catch (e) {}
      return formatResponse(
        true,
        formatServiceBookingAsAppointment(updatedSb),
        "Appointment profile updated safely",
        200,
      );
    }

    // Secure Verification Step: Confirm ownership within matching business boundary bounds
    const existing = await prisma.appointment.findFirst({
      where: {
        id,
        companyId,
        ...(isClinicWideStaff(user.role) ? {} : { doctorId: user.id }),
      },
      select: { date: true },
    });

    if (!existing)
      return formatResponse(
        false,
        null,
        "Appointment entry missing or access out of bounds",
        404,
      );

    const updateData: any = {};
    if (service !== undefined) updateData.service = service;
    if (status !== undefined) updateData.status = status;
    if (userId) updateData.userId = userId;
    if (doctorId && isClinicWideStaff(user.role)) updateData.doctorId = doctorId;

    if (date || time) {
      const baseDate = new Date(existing.date);
      const targetDateStr = date ?? baseDate.toISOString().split("T")[0];
      const targetTimeStr =
        time ?? baseDate.toISOString().split("T")[1].slice(0, 5);
      updateData.date = new Date(`${targetDateStr}T${targetTimeStr}:00.000Z`);
    }

    // Scoped update mutation to block cross-tenant parameter injections
    const updated = await prisma.appointment.update({
      where: { id, companyId },
      data: updateData,
      select: baseSelect,
    });

    try {
      await cacheDel(`tenant:${companyId}:appointments:*`);
      await cacheDel(`admin:appointments:*`);
      await cacheDel(`admin:appointments:${companyId}:item:${id}`);
    } catch (e) {}

    return formatResponse(
      true,
      formatAppointmentData(updated),
      "Appointment profile updated safely",
      200,
    );
  } catch (error) {
    return formatResponse(
      false,
      null,
      "Failed to apply resource update modifications",
      500,
    );
  }
}, { requireAuth: true, requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: ["appointment", "serviceBooking"], doctorId: ["doctor", "user", "staffProfile"], assignedStaffId: "staffProfile", bookingId: ["serviceBooking", "booking"] } });

export const DELETE = withApiHandler(async (request, context) => {
  const authorizedCompanyId = context.companyId || context.user?.companyId;
  const user = context.user;
  if (!user)
    return formatResponse(false, null, "Unauthorized access parameters", 401);

  const resolvedParams = await context.params;
  const { id } = resolvedParams;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid appointment ID", 400);
  }
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const companyId = authorizedCompanyId || requestedCompanyId;

  if (!companyId)
    return formatResponse(
      false,
      null,
      "Company identifier tracking reference required",
      400,
    );
  if (authorizedCompanyId && requestedCompanyId && requestedCompanyId !== authorizedCompanyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant deletion denied", 403);
  }

  try {
    const existingSb = await prisma.serviceBooking.findFirst({
      where: {
        id,
        companyId,
        ...(isClinicWideStaff(user.role) ? {} : { assignedStaff: { userId: user.id } }),
      },
      select: { id: true },
    });

    if (existingSb) {
      await transitionServiceBookingStatus({
        bookingId: id,
        companyId,
        toStatus: "CANCELLED",
        actorId: user.id || "",
        actorRole: user.role || "",
        reason: "Cancelled via admin appointments adapter",
      });
      try {
        await cacheDel(`tenant:${companyId}:appointments:*`);
        await cacheDel(`admin:appointments:*`);
        await cacheDel(`admin:appointments:${companyId}:item:${id}`);
      } catch (e) {}
      return formatResponse(true, { deletedId: id }, "Appointment cancelled successfully", 200);
    }

    const deletedResult = await prisma.appointment.deleteMany({
      where: {
        id,
        companyId,
        ...(isClinicWideStaff(user.role) ? {} : { doctorId: user.id }),
      },
    });

    if (!deletedResult.count) {
      return formatResponse(
        false,
        null,
        "Appointment record missing or delete execution blocked",
        404,
      );
    }

    try {
      await cacheDel(`tenant:${companyId}:appointments:*`);
      await cacheDel(`admin:appointments:*`);
      await cacheDel(`admin:appointments:${companyId}:item:${id}`);
    } catch (e) {}

    return formatResponse(
      true,
      { deletedId: id },
      "Appointment profile purged successfully",
      200,
    );
  } catch (error) {
    return formatResponse(
      false,
      null,
      "Failed to completely purge target item resource entry",
      500,
    );
  }
}, { requireAuth: true, requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: ["appointment", "serviceBooking"], doctorId: ["doctor", "user", "staffProfile"], assignedStaffId: "staffProfile", bookingId: ["serviceBooking", "booking"] } });
