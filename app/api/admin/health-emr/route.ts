import prisma from "@/server/db/prismadb";
import { HandlerContext, withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveScopedCompanyId } from "@/lib/healthcare/auth";
import { ensureClinicPatient, findClinicPatient } from "@/lib/healthcare/patients";
import { recordClinicalAccess } from "@/lib/healthcare/audit";
import { hasAnyPermission } from "@/lib/rbac";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const RECORDS = { patientId: "patient", appointmentId: "appointment", doctorId: ["doctor", "user", "staffProfile"] };
/** A nurse records and reads vitals. Notes, diagnoses and prescriptions need healthcare.manage. */
const mayReadNotes = (context: HandlerContext) =>
  Boolean(context.authContext && hasAnyPermission(context.authContext, ["healthcare.manage"]));
const VITALS = {
  id: true, patientId: true, appointmentId: true, triageLevel: true, bloodPressure: true, pulseRate: true, temperature: true,
  respiratoryRate: true, oxygenSaturation: true, weightKg: true, heightCm: true, allergies: true, chiefComplaint: true, createdAt: true,
};
export const GET = withApiHandler(
  async (request: Request, context: HandlerContext) => {
    const { searchParams } = new URL(request.url);
    const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    const patientId = searchParams.get("patientId");
    const patientUserId = searchParams.get("patientUserId");

    if (!patientId && !patientUserId) {
      return formatResponse(false, null, "patientId or patientUserId is required", 400);
    }
    const patientRecord = await findClinicPatient(companyId, { patientId, patientUserId });
    if (!patientRecord) {
      return formatResponse(false, null, "Patient not found in clinic", 404);
    }
    const resolvedPatientId = patientRecord.id;
    await recordClinicalAccess(context, "RECORD_VIEWED", { patientId: resolvedPatientId });

    if (!mayReadNotes(context)) {
      const vitals = await prisma.clinicalEncounter.findMany({
        take: 50,
        where: { companyId, patientId: resolvedPatientId },
        orderBy: { createdAt: "desc" },
        select: VITALS,
      });
      return formatResponse(
        true,
        { patientId: resolvedPatientId, patientName: patientRecord.name || "Patient", encounters: vitals, diagnoses: [], prescriptions: [], vitalsOnly: true },
        "Vitals fetched successfully",
        200,
      );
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
        patientName: patientRecord.name || "Patient",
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
  { requiredPermissions: ["healthcare.manage", "healthcare.triage"], companyRecords: RECORDS },
);

export const POST = withApiHandler(
  async (request: Request, context: HandlerContext) => {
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

    if (!mayReadNotes(context) && [clinicalNotes, assessment, treatmentPlan].some((v) => String(v || "").trim())) {
      return formatResponse(false, null, "Forbidden: Your role records triage and vitals only", 403);
    }
    if (!patientId && !patientUserId) {
      return formatResponse(false, null, "patientId or patientUserId is required", 400);
    }
    const resolvedPatientId = (await ensureClinicPatient(companyId, { patientId, patientUserId }))?.id;
    if (!resolvedPatientId) {
      return formatResponse(false, null, "Patient not found in clinic", 404);
    }
    const readings = { pulseRate, temperature, respiratoryRate, oxygenSaturation, weightKg, heightCm };
    for (const [name, value] of Object.entries(readings)) {
      if (value !== undefined && value !== null && value !== "" && !(Number(value) > 0 && Number(value) < 1000)) {
        return formatResponse(false, null, `Please enter a valid ${name}`, 400);
      }
    }
    if (!["LOW", "NORMAL", "URGENT", "EMERGENCY"].includes(triageLevel)) {
      return formatResponse(false, null, "Invalid triage level", 400);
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

    await recordClinicalAccess(context, "ENCOUNTER_RECORDED", { patientId: resolvedPatientId, encounterId: encounter.id });
    return formatResponse(true, encounter, "Clinical encounter recorded", 201);
  },
  { requiredPermissions: ["healthcare.manage", "healthcare.triage"], companyRecords: RECORDS },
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

    if (!existing || existing.companyId !== context.companyId) {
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
      previousTreatmentPlan: existing.treatmentPlan || "",
      newTreatmentPlan: treatmentPlan ?? existing.treatmentPlan ?? "",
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

    await recordClinicalAccess(context, "ENCOUNTER_AMENDED", { patientId: existing.patientId, encounterId: id });
    return formatResponse(true, updated, "Clinical amendment recorded", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: RECORDS },
);
