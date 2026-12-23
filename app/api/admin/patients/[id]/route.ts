import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/patients/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// --- Helper to format patient data ---
async function formatPatientData(patient: any) {
  const user = patient.user;
  let lastVisitDate: string | null = null;

  if (user?.id) {
    const latestAppointment = await prisma.appointment.findFirst({
      where: { userId: user.id },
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
    email: user?.email || "N/A",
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
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";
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
  if (!isSuperAdmin && companyId && patient.user?.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const formatted = await formatPatientData(patient);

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
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, email, phone, dob, gender, profilePicture, address, contactInfo } = body;

  const patient = await prisma.patient.findUnique({
    where: { id },
    select: { userId: true, user: { select: { companyId: true } } },
  });

  if (!patient) return formatResponse(false, null, "Patient not found", 404);
  if (!isSuperAdmin && companyId && patient.user?.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  try {
    await prisma.user.update({
      where: { id: patient.userId },
      data: {
        name,
        email,
        phone,
        profilePicture,
        dateOfBirth: dob ? new Date(dob) : null,
        gender: gender || null,
      },
    });

    await prisma.patient.update({
      where: { id },
      data: {
        address: address || null,
        contactInfo: contactInfo || null,
      },
    });

    const updatedPatient = await prisma.patient.findUnique({
      where: { id },
      include: { user: true },
    });

    const formatted = await formatPatientData(updatedPatient);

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
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

  const patient = await prisma.patient.findUnique({
    where: { id },
    select: { userId: true, user: { select: { companyId: true } } },
  });

  if (!patient) return formatResponse(false, null, "Patient not found", 404);
  if (!isSuperAdmin && companyId && patient.user?.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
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
