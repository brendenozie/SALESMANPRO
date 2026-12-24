import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb"; // Adjust path as needed

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticateDoctorRequest } from "@/lib/healthcare/auth";
import { AppointmentError, appointmentTime, changeAppointment } from "@/lib/healthcare/appointments";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
/**
 * Handler to update an appointment's status or notes by the assigned doctor.
 */
async function updateAppointment(
  request: Request,
  { params }: { params: { id: string } }
) {
  // 1. Authentication & Ownership Check
  const authCtx = await authenticateDoctorRequest(request);
  if (authCtx.error) return authCtx.error;
  const doctorId = authCtx.doctor.id;

  const { id } = params; // Appointment ID
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  // 2. Read and Parse JSON body
  let body;
  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    body = parsed_body.data as any;
  } catch {
    return formatResponse(false, null, "Invalid JSON body provided.", 400);
  }

  const { status, notes } = body;

  // 3. Validation
  if (!status && notes === undefined) {
    return formatResponse(false, null, "Update requires at least 'status' or 'notes' field.", 400);
  }

  try {
    // 4. The scope limits this to the doctor's own appointments
    const updated = await changeAppointment({ id, scope: { doctorId }, by: "STAFF", status: status || undefined, notes, reason: body.reason });

    const formattedUpdatedAppointment = {
      id: updated.id,
      patientName: updated.contactName || updated.user?.name || "N/A",
      patientPhone: updated.contactPhone || updated.user?.phone || "N/A",
      doctorName: updated.doctor?.User?.name || "N/A",
      service: updated.service || "N/A",
      date: updated.date.toISOString().split("T")[0],
      timeSlot: appointmentTime(updated.date),
      status: updated.status,
      notes: updated.notes || "",
    };

    return formatResponse(
      true,
      formattedUpdatedAppointment,
      "Appointment status and notes updated successfully.",
      200
    );
  } catch (err: any) {
    if (err instanceof AppointmentError) return formatResponse(false, null, err.message, err.status);
    console.error(`PUT /api/doctor/appointments/${id} error:`, err);
    return formatResponse(
      false,
      null,
      "Internal server error.",
      500
    );
  }
}

// Export wrapped handler
export const PUT = withApiHandler(updateAppointment);
