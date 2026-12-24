import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { Prisma } from "@prisma/client";
import { createAuthoritativeServiceBooking } from "@/lib/services/serviceLifecycle";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";
import { AppointmentError, bookFromReception, isAppointmentStatus } from "@/lib/healthcare/appointments";
import { ensureClinicPatient } from "@/lib/healthcare/patients";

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

// Deterministic ISO parsing to ensure format stability across any server hosting locale
function formatAppointmentData(appointment: any) {
  const dateObj = new Date(appointment.date);
  const pad = (n: number) => n.toString().padStart(2, "0");

  // Format Time cleanly to hh:mm AM/PM without system locale side-effects
  let hours = dateObj.getUTCHours();
  const minutes = pad(dateObj.getUTCMinutes());
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;

  return {
    id: appointment.id,
    userId: appointment.userId,
    patientName: appointment.contactName || (appointment.user?.name ?? "N/A"),
    notes: appointment.notes ?? "",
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
  userId: true,
  doctorId: true,
  contactName: true,
  notes: true,
  date: true,
  status: true,
  service: true,
  createdAt: true,
  user: { select: { name: true, email: true } },
  doctor: { select: { User: { select: { name: true } } } },
};

export const GET = withApiHandler(async (request, context) => {
  const authorizedCompanyId = context.companyId || context.user?.companyId;
  const user = context.user;
  if (!user) return formatResponse(false, null, "Unauthorized access", 401);

  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const companyId = authorizedCompanyId || requestedCompanyId;
  const searchTerm = searchParams.get("searchTerm");
  const filterStatus = searchParams.get("filterStatus");
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.max(
    1,
    Math.min(100, Number(searchParams.get("limit") || 20)),
  );
  const skip = (page - 1) * limit;
  const order = searchParams.get("order") === "desc" ? ("desc" as const) : ("asc" as const);

  if (!companyId)
    return formatResponse(false, null, "Company identifier is required", 400);
  if (authorizedCompanyId && requestedCompanyId && requestedCompanyId !== authorizedCompanyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant appointment access denied", 403);
  }

  // Generate an explicit cache key for exact parameters
  const cacheKey = `admin:appointments:${companyId}:list:${user.role}:${user.id}:${searchTerm || "none"}:${filterStatus || "all"}:${page}:${limit}:${order}`;

  try {
    const cachedData = await cacheGet<any>(cacheKey);
    if (cachedData) {
      const response = formatResponse(
        true,
        cachedData,
        "Appointments index parsed from cache",
        200,
      );
      response.headers.set(
        "Cache-Control",
        "private, no-store",
      );
      return response;
    }
  } catch (e) { }

  const where: any = { companyId };

  if (!isClinicWideStaff(user.role)) {
    where.doctor = { userId: user.id };
  }

  if (filterStatus && filterStatus !== "All") {
    where.status = filterStatus;
  }

  if (searchTerm) {
    where.OR = [
      { user: { name: { contains: searchTerm, mode: "insensitive" } } },
      { contactName: { contains: searchTerm, mode: "insensitive" } },
      {
        doctor: {
          User: { name: { contains: searchTerm, mode: "insensitive" } },
        },
      },
      { service: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  try {
    const sbWhere: any = { companyId };
    if (!isClinicWideStaff(user.role)) {
      sbWhere.assignedStaff = { userId: user.id };
    }
    if (filterStatus && filterStatus !== "All") {
      sbWhere.status = filterStatus;
    }
    if (searchTerm) {
      sbWhere.OR = [
        { customerName: { contains: searchTerm, mode: "insensitive" } },
        { notes: { contains: searchTerm, mode: "insensitive" } },
        { assignedStaff: { user: { name: { contains: searchTerm, mode: "insensitive" } } } },
      ];
    }

    const [serviceBookings, sbTotal, appointments, legacyTotal] = await Promise.all([
      prisma.serviceBooking.findMany({
        where: sbWhere,
        include: {
          assignedStaff: { select: { user: { select: { name: true } } } },
          marketplaceListing: { select: { name: true } },
        },
        orderBy: { bookingDate: order },
        take: limit,
      }),
      prisma.serviceBooking.count({ where: sbWhere }),
      prisma.appointment.findMany({
        where,
        select: baseSelect,
        orderBy: { date: order },
        skip,
        take: limit,
      }),
      prisma.appointment.count({ where }),
    ]);

    const formatted = [
      ...serviceBookings.map(formatServiceBookingAsAppointment),
      ...appointments.map((a: any) => ({ ...formatAppointmentData(a), source: "LEGACY_APPOINTMENT" })),
    ].sort((a, b) => (order === "desc" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))).slice(0, limit);

    const total = sbTotal + legacyTotal;
    const responseData = {
      data: formatted,
      meta: { page, limit, total, pages: Math.ceil(total / limit) },
    };

    try {
      await cacheSet(cacheKey, responseData, 60);
    } catch (e) { }

    const response = formatResponse(
      true,
      responseData,
      "Appointments fetched successfully",
      200,
    );
    response.headers.set(
      "Cache-Control",
      "private, no-store",
    );
    return response;
  } catch (error) {
    return formatResponse(
      false,
      null,
      "Internal database retrieval failure",
      500,
    );
  }
}, { requireAuth: true, requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { doctorId: ["doctor", "user", "staffProfile"], assignedStaffId: "staffProfile", patientId: "patient", consumerId: "consumer" } });

export const POST = withApiHandler(async (request, context) => {
  const { user, companyId: authorizedCompanyId } = context;
  if (!user)
    return formatResponse(false, null, "Unauthorized access token", 401);

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { userId, doctorId, service, date, time, status, companyId: requestedCompanyId } = body;
    const companyId = authorizedCompanyId || requestedCompanyId;

    if (!userId || !date || !time || !companyId) {
      return formatResponse(false, null, "Required fields are missing", 400);
    }
    if (authorizedCompanyId && requestedCompanyId && requestedCompanyId !== authorizedCompanyId) {
      return formatResponse(false, null, "Forbidden: Cross-tenant appointment creation denied", 403);
    }

    const ownDoctor = isClinicWideStaff(user.role)
      ? null
      : await prisma.doctor.findFirst({ where: { userId: user.id, companyId }, select: { id: true } });
    if (!isClinicWideStaff(user.role) && (!ownDoctor || ![ownDoctor.id, user.id].includes(doctorId))) {
      return formatResponse(
        false,
        null,
        "Privilege violation: Cannot bind scheduling profiles to another actor",
        403,
      );
    }

    // Explicit UTC date compilation string
    const appointmentDateTime = new Date(`${date}T${time}:00.000Z`);
    if (isNaN(appointmentDateTime.getTime())) {
      return formatResponse(
        false,
        null,
        "Invalid date timestamp parameters",
        400,
      );
    }

    // P2-3 Adapter: Route new appointments into authoritative ServiceBooking
    const [patientUser, staffProfile, consumer, doctorRecord, patientRecord] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, phone: true } }),
      !doctorId ? null : prisma.staffProfile.findFirst({
        where: { companyId, OR: [{ id: doctorId }, { userId: doctorId }] },
        select: { id: true, user: { select: { name: true } } },
      }),
      prisma.consumer.findFirst({ where: { userId }, select: { id: true } }),
      !doctorId ? null : prisma.doctor.findFirst({
        where: { companyId, OR: [{ id: doctorId }, { userId: doctorId }] },
        select: { id: true, User: { select: { name: true } } },
      }),
      ensureClinicPatient(companyId, { patientUserId: userId }),
    ]);

    if (doctorRecord || patientRecord) {
      if (!patientRecord) return formatResponse(false, null, "Patient not found in this clinic", 404);
      if (doctorId && !doctorRecord) return formatResponse(false, null, "Doctor not found in this clinic", 404);
      if (status && !isAppointmentStatus(status)) return formatResponse(false, null, "Invalid appointment status", 400);
      const created = await bookFromReception({
        companyId,
        person: patientRecord,
        doctorId: doctorRecord?.id ?? null,
        service,
        date,
        time: String(time).slice(0, 5),
        status,
        notes: body.notes,
      });
      return formatResponse(true, formatAppointmentData(created), "Appointment recorded successfully", 201);
    }

    if (!staffProfile) return formatResponse(false, null, "Patient not found in this clinic", 404);
    const { booking } = await createAuthoritativeServiceBooking({
      companyId,
      assignedStaffId: staffProfile?.id ?? null,
      consumerId: consumer?.id ?? null,
      customerName: patientUser?.name || "Customer",
      customerPhone: patientUser?.phone || "0000000000",
      customerEmail: patientUser?.email ?? null,
      bookingDate: date,
      startTime: String(time).slice(0, 5),
      durationMinutes: Number(body.durationMinutes) || 30,
      channel: "POS",
      notes: service || "Appointment",
      actorId: user.id,
      actorRole: user.role,
    });

    try {
      await cacheDel(`tenant:${companyId}:appointments:*`);
      await cacheDel(`admin:appointments:*`);
    } catch (e) { }

    return formatResponse(
      true,
      formatServiceBookingAsAppointment({
        ...booking,
        assignedStaff: staffProfile ? { user: staffProfile.user } : null,
      }),
      "Appointment recorded successfully",
      201,
    );
  } catch (error: any) {
    if (error instanceof AppointmentError) return formatResponse(false, null, error.message, error.status);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002")
        return formatResponse(
          false,
          null,
          "Time-slot booking resource conflict",
          409,
        );
      if (error.code === "P2003")
        return formatResponse(
          false,
          null,
          "Relation integrity tracking match failed",
          400,
        );
    }
    return formatResponse(
      false,
      null,
      "Execution write transaction failure",
      500,
    );
  }
}, { requireAuth: true, requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { doctorId: ["doctor", "user", "staffProfile"], assignedStaffId: "staffProfile", patientId: "patient", consumerId: "consumer" } });
