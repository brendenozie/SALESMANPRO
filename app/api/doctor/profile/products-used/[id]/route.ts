// app/api/doctor/appointments/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { verifyAuth } from "@/lib/verifyAuth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function putHandler(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id } = params; // Appointment ID
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const doctorId = searchParams.get("doctorId"); // Doctor making the update
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { status, notes } = body; // Only allow status and notes to be updated

  if (!doctorId) {
    return formatResponse(false, null, "Missing doctorId", 400);
  }

  try {
    // Verify that this appointment belongs to the doctor making the request
    const existingAppointment = await prisma.appointment.findUnique({
      where: { id },
      select: { doctorId: true },
    });

    if (!existingAppointment || existingAppointment.doctorId !== doctorId) {
      return formatResponse(
        false,
        null,
        "Unauthorized or Appointment not found",
        403
      );
    }

    const dataToUpdate: any = { status };
    if (typeof notes !== "undefined") dataToUpdate.notes = notes;

    const updatedAppointment = await prisma.appointment.update({
      where: { id },
      data: dataToUpdate,
      include: {
        user: { select: { name: true, email: true, phone: true } },
        doctor: { include: { User: { select: { name: true } } } },
      },
    });

    const formattedUpdatedAppointment = {
      id: updatedAppointment.id,
      patientName: updatedAppointment.user?.name || "N/A",
      patientEmail: updatedAppointment.user?.email || "N/A",
      patientPhone: updatedAppointment.user?.phone || "N/A",
      doctorName: updatedAppointment.doctor?.User?.name || "N/A",
      service: updatedAppointment.service || "N/A",
      date: updatedAppointment.date
        ? new Date(updatedAppointment.date).toISOString().split("T")[0]
        : "N/A",
      timeSlot: (updatedAppointment as any).timeSlot || "N/A",
      status: updatedAppointment.status,
      notes: (updatedAppointment as any).notes || "N/A",
      createdAt: updatedAppointment.createdAt
        ? new Date(updatedAppointment.createdAt).toLocaleDateString()
        : "N/A",
    };

    return formatResponse(
      true,
      formattedUpdatedAppointment,
      "Appointment updated successfully"
    );
  } catch (err: any) {
    console.error(`PUT /api/doctor/appointments/${id} error:`, err);
    return formatResponse(
      false,
      null,
      "Internal server error",
      500
    );
  }
}

export const PUT = withApiHandler(putHandler);
