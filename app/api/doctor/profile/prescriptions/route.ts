// app/api/doctor/prescriptions/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticateDoctorRequest } from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getHandler(request: Request) {
  const authCtx = await authenticateDoctorRequest(request);
  if (authCtx.error) return authCtx.error;
  const doctorId = authCtx.doctor.id;

  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId");
  const status = searchParams.get("status"); // 'PENDING', 'DISPENSED', 'EXPIRED', 'All'
  const searchTerm = searchParams.get("searchTerm") || "";

  try {
    const whereClause: any = { doctorId };

    if (patientId) {
      whereClause.patientId = patientId;
    }
    if (status && status !== "All") {
      whereClause.status = status;
    }

    let prescriptions = await prisma.prescription.findMany({
      take: 500,
      where: whereClause,
      include: {
        patient: { include: { user: { select: { name: true } } } },
        doctor: { include: { User: { select: { name: true } } } },
      },
      orderBy: { issuedDate: "desc" },
    });

    // Client-side filtering for search term
    if (searchTerm) {
      const lowerCaseSearchTerm = searchTerm.toLowerCase();
      prescriptions = prescriptions.filter(
        (rx) =>
          rx.patient?.user.name?.toLowerCase().includes(lowerCaseSearchTerm) ||
          rx.medication?.toLowerCase().includes(lowerCaseSearchTerm) ||
          rx.dosage?.toLowerCase().includes(lowerCaseSearchTerm)
      );
    }

    const formattedPrescriptions = prescriptions.map((rx) => ({
      id: rx.id,
      patientId: rx.patientId,
      patientName: rx.patient?.user.name || "N/A",
      doctorId: rx.doctorId,
      doctorName: rx.doctor?.User?.name || "N/A",
      medication: rx.medication,
      dosage: rx.dosage,
      instructions: rx.instructions || "N/A",
      issuedDate: rx.issuedDate
        ? new Date(rx.issuedDate).toISOString().split("T")[0]
        : "N/A",
      expiryDate: rx.expiryDate
        ? new Date(rx.expiryDate).toISOString().split("T")[0]
        : "N/A",
      status: rx.status,
      notes: rx.notes || "N/A",
      createdAt: rx.createdAt
        ? new Date(rx.createdAt).toLocaleDateString()
        : "N/A",
    }));

    return formatResponse(true, formattedPrescriptions, "Prescriptions fetched successfully");
  } catch (err: any) {
    console.error("GET /api/doctor/prescriptions error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export const GET = withApiHandler(getHandler);

async function postHandler(request: Request, context: any) {
  const authCtx = await authenticateDoctorRequest(request);
  if (authCtx.error) return authCtx.error;
  const doctorId = authCtx.doctor.id;
  const companyId = context.companyId || context.user?.companyId || authCtx.doctor.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Doctor is not linked to a clinic", 400);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { patientUserId, patientId, medication, dosage, instructions, expiryDate, notes } = body;

  if ((!patientUserId && !patientId) || !medication || !dosage) {
    return formatResponse(
      false,
      null,
      "Missing required fields: patient, medication, dosage",
      400,
    );
  }

  const patientRecord = patientId
    ? await prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, userId: true, user: { select: { companyId: true, name: true } } },
    })
    : await prisma.patient.findUnique({
      where: { userId: patientUserId },
      select: { id: true, userId: true, user: { select: { companyId: true, name: true } } },
    });

  if (!patientRecord || patientRecord.user?.companyId !== companyId) {
    return formatResponse(
      false,
      null,
      "Forbidden: Patient does not belong to this clinic",
      403,
    );
  }

  const created = await prisma.prescription.create({
    data: {
      doctorId,
      patientId: patientRecord.id,
      userId: patientRecord.userId,
      companyId,
      medication,
      dosage,
      instructions: instructions || null,
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      notes: notes || null,
      status: "PENDING",
    },
    include: {
      patient: { include: { user: { select: { name: true } } } },
      doctor: { include: { User: { select: { name: true } } } },
    },
  });

  const formatted = {
    id: created.id,
    patientId: created.patientId,
    patientName: created.patient?.user?.name || "N/A",
    doctorId: created.doctorId,
    doctorName: created.doctor?.User?.name || "N/A",
    medication: created.medication,
    dosage: created.dosage,
    instructions: created.instructions || "N/A",
    issuedDate: created.issuedDate
      ? new Date(created.issuedDate).toISOString().split("T")[0]
      : "N/A",
    expiryDate: created.expiryDate
      ? new Date(created.expiryDate).toISOString().split("T")[0]
      : "N/A",
    status: created.status,
    notes: created.notes || "N/A",
    createdAt: created.createdAt
      ? new Date(created.createdAt).toLocaleDateString()
      : "N/A",
  };

  return formatResponse(true, formatted, "Prescription created successfully", 201);
}

export const POST = withApiHandler(postHandler);
