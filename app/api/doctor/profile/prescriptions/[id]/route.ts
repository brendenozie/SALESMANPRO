// app/api/doctor/prescriptions/[id]/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticateDoctorRequest } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function putHandler(request: Request, { params }: { params: { id: string } }) {
  const authCtx = await authenticateDoctorRequest(request);
  if (authCtx.error) return authCtx.error;
  const doctorId = authCtx.doctor.id;

  const { id } = params; // Prescription ID
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { status, notes, instructions, expiryDate } = body; // Allow specific fields to be updated

  try {
    // Verify that this prescription was issued by the doctor making the request
    const existingPrescription = await prisma.prescription.findUnique({
      where: { id },
      select: { doctorId: true, status: true },
    });

    if (!existingPrescription || existingPrescription.doctorId !== doctorId) {
      return formatResponse(false, null, "Unauthorized or Prescription not found", 403);
    }
    if (existingPrescription.status === "DISPENSED") {
      return formatResponse(false, null, "A dispensed prescription can no longer be changed", 409);
    }
    if (status && !["PENDING", "ACTIVE", "CANCELED", "EXPIRED"].includes(status)) {
      return formatResponse(false, null, "Prescriptions are marked dispensed by the pharmacy", 400);
    }

    const updatedPrescription = await prisma.prescription.update({
      where: { id },
      data: {
        status,
        notes,
        instructions,
        expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      },
      include: {
        patient: { include: { user: true } },
        doctor: { include: { User: { select: { name: true } } } },
      },
    });

    const formattedUpdatedPrescription = {
      id: updatedPrescription.id,
      patientId: updatedPrescription.patientId,
      patientName: updatedPrescription.patient?.user.name || "N/A",
      doctorId: updatedPrescription.doctorId,
      doctorName: updatedPrescription.doctor?.User?.name || "N/A",
      medication: updatedPrescription.medication,
      dosage: updatedPrescription.dosage,
      instructions: updatedPrescription.instructions || "N/A",
      issuedDate: updatedPrescription.issuedDate
        ? new Date(updatedPrescription.issuedDate).toISOString().split("T")[0]
        : "N/A",
      expiryDate: updatedPrescription.expiryDate
        ? new Date(updatedPrescription.expiryDate).toISOString().split("T")[0]
        : "N/A",
      status: updatedPrescription.status,
      notes: updatedPrescription.notes || "N/A",
      createdAt: updatedPrescription.createdAt
        ? new Date(updatedPrescription.createdAt).toLocaleDateString()
        : "N/A",
    };

    return formatResponse(true, formattedUpdatedPrescription, "Prescription updated successfully");
  } catch (err: any) {
    console.error(`PUT /api/doctor/prescriptions/${id} error:`, err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export const PUT = withApiHandler(putHandler);
