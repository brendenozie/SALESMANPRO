// app/api/patient/appointments/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticatePatientRequest } from "@/lib/healthcare/auth";
import { cacheDel } from "@/lib/cache";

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
  const patientId = authCtx.patientUserId;

  const parsed_body = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { status, notes } = body;

    const isStaff = ["ADMIN", "SUPER_ADMIN", "DOCTOR", "STAFF", "STAFF_MEMBER"].includes(
      (authCtx.user.role || "").toUpperCase(),
    );
    if (status && !isStaff && status !== "CANCELED") {
      return formatResponse(
        false,
        null,
        "Patients can only cancel their own appointments",
        403,
      );
    }

    try {
      // Verify appointment belongs to patient
      const existingAppointment = await prisma.appointment.findUnique({
        where: { id },
        select: { userId: true },
      });

      if (!existingAppointment || existingAppointment.userId !== patientId) {
        return formatResponse(false, null, "Unauthorized or Appointment not found", 403);
      }

      const updateData: any = {};
      if (status) updateData.status = status;
      if (typeof notes !== "undefined") updateData.notes = notes; // patient may add cancellation notes

      const updatedAppointment = await prisma.appointment.update({
        where: { id },
        data: updateData,
        select: {
          id: true,
          service: true,
          date: true,
          status: true,
          createdAt: true,
          userId: true,
          user: { select: { name: true } },
          doctorId: true,
        },
      });

      // fetch patient's and doctor's user names separately if we have their IDs
      let patientName = "N/A";
      if (updatedAppointment.userId) {
        const patientUser = await prisma.user.findUnique({
          where: { id: updatedAppointment.userId },
          select: { name: true },
        });
        patientName = patientUser?.name || "N/A";
      }

      let doctorName = "N/A";
      if (updatedAppointment.doctorId) {
        const doctorUser = await prisma.user.findUnique({
          where: { id: updatedAppointment.doctorId },
          select: { name: true },
        });
        doctorName = doctorUser?.name || "N/A";
      }

      const formattedUpdatedAppointment = {
        id: updatedAppointment.id,
        patientName,
        doctorName,
        service: updatedAppointment.service || "N/A",
        date: updatedAppointment.date
          ? new Date(updatedAppointment.date).toISOString().split("T")[0]
          : "N/A",
        timeSlot: (updatedAppointment as any).timeSlot || "N/A",
        status: updatedAppointment.status,
        notes: typeof notes !== "undefined" ? notes : "N/A",
        createdAt: updatedAppointment.createdAt
          ? new Date(updatedAppointment.createdAt).toLocaleDateString()
          : "N/A",
      };

      try {
        await cacheDel(`patient:appointments:${patientId}:*`);
      } catch (e) { }

      return formatResponse(true, formattedUpdatedAppointment);
    } catch (err: any) {
      console.error(`PUT /api/patient/appointments/${id} error:`, err);
      return formatResponse(false, null, "Internal server error", 500);
    }
  }

  export const PUT = withApiHandler(putHandler);
