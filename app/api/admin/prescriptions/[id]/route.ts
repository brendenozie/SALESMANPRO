import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/prescriptions/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { recordClinicalAccess } from "@/lib/healthcare/audit";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

import { isValidObjectId } from "@/lib/auth/tenantScope";
async function formatPrescriptionData(prescription: any) {
  const patientName = prescription.patient?.user?.name || "N/A";
  const doctorName = prescription.doctor?.User?.name || "N/A";

  return {
    id: prescription.id,
    patientId: prescription.patientId,
    patientName,
    doctorId: prescription.doctorId,
    doctorName,
    medication: prescription.medication,
    dosage: prescription.dosage,
    instructions: prescription.instructions || "N/A",
    issuedDate: prescription.issuedDate
      ? new Date(prescription.issuedDate).toISOString().split("T")[0]
      : "N/A",
    expiryDate: prescription.expiryDate
      ? new Date(prescription.expiryDate).toISOString().split("T")[0]
      : "N/A",
    status: prescription.status,
    notes: prescription.notes || "N/A",
    createdAt: prescription.createdAt
      ? new Date(prescription.createdAt).toLocaleDateString()
      : "N/A",
  };
}

export const GET = withApiHandler(
  async (_req, { params, companyId, user }) => {
    const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";
    const tenantId = companyId || "global";

    const cacheKey = buildTenantCacheKey(tenantId, "prescriptions", { id });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const prescription = await prisma.prescription.findUnique({
      where: { id },
      include: {
        patient: {
          select: { user: { select: { name: true } } },
        },
        doctor: { include: { User: { select: { name: true } } } },
      },
    });

    if (!prescription) {
      return formatResponse(false, null, "Prescription not found", 404);
    }
    if (!isSuperAdmin && companyId && prescription.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
    }

    const formatted = await formatPrescriptionData(prescription);
    try {
      await cacheSet(cacheKey, formatted, 60);
    } catch (e) { }

    return formatResponse(true, formatted, "Prescription fetched successfully");
  },
  { requiredPermissions: ["healthcare.manage", "healthcare.pharmacy"], companyRecords: { id: "prescription", patientId: "patient", doctorId: "doctor" } },
);

const EDITABLE_STATUSES = ["PENDING", "ACTIVE", "CANCELED", "EXPIRED"];
const requestPayloadSchema = z.object({}).passthrough();
const RECORDS = { id: "prescription", patientId: "patient", doctorId: "doctor" };

/** The company comes from the session; matching it in the query is what keeps other clinics out. */
async function loadOwn(context: any) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) return { error: formatResponse(false, null, "Invalid ID format", 400) };
  const existing = context.companyId
    ? await prisma.prescription.findFirst({ where: { id, companyId: context.companyId } })
    : null;
  if (!existing) return { error: formatResponse(false, null, "Prescription not found", 404) };
  return { existing };
}

export const PUT = withApiHandler(
  async (req, context: any) => {
    const own = await loadOwn(context);
    if (own.error) return own.error;
    const { existing } = own;
    if (existing.status === "DISPENSED") {
      return formatResponse(false, null, "A dispensed prescription can no longer be changed", 409);
    }

    const parsed = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data as any;
    if (body.status === "DISPENSED") {
      return formatResponse(false, null, "Use Dispense, so stock and billing are updated too", 400);
    }
    if (body.status !== undefined && !EDITABLE_STATUSES.includes(body.status)) {
      return formatResponse(false, null, "Invalid prescription status", 400);
    }
    for (const field of ["medication", "dosage"]) {
      if (body[field] !== undefined && !String(body[field] ?? "").trim()) {
        return formatResponse(false, null, `${field} cannot be empty`, 400);
      }
    }
    // The list shows "N/A" for an empty value and the form sends it back.
    const text = (v: any) => (v === undefined ? undefined : v && v !== "N/A" ? String(v) : null);
    const date = (v: any) => (v === undefined ? undefined : v && v !== "N/A" ? new Date(v) : null);
    const issuedDate = date(body.issuedDate);
    const expiryDate = date(body.expiryDate);
    if ([issuedDate, expiryDate].some((d) => d && Number.isNaN(d.getTime()))) {
      return formatResponse(false, null, "Invalid date", 400);
    }

    const updated = await prisma.prescription.update({
      where: { id: existing.id },
      data: {
        ...(body.patientId ? { patientId: body.patientId } : {}),
        ...(body.doctorId ? { doctorId: body.doctorId } : {}),
        medication: body.medication?.trim(),
        dosage: body.dosage?.trim(),
        instructions: text(body.instructions),
        notes: text(body.notes),
        ...(issuedDate ? { issuedDate } : {}),
        expiryDate,
        status: body.status,
      },
      include: {
        patient: { select: { user: { select: { name: true } } } },
        doctor: { include: { User: { select: { name: true } } } },
      },
    });
    await cacheDel(`tenant:${existing.companyId}:prescriptions:*`).catch(() => {});
    return formatResponse(true, await formatPrescriptionData(updated), "Prescription updated successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: RECORDS },
);

export const DELETE = withApiHandler(
  async (_req, context: any) => {
    const own = await loadOwn(context);
    if (own.error) return own.error;
    const { existing } = own;
    if (existing.status === "DISPENSED") {
      return formatResponse(false, null, "A dispensed prescription is part of the medical record and cannot be deleted", 409);
    }
    await prisma.prescription.delete({ where: { id: existing.id } });
    await recordClinicalAccess(context, "PRESCRIPTION_DELETED", { prescriptionId: existing.id, patientId: existing.patientId });
    await cacheDel(`tenant:${existing.companyId}:prescriptions:*`).catch(() => {});
    return formatResponse(true, { deletedId: existing.id }, "Prescription deleted successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: RECORDS },
);
