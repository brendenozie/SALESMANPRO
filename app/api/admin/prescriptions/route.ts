import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/prescriptions/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_CLINICAL_ROLES,
  HEALTHCARE_STAFF_ROLES,
  resolveScopedCompanyId,
} from "@/lib/healthcare/auth";

import { findClinicPatient } from "@/lib/healthcare/patients";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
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
  async (req, context) => {
    const { searchParams } = new URL(req.url);
    const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;
    const searchTerm = searchParams.get("searchTerm") || "";
    const filterStatus = searchParams.get("filterStatus") || "All";

      const whereClause: any = { companyId };
      if (filterStatus && filterStatus !== "All") {
        whereClause.status = filterStatus;
      }

      const cacheKey = buildTenantCacheKey(companyId, "prescriptions", {
        searchTerm,
        filterStatus,
      });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      let prescriptions = await prisma.prescription.findMany({
        take: 500,
        where: whereClause,
        include: {
          patient: { select: { user: { select: { name: true } } } },
          doctor: { include: { User: { select: { name: true } } } },
        },
        orderBy: { issuedDate: "desc" },
      });

      if (searchTerm) {
        const lower = searchTerm.toLowerCase();
        prescriptions = prescriptions.filter(
          (rx) =>
            rx.patient?.user?.name?.toLowerCase().includes(lower) ||
            rx.doctor?.User?.name?.toLowerCase().includes(lower) ||
            rx.medication?.toLowerCase().includes(lower),
        );
      }

    const enriched = await Promise.all(
              prescriptions.map((rx) => formatPrescriptionData(rx)),
            );

      try {
          await cacheSet(cacheKey, enriched, 60);
    } catch (e) { }

return formatResponse(true, enriched, "Prescriptions fetched successfully");
  },
{ requiredPermissions: ["healthcare.manage", "healthcare.pharmacy"], companyRecords: { patientId: "patient", doctorId: "doctor" } },
);

      export const POST = withApiHandler(
        async (req, context) => {
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            patientId,
            doctorId,
            medication,
            dosage,
            instructions,
                issuedDate,
                expiryDate,
                notes,
  status,
    companyId: bodyCompanyId,
    } = body;

const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
if (scoped.error) return scoped.error;
const companyId = scoped.companyId;

if (!patientId || !doctorId || !medication || !dosage || !issuedDate) {
  return formatResponse(
    false,
    null,
    "Missing required fields: patientId, doctorId, medication, dosage, issuedDate",
    400,
  );
}

const [patientRecord, doctorRecord] = await Promise.all([
  findClinicPatient(companyId, { patientId }),
  prisma.doctor.findUnique({
    where: { id: doctorId },
    select: { id: true, companyId: true },
  }),
]);

if (!patientRecord) {
  return formatResponse(
    false,
    null,
    "Forbidden: Patient does not belong to this clinic",
    403,
  );
}
if (!doctorRecord || doctorRecord.companyId !== companyId) {
  return formatResponse(
    false,
    null,
    "Forbidden: Doctor does not belong to this clinic",
    403,
  );
}

const newPrescription = await prisma.prescription.create({
  data: {
    patient: { connect: { id: patientId } },
    doctor: { connect: { id: doctorId } },
    company: { connect: { id: companyId } },
    medication,
    dosage,
    instructions,
    issuedDate: new Date(issuedDate),
    expiryDate: expiryDate ? new Date(expiryDate) : undefined,
    notes,
    User: { connect: { id: patientRecord.userId } },
    status: status === "ACTIVE" ? "ACTIVE" : "PENDING", // Dispensing has its own route
  },
  include: {
    patient: { select: { user: { select: { name: true } } } },
    doctor: { include: { User: { select: { name: true } } } },
  },
});

const formatted = await formatPrescriptionData(newPrescription);

try {
  await cacheDel(`tenant:${companyId}:prescriptions:*`);
  await cacheDel(`admin:prescriptions:*`);
} catch (e) { }

return formatResponse(true, formatted, "Prescription created successfully", 201);
  },
{ requiredPermissions: ["healthcare.manage"], companyRecords: { patientId: "patient", doctorId: "doctor" } },
);
