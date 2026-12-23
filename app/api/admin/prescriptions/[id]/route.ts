import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/prescriptions/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_CLINICAL_ROLES, HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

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
  { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "prescription", patientId: "patient", doctorId: "doctor" } },
);

export const PUT = withApiHandler(
  async (_req, context: any) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const companyId = context.companyId || context.user?.companyId;
    const user = context.user;
    const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

    const existing = await prisma.prescription.findUnique({
      where: { id },
      select: { id: true, companyId: true },
    });

    if (!existing) {
      return formatResponse(false, null, "Prescription not found", 404);
    }
    if (!isSuperAdmin && companyId && existing.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
    }

    await prisma.prescription.delete({ where: { id } });

    try {
      const tenantId = existing.companyId || companyId || id;
      await cacheDel(`tenant:${tenantId}:prescriptions:*`);
      await cacheDel(`admin:prescriptions:*`);
    } catch (e) { }

    return formatResponse(true, null, "Prescription deleted successfully", 200);
  },
  { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "prescription", patientId: "patient", doctorId: "doctor" } },
);
