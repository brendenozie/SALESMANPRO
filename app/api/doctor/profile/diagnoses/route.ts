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
  const companyId = authCtx.doctor.companyId;

  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId");

  const whereClause: any = {
    doctorId,
    ...(companyId ? { companyId } : {}),
    ...(patientId ? { patientId } : {}),
  };

  const diagnoses = await prisma.diagnosis.findMany({
    take: 500,
    where: whereClause,
    include: {
      patient: { include: { user: { select: { id: true, name: true } } } },
      doctor: { include: { User: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  const formatted = diagnoses.map((d) => ({
    id: d.id,
    patientId: d.patientId,
    patientName: d.patient?.user?.name || "N/A",
    doctorId: d.doctorId,
    doctorName: d.doctor?.User?.name || "N/A",
    diagnosis: d.diagnosis,
    notes: d.notes || "",
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  }));

  return formatResponse(true, formatted, "Diagnoses fetched successfully");
}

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
  const { patientUserId, patientId, diagnosis, notes } = body;

  if ((!patientUserId && !patientId) || !diagnosis?.trim()) {
    return formatResponse(
      false,
      null,
      "Missing required fields: patient and diagnosis",
      400,
    );
  }

  const patientRecord = patientId
    ? await prisma.patient.findUnique({
        where: { id: patientId },
        select: { id: true, user: { select: { companyId: true, name: true } } },
      })
    : await prisma.patient.findUnique({
        where: { userId: patientUserId },
        select: { id: true, user: { select: { companyId: true, name: true } } },
      });

  if (!patientRecord || patientRecord.user?.companyId !== companyId) {
    return formatResponse(
      false,
      null,
      "Forbidden: Patient does not belong to this clinic",
      403,
    );
  }

  const created = await prisma.diagnosis.create({
    data: {
      doctorId,
      patientId: patientRecord.id,
      companyId,
      diagnosis: diagnosis.trim(),
      notes: notes?.trim() || null,
    },
    include: {
      patient: { include: { user: { select: { name: true } } } },
      doctor: { include: { User: { select: { name: true } } } },
    },
  });

  return formatResponse(
    true,
    {
      id: created.id,
      patientId: created.patientId,
      patientName: created.patient?.user?.name || "N/A",
      doctorId: created.doctorId,
      doctorName: created.doctor?.User?.name || "N/A",
      diagnosis: created.diagnosis,
      notes: created.notes || "",
      createdAt: created.createdAt ? new Date(created.createdAt).toISOString() : null,
    },
    "Diagnosis recorded successfully",
    201,
  );
}

export const GET = withApiHandler(getHandler);
export const POST = withApiHandler(postHandler);
