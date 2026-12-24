import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const DOCTOR_ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];

/** The list shows placeholders for empty values and the form sends them back. They are not data. */
const real = (v: any) => (v === undefined || v === "N/A" || /^https:\/\/placehold\.co\//.test(String(v)) ? undefined : v);

async function formatDoctorData(doctor: any) {
  const firstStaff = Array.isArray(doctor.StaffProfile)
    ? doctor.StaffProfile[0]
    : doctor.StaffProfile;

  return {
    id: doctor.id,
    userId: doctor.userId,
    name: doctor.User?.name || "N/A",
    email: doctor.User?.email || "N/A",
    phone: doctor.User?.phone || "N/A",
    profilePicture:
      doctor.User?.profilePicture ||
      "https://placehold.co/100x100/A7F3D0/0D9488?text=DR",
    specialty: doctor.specialty || "N/A",
    bio: doctor.bio || "",
    status: doctor.status,
    createdAt: doctor.createdAt
      ? new Date(doctor.createdAt).toLocaleDateString()
      : "N/A",
    loginCode: doctor.loginCode,
    staffProfile: firstStaff
      ? {
        id: firstStaff.id,
        jobTitle: firstStaff.jobTitle,
        department: firstStaff.department,
        employmentStatus: firstStaff.employmentStatus,
      }
      : null,
  };
}

// =======================================================================
// GET: Fetch single doctor
// =======================================================================
async function getDoctor(
  _req: Request,
  context: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = context.user?.role?.toUpperCase() === "SUPER_ADMIN";
  const companyId = context.companyId || context.user?.companyId;
  const tenantId = companyId || "global";

  const cacheKey = buildTenantCacheKey(tenantId, "doctors", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const doctor = await prisma.doctor.findUnique({
    where: { id },
    include: {
      User: { select: { id: true, name: true, email: true, phone: true, profilePicture: true } },
      StaffProfile: true,
    },
  });

  if (!doctor) return formatResponse(false, null, "Doctor not found", 404);
  if (!isSuperAdmin && companyId && doctor.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const formatted = await formatDoctorData(doctor);

  try {
    await cacheSet(cacheKey, formatted, 60);
  } catch (e) { }

  return formatResponse(true, formatted, "Doctor fetched successfully", 200);
}

// =======================================================================
// PUT: Update doctor (+ user + staff profile)
// =======================================================================
async function updateDoctor(
  req: Request,
  context: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = context.user?.role?.toUpperCase() === "SUPER_ADMIN";
  const companyId = context.companyId || context.user?.companyId;
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    name,
    email,
    phone,
    profilePicture,
    specialty,
    status,
    jobTitle,
    department,
    employmentStatus,
    bio,
  } = body;
  if (status !== undefined && !["ACTIVE", "ON_LEAVE", "INACTIVE"].includes(status)) {
    return formatResponse(false, null, "Invalid doctor status", 400);
  }

  const doctor = await prisma.doctor.findUnique({
    where: { id },
    include: {
      User: true,
      StaffProfile: {
        select: { id: true, jobTitle: true, department: true, employmentStatus: true },
      },
    },
  });

  if (!doctor) return formatResponse(false, null, "Doctor not found", 404);
  if (!isSuperAdmin && companyId && doctor.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  // An owner or administrator who also sees patients keeps control of their own sign-in.
  const nextEmail = real(email) ? String(email).trim().toLowerCase() : undefined;
  if (doctor.User && nextEmail && nextEmail !== String(doctor.User.email || "").toLowerCase() && !(await mayEditLogin(companyId, doctor.User, ["DOCTOR"]))) {
    return formatResponse(false, null, "This person manages their own sign-in email", 403);
  }

  try {
    if (doctor.userId) {
      await prisma.user.update({
        where: { id: doctor.userId },
        data: { name: real(name), email: nextEmail, phone: real(phone), profilePicture: real(profilePicture) },
      });
    }

    const updatedDoctor = await prisma.doctor.update({
      where: { id },
      data: { specialty: real(specialty), status, phone: real(phone), profilePicture: real(profilePicture), bio: bio === undefined ? undefined : String(bio).trim().slice(0, 600) || null },
      include: {
        User: true,
        StaffProfile: {
          select: { id: true, jobTitle: true, department: true, employmentStatus: true },
        },
      },
    });

    if (doctor.StaffProfile && Array.isArray(doctor.StaffProfile) && doctor.StaffProfile.length > 0) {
      await prisma.staffProfile.updateMany({
        where: { id: { in: doctor.StaffProfile.map((staff) => staff.id) } },
        data: { jobTitle, department, employmentStatus },
      });
    }

    const formatted = await formatDoctorData(updatedDoctor);

    try {
      const tenantId = doctor.companyId || companyId || id;
      await cacheDel(`tenant:${tenantId}:doctors:*`);
      await revalidateCompanyCache(tenantId);
      await cacheDel(`admin:doctors:*`);
    } catch (e) { }

    return formatResponse(true, formatted, "Doctor updated successfully", 200);
  } catch (err: any) {
    if (err.code === "P2002" && err.meta?.target?.includes("email")) {
      return formatResponse(false, null, "Email already exists.", 409);
    }
    throw err;
  }
}

// =======================================================================
// DELETE: Remove doctor (+ user + staffProfile)
// =======================================================================
async function deleteDoctor(
  _req: Request,
  context: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = context.user?.role?.toUpperCase() === "SUPER_ADMIN";
  const companyId = context.companyId || context.user?.companyId;

  const doctor = await prisma.doctor.findUnique({
    where: { id },
    include: {
      StaffProfile: {
        select: { id: true },
      },
    },
  });

  if (!doctor) return formatResponse(false, null, "Doctor not found", 404);
  if (!isSuperAdmin && companyId && doctor.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

    if (doctor.StaffProfile && Array.isArray(doctor.StaffProfile) && doctor.StaffProfile.length > 0) {
      await prisma.staffProfile.deleteMany({
        where: { id: { in: doctor.StaffProfile.map((staff) => staff.id) } },
      });
    }

    await prisma.doctor.delete({ where: { id } });

    if (doctor.userId) {
      const userLinks = await prisma.doctor.count({ where: { userId: doctor.userId } });
      const account = await prisma.user.findUnique({ where: { id: doctor.userId } });
    if (userLinks === 0 && account && (await mayEditLogin(doctor.companyId, account, ["DOCTOR"]))) {
        await prisma.user.delete({ where: { id: doctor.userId } });
      }
    }

    try {
      const tenantId = doctor.companyId || companyId || id;
      await cacheDel(`tenant:${tenantId}:doctors:*`);
      await revalidateCompanyCache(tenantId);
      await cacheDel(`admin:doctors:*`);
    } catch (e) { }

    return formatResponse(true, { deletedId: id }, "Doctor deleted successfully", 200);
  }

  export const GET = withApiHandler(getDoctor, { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: "doctor" } });
  export const PUT = withApiHandler(updateDoctor, { requiredPermissions: ["staff.edit"], companyRecords: { id: "doctor" } });
  export const DELETE = withApiHandler(deleteDoctor, { requiredPermissions: ["staff.delete"], companyRecords: { id: "doctor" } });
