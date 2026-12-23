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

    const referralType = searchParams.get("type") || "ALL";
    const status = searchParams.get("status") || "ALL";
    const patientId = searchParams.get("patientId");

    const whereClause: any = { companyId };
    if (referralType !== "ALL") whereClause.referralType = referralType;
    if (status !== "ALL") whereClause.status = status;
    if (patientId) whereClause.patientId = patientId;

    const referrals = await prisma.referral.findMany({
      take: 500,
      where: whereClause,
      include: {
        patient: { include: { user: { select: { name: true, phone: true, email: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    const formatted = referrals.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      patientName: r.patient?.user?.name || "Patient",
      patientPhone: r.patient?.user?.phone || "N/A",
      encounterId: r.encounterId,
      referralType: r.referralType,
      targetDepartmentOrFacility: r.targetDepartmentOrFacility,
      targetSpecialist: r.targetSpecialist || "",
      reason: r.reason,
      clinicalSummary: r.clinicalSummary || "",
      status: r.status,
      followUpDate: r.followUpDate
        ? new Date(r.followUpDate).toISOString().split("T")[0]
        : null,
      followUpNotes: r.followUpNotes || "",
      reminderSent: r.reminderSent,
      createdAt: new Date(r.createdAt).toISOString(),
    }));

    return formatResponse(true, formatted, "Referrals fetched successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", referringDoctorId: ["doctor", "user"] } },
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
      encounterId,
      referringDoctorId,
      referralType = "INTERNAL",
      targetDepartmentOrFacility,
      targetSpecialist,
      reason,
      clinicalSummary,
      followUpDate,
      followUpNotes,
    } = body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    if (!context.user?.id) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    if ((!patientId && !patientUserId) || !targetDepartmentOrFacility?.trim() || !reason?.trim()) {
      return formatResponse(
        false,
        null,
        "patient, targetDepartmentOrFacility, and reason are required",
        400,
      );
    }

    const patientRecord = patientId
      ? await prisma.patient.findUnique({
          where: { id: patientId },
          select: { id: true, user: { select: { companyId: true } } },
        })
      : await prisma.patient.findUnique({
          where: { userId: patientUserId },
          select: { id: true, user: { select: { companyId: true } } },
        });

    if (!patientRecord || patientRecord.user?.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Patient not found in clinic", 403);
    }

    const created = await prisma.referral.create({
      data: {
        companyId,
        patientId: patientRecord.id,
        encounterId: encounterId || null,
        referringDoctorId: referringDoctorId || null,
        createdByUserId: context.user.id,
        referralType,
        targetDepartmentOrFacility: targetDepartmentOrFacility.trim(),
        targetSpecialist: targetSpecialist?.trim() || null,
        reason: reason.trim(),
        clinicalSummary: clinicalSummary?.trim() || null,
        status: "PENDING",
        followUpDate: followUpDate ? new Date(followUpDate) : null,
        followUpNotes: followUpNotes?.trim() || null,
      },
    });

    return formatResponse(true, created, "Referral created successfully", 201);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", referringDoctorId: ["doctor", "user"] } },
);

export const PATCH = withApiHandler(
  async (request: Request, context: { companyId?: string }) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { id, status, reminderSent, followUpDate, followUpNotes, companyId: bodyCompanyId } =
      body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

    if (!id) {
      return formatResponse(false, null, "Referral id is required", 400);
    }

    const existing = await prisma.referral.findUnique({ where: { id } });
    if (!existing || existing.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Referral not found", 403);
    }

    const updated = await prisma.referral.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(typeof reminderSent === "boolean" ? { reminderSent } : {}),
        ...(followUpDate ? { followUpDate: new Date(followUpDate) } : {}),
        ...(followUpNotes !== undefined ? { followUpNotes } : {}),
      },
    });

    return formatResponse(true, updated, "Referral updated successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", encounterId: "clinicalEncounter", referringDoctorId: ["doctor", "user"] } },
);
