// app/api/patient/appointments/[id]/route.ts
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticatePatientRequest } from "@/lib/healthcare/auth";
import { AppointmentError, appointmentTime, changeAppointment } from "@/lib/healthcare/appointments";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
async function putHandler(request: Request, { params }: { params: { id: string } }) {
  const { id } = params; // Appointment ID
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const authCtx = await authenticatePatientRequest(request);
  if (authCtx.error) return authCtx.error;

  const parsed_body = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  try {
    const updated = await changeAppointment({
      id,
      scope: { userId: authCtx.patientUserId },
      by: "PATIENT",
      status: body.status,
      date: body.date,
      time: body.time,
      reason: body.reason ?? body.notes,
    });
    return formatResponse(true, {
      id: updated.id,
      doctorName: updated.doctor?.User?.name || "N/A",
      service: updated.service || "N/A",
      date: updated.date.toISOString().split("T")[0],
      timeSlot: appointmentTime(updated.date),
      status: updated.status,
    });
  } catch (err: any) {
    if (err instanceof AppointmentError) return formatResponse(false, null, err.message, err.status);
    console.error(`PUT /api/patient/appointments/${id} error:`, err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export const PUT = withApiHandler(putHandler);
