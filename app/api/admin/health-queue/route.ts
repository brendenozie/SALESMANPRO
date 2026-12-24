import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES, resolveScopedCompanyId } from "@/lib/healthcare/auth";
import { businessNow } from "@/lib/services/bookingPolicies";
import { AppointmentError, appointmentTime, changeAppointment, clinicPolicies } from "@/lib/healthcare/appointments";
import { AppointmentStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_QUEUE_STATUSES: AppointmentStatus[] = [
  "PENDING",
  "SCHEDULED",
  "CONFIRMED",
  "CHECKED_IN",
  "WAITING",
  "IN_CONSULTATION",
  "COMPLETED",
  "NO_SHOW",
  "CANCELED",
];

export const GET = withApiHandler(
  async (request: Request, context: { companyId?: string }) => {
    const { searchParams } = new URL(request.url);
    const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    const dateParam = searchParams.get("date");
    const statusParam = searchParams.get("status") || "ALL";

    const company = dateParam ? null : await prisma.company.findUnique({ where: { id: companyId }, select: { serviceBookingPolicies: true } });
    const targetDate = new Date(`${dateParam || businessNow(clinicPolicies(company?.serviceBookingPolicies)).date}T00:00:00.000Z`);
    if (Number.isNaN(targetDate.getTime())) return formatResponse(false, null, "Invalid date", 400);
    const dayStart = new Date(targetDate);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(targetDate);
    dayEnd.setUTCHours(23, 59, 59, 999);

    const whereClause: any = {
      companyId,
      date: { gte: dayStart, lte: dayEnd },
    };
    if (statusParam !== "ALL" && ALLOWED_QUEUE_STATUSES.includes(statusParam as AppointmentStatus)) {
      whereClause.status = statusParam;
    }

    const appointments = await prisma.appointment.findMany({
      take: 500,
      where: whereClause,
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        Patient: { select: { id: true } },
        doctor: { include: { User: { select: { name: true } } } },
      },
      orderBy: { date: "asc" },
    });

    const appointmentIds = appointments.map((a) => a.id);
    const encounters = appointmentIds.length
      ? await prisma.clinicalEncounter.findMany({
          take: 500,
          where: { companyId, appointmentId: { in: appointmentIds } },
          select: {
            id: true,
            appointmentId: true,
            triageLevel: true,
            bloodPressure: true,
            temperature: true,
            pulseRate: true,
            oxygenSaturation: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [];

    const encounterMap = new Map<string, (typeof encounters)[number]>();
    for (const enc of encounters) {
      if (enc.appointmentId && !encounterMap.has(enc.appointmentId)) {
        encounterMap.set(enc.appointmentId, enc);
      }
    }

    const queue = appointments.map((appt) => {
      const triage = encounterMap.get(appt.id);
      return {
        id: appt.id,
        patientId: appt.Patient?.id || null,
        patientUserId: appt.userId,
        patientName: appt.contactName || appt.user?.name || "Walk-in Patient",
        patientPhone: appt.contactPhone || appt.user?.phone || "N/A",
        notes: appt.notes || "",
        doctorId: appt.doctorId,
        doctorName: appt.doctor?.User?.name || "Unassigned",
        service: appt.service || "General Consultation",
        date: new Date(appt.date).toISOString(),
        time: appointmentTime(appt.date),
        status: appt.status,
        hasTriage: Boolean(triage),
        triageLevel: triage?.triageLevel || null,
        vitalsSummary: triage
          ? {
              bloodPressure: triage.bloodPressure,
              pulseRate: triage.pulseRate,
              temperature: triage.temperature,
              oxygenSaturation: triage.oxygenSaturation,
            }
          : null,
      };
    });

    return formatResponse(true, queue, "Queue fetched successfully", 200);
  },
  { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { appointmentIds: "appointment", appointmentId: "appointment", patientId: "patient", doctorId: ["doctor", "user", "staffProfile"] } },
);

export const PATCH = withApiHandler(
  async (request: Request, context: { companyId?: string }) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { appointmentId, status, companyId: bodyCompanyId } = body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    if (!appointmentId || !status) {
      return formatResponse(false, null, "appointmentId and status are required", 400);
    }

    if (!ALLOWED_QUEUE_STATUSES.includes(status as AppointmentStatus)) {
      return formatResponse(false, null, "Invalid queue status", 400);
    }

    try {
      const updated = await changeAppointment({ id: appointmentId, scope: { companyId }, by: "STAFF", status, reason: body.reason });
      return formatResponse(true, { id: updated.id, status: updated.status }, "Queue status updated", 200);
    } catch (error) {
      if (error instanceof AppointmentError) return formatResponse(false, null, error.message, error.status);
      throw error;
    }
  },
  { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { appointmentIds: "appointment", appointmentId: "appointment", patientId: "patient", doctorId: ["doctor", "user", "staffProfile"] } },
);
