import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_CLINICAL_ROLES,
  HEALTHCARE_STAFF_ROLES,
  resolveScopedCompanyId,
} from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (request: Request, context: { companyId?: string }) => {
    const { searchParams } = new URL(request.url);
    const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    const patientId = searchParams.get("patientId");
    const patientUserId = searchParams.get("patientUserId");

    let resolvedPatientId = patientId;
    if (!resolvedPatientId && patientUserId) {
      const p = await prisma.patient.findUnique({
        where: { userId: patientUserId },
        select: { id: true, user: { select: { companyId: true } } },
      });
      if (p && p.user?.companyId === companyId) {
        resolvedPatientId = p.id;
      }
    }

    if (!resolvedPatientId) {
      return formatResponse(false, null, "patientId or patientUserId is required", 400);
    }

    const patientRecord = await prisma.patient.findUnique({
      where: { id: resolvedPatientId },
      select: { id: true, user: { select: { companyId: true, name: true } } },
    });

    if (!patientRecord || patientRecord.user?.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Patient not found in clinic", 403);
    }

    const [encounters, diagnoses, prescriptions] = await Promise.all([
      prisma.clinicalEncounter.findMany({
        take: 200,
        where: { companyId, patientId: resolvedPatientId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.diagnosis.findMany({
        take: 200,
        where: { companyId, patientId: resolvedPatientId },
        include: { doctor: { include: { User: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.prescription.findMany({
        take: 200,
        where: { companyId, patientId: resolvedPatientId },
        include: { doctor: { include: { User: { select: { name: true } } } } },
        orderBy: { issuedDate: "desc" },
      }),
    ]);

    return formatResponse(
      true,
      {
        patientId: resolvedPatientId,
        patientName: patientRecord.user?.name || "Patient",
        encounters,
        diagnoses: diagnoses.map((d) => ({
          id: d.id,
          diagnosis: d.diagnosis,
          notes: d.notes,
          doctorName: d.doctor?.User?.name || "Clinician",
          createdAt: d.createdAt,
        })),
        prescriptions: prescriptions.map((rx) => ({
          id: rx.id,
          medication: rx.medication,
          dosage: rx.dosage,
          status: rx.status,
          doctorName: rx.doctor?.User?.name || "Clinician",
          issuedDate: rx.issuedDate,
        })),
      },
      "EMR fetched successfully",
      200,
    );
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);

export const POST = withApiHandler(
  async (request: Request, context: { companyId?: string; user?: any }) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      companyId: bodyCompanyId,
      patientId,
      patientUserId,
      appointmentId,
      doctorId,
      triageLevel = "NORMAL",
      bloodPressure,
      pulseRate,
      temperature,
      respiratoryRate,
      oxygenSaturation,
      weightKg,
      heightCm,
      allergies = [],
      chiefComplaint,
      clinicalNotes,
      assessment,
      treatmentPlan,
      followUpDate,
      isLocked = false,
    } = body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    if (!context.user?.id) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    let resolvedPatientId = patientId;
    if (!resolvedPatientId && patientUserId) {
      let patient = await prisma.patient.findUnique({
        where: { userId: patientUserId },
        select: { id: true, user: { select: { companyId: true } } },
      });
      if (!patient) {
        const user = await prisma.user.findUnique({
          where: { id: patientUserId },
          select: { id: true, companyId: true },
        });
        if (!user || user.companyId !== companyId) {
          return formatResponse(false, null, "Forbidden: Patient not found in clinic", 403);
        }
        const createdPatient = await prisma.patient.create({
          data: { userId: user.id },
          select: { id: true },
        });
        resolvedPatientId = createdPatient.id;
      } else {
        if (patient.user?.companyId !== companyId) {
          return formatResponse(false, null, "Forbidden: Patient not found in clinic", 403);
        }
        resolvedPatientId = patient.id;
      }
    }

    if (!resolvedPatientId) {
      return formatResponse(false, null, "patientId or patientUserId is required", 400);
    }

    const encounter = await prisma.clinicalEncounter.create({
      data: {
        companyId,
        patientId: resolvedPatientId,
        appointmentId: appointmentId || null,
        doctorId: doctorId || null,
        recordedByUserId: context.user.id,
        triageLevel,
        bloodPressure: bloodPressure || null,
        pulseRate: pulseRate ? Number(pulseRate) : null,
        temperature: temperature ? Number(temperature) : null,
        respiratoryRate: respiratoryRate ? Number(respiratoryRate) : null,
        oxygenSaturation: oxygenSaturation ? Number(oxygenSaturation) : null,
        weightKg: weightKg ? Number(weightKg) : null,
        heightCm: heightCm ? Number(heightCm) : null,
        allergies: Array.isArray(allergies)
          ? allergies
          : typeof allergies === "string"
            ? allergies.split(",").map((s: string) => s.trim()).filter(Boolean)
            : [],
        chiefComplaint: chiefComplaint || null,
        clinicalNotes: clinicalNotes || null,
        assessment: assessment || null,
        treatmentPlan: treatmentPlan || null,
        followUpDate: followUpDate ? new Date(followUpDate) : null,
        isLocked: Boolean(isLocked),
        amendments: [],
      },
    });

    return formatResponse(true, encounter, "Clinical encounter recorded", 201);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);

export const PATCH = withApiHandler(
  async (request: Request, context: { companyId?: string; user?: any }) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { id, reason, clinicalNotes, assessment, treatmentPlan, lockRecord } = body;

    if (!id || !reason?.trim()) {
      return formatResponse(
        false,
        null,
        "Encounter id and amendment reason are required",
        400,
      );
    }

    const existing = await prisma.clinicalEncounter.findUnique({
      where: { id },
    });

    if (!existing || (context.companyId && existing.companyId !== context.companyId)) {
      return formatResponse(false, null, "Forbidden: Clinical encounter not found", 403);
    }

    const amendmentEntry = {
      amendedAt: new Date().toISOString(),
      amendedByUserId: context.user?.id || "unknown",
      amendedByName: context.user?.name || "Clinician",
      reason: reason.trim(),
      previousNotes: existing.clinicalNotes || "",
      newNotes: clinicalNotes ?? existing.clinicalNotes ?? "",
      previousAssessment: existing.assessment || "",
      newAssessment: assessment ?? existing.assessment ?? "",
    };

    const existingAmendments = Array.isArray(existing.amendments) ? existing.amendments : [];

    const updated = await prisma.clinicalEncounter.update({
      where: { id },
      data: {
        ...(clinicalNotes !== undefined ? { clinicalNotes } : {}),
        ...(assessment !== undefined ? { assessment } : {}),
        ...(treatmentPlan !== undefined ? { treatmentPlan } : {}),
        ...(lockRecord !== undefined ? { isLocked: Boolean(lockRecord) } : {}),
        amendments: [...existingAmendments, amendmentEntry] as any,
      },
    });

    return formatResponse(true, updated, "Clinical amendment recorded", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] } },
);
