import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/patients/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { findClinicPatient, isGuestEmail } from "@/lib/healthcare/patients";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// --- Helper to format patient data ---
async function formatPatientData(patient: any, companyId: string) {
  const user = patient.user;
  let lastVisitDate: string | null = null;

  if (user?.id) {
    const latestAppointment = await prisma.appointment.findFirst({
      where: { userId: user.id, companyId },
      orderBy: { date: "desc" },
      select: { date: true },
    });
    if (latestAppointment?.date) {
      lastVisitDate = new Date(latestAppointment.date).toLocaleDateString();
    }
  }

  return {
    id: patient.id,
    name: user?.name || "N/A",
    email: (isGuestEmail(user?.email) ? patient.contactInfo?.email : user?.email) || "N/A",
    phone: user?.phone || "",
    profilePicture:
      user?.profilePicture ||
      `https://placehold.co/100x100/A7F3D0/0D9488?text=${
        user?.name ? user.name.charAt(0) : "?"
      }${user?.name ? user.name.charAt(1) : ""}`,
    dob: user?.dateOfBirth
      ? new Date(user.dateOfBirth).toISOString().split("T")[0]
      : "N/A",
    gender: user?.gender || "Other",
    lastVisit: lastVisitDate || "N/A",
    createdAt: patient.createdAt
      ? new Date(patient.createdAt).toLocaleDateString()
      : "N/A",
    address: patient.address || null,
    contactInfo: patient.contactInfo || null,
  };
}

// --- GET /api/admin/patients/[id] ---
async function handleGetPatient(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const tenantId = companyId || "global";

  const cacheKey = buildTenantCacheKey(tenantId, "patients", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const patient = await prisma.patient.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          companyId: true,
          name: true,
          email: true,
          phone: true,
          profilePicture: true,
          dateOfBirth: true,
          gender: true,
        },
      },
    },
  });

  if (!patient) return formatResponse(false, null, "Patient not found", 404);
  if (!companyId || !(await findClinicPatient(companyId, { patientId: id }))) {
    return formatResponse(false, null, "Patient not found", 404);
  }

  const formatted = await formatPatientData(patient, companyId);

  try {
    await cacheSet(cacheKey, formatted, 60);
  } catch (e) {}

  return formatResponse(true, formatted, "Patient fetched successfully", 200);
}

// --- PUT /api/admin/patients/[id] ---
async function handlePutPatient(
  request: Request,
  context: any,
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;
  const user = context.user;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, email, phone, dob, gender, profilePicture, address, contactInfo } = body;

  const patient = await prisma.patient.findUnique({
    where: { id },
    select: { userId: true, user: { select: { companyId: true } } },
  });

  if (!patient) return formatResponse(false, null, "Patient not found", 404);
  if (!companyId || !(await findClinicPatient(companyId, { patientId: id }))) {
    return formatResponse(false, null, "Patient not found", 404);
  }

  // Someone who is also staff, an owner or another store's customer keeps control of their own login.
  const account = await prisma.user.findUnique({ where: { id: patient.userId } });
  if (!account) return formatResponse(false, null, "Patient not found", 404);
  const mayEdit = await mayEditLogin(companyId, account);
  const nextEmail = typeof email === "string" && email !== "N/A" ? email.trim().toLowerCase() : undefined;
  const guest = isGuestEmail(account.email);
  if (!mayEdit && nextEmail && nextEmail !== String(account.email || "").toLowerCase()) {
    return formatResponse(false, null, "This person manages their own account. Only their clinic details can be changed here.", 403);
  }
  if (nextEmail && !z.string().email().safeParse(nextEmail).success) {
    return formatResponse(false, null, "Please enter a valid email address", 400);
  }
  // A field that was not sent is left alone.
  const born = dob === undefined ? undefined : dob && dob !== "N/A" ? new Date(dob) : null;
  if (born && Number.isNaN(born.getTime())) return formatResponse(false, null, "Please enter a valid date of birth", 400);

  try {
    await prisma.$transaction(async (tx) => {
      if (mayEdit) {
        await tx.user.update({
          where: { id: patient.userId },
          data: { name, phone, profilePicture, dateOfBirth: born, gender: gender === undefined ? undefined : gender || null, ...(guest ? {} : { email: nextEmail }) },
        });
      }
      const file = await tx.patient.findUnique({ where: { id }, select: { contactInfo: true } });
      const info = { ...((file?.contactInfo as any) || {}), ...(contactInfo || {}), ...(guest && nextEmail ? { email: nextEmail } : {}) };
      await tx.patient.update({
        where: { id },
        data: { ...(address !== undefined ? { address: address || null } : {}), contactInfo: info },
      });
    });

    const updatedPatient = await prisma.patient.findUnique({
      where: { id },
      include: { user: true },
    });

    const formatted = await formatPatientData(updatedPatient, companyId);

    try {
      const tenantId = patient.user?.companyId || companyId || id;
      await cacheDel(`tenant:${tenantId}:patients:*`);
      await cacheDel(`admin:patients:*`);
    } catch (e) {}

    return formatResponse(true, formatted, "Patient updated successfully", 200);
  } catch (err: any) {
    if (err.code === "P2002" && err.meta?.target?.includes("email")) {
      return formatResponse(false, null, "Email already exists.", 409);
    }
    throw err;
  }
}

// --- DELETE /api/admin/patients/[id] ---
async function handleDeletePatient(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const patient = await prisma.patient.findUnique({
    where: { id },
    select: { userId: true, user: { select: { companyId: true } } },
  });

  if (!patient) return formatResponse(false, null, "Patient not found", 404);
  if (!companyId || !(await findClinicPatient(companyId, { patientId: id }))) {
    return formatResponse(false, null, "Patient not found", 404);
  }

  // A medical history is kept, whoever asks for the file to go.
  const history = await Promise.all([
    prisma.appointment.count({ where: { patientId: id } }),
    prisma.clinicalEncounter.count({ where: { patientId: id } }),
    prisma.prescription.count({ where: { patientId: id } }),
    prisma.diagnosis.count({ where: { patientId: id } }),
    prisma.labOrder.count({ where: { patientId: id } }),
    prisma.referral.count({ where: { patientId: id } }),
    prisma.patientInvoices.count({ where: { patientId: patient.userId } }),
  ]);
  if (history.some((n) => n > 0)) {
    return formatResponse(false, null, "This patient has appointments or medical records, so the file cannot be deleted.", 409);
  }

  const account = await prisma.user.findUnique({ where: { id: patient.userId } });
  // Keep the login when it is also a staff, owner or other store's account.
  const removeLogin = Boolean(account) && (await mayEditLogin(companyId, account!));
  await prisma.patient.delete({ where: { id } });
  if (removeLogin) await prisma.user.delete({ where: { id: patient.userId } });

  try {
    const tenantId = patient.user?.companyId || companyId || id;
    await cacheDel(`tenant:${tenantId}:patients:*`);
    await cacheDel(`admin:patients:*`);
  } catch (e) {}

  return formatResponse(true, { deletedId: id }, "Patient deleted successfully", 200);
}

export const GET = withApiHandler(handleGetPatient, { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: "patient" } });
export const PUT = withApiHandler(handlePutPatient, { requiredPermissions: ["healthcare.manage", "customers.edit"], companyRecords: { id: "patient" } });
export const DELETE = withApiHandler(handleDeletePatient, { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "patient" } });
