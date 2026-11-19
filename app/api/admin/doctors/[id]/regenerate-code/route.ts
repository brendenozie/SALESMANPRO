import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
const DOCTOR_ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];

// =======================================================================
// PATCH: Regenerate loginCode for a doctor (and sync staffProfile)
// =======================================================================
async function regenerateLoginCode(
  _req: Request,
  context: { params: { id: string }; companyId?: string; user?: any },
) {
  const { params, user } = context;
  const companyId = context.companyId || context.user?.companyId;
  const doctorId = params.id;
    if (!isValidObjectId(doctorId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

  if (!doctorId) {
    return formatResponse(false, null, "Missing doctorId", 400);
  }

  const existing = await prisma.doctor.findUnique({
    where: { id: doctorId },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Doctor not found", 404);
  }
  if (!isSuperAdmin && companyId && existing.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  let loginCode: string;
  let unique = false;
  do {
    loginCode = Math.floor(100000 + Math.random() * 900000).toString();
    const existingDoctor = await prisma.doctor.findUnique({ where: { loginCode } });
    const existingStaff = await prisma.staffProfile.findUnique({ where: { loginCode } });
    if (!existingDoctor && !existingStaff) unique = true;
  } while (!unique);

  const updatedDoctor = await prisma.doctor.update({
    where: { id: doctorId },
    data: { loginCode },
    include: { User: true, StaffProfile: true },
  });

  if (updatedDoctor.StaffProfile && Array.isArray(updatedDoctor.StaffProfile) && updatedDoctor.StaffProfile.length > 0) {
    await prisma.staffProfile.updateMany({
      where: { id: { in: updatedDoctor.StaffProfile.map((staff) => staff.id) } },
      data: { loginCode },
    });
  }

  try {
    const tenantId = existing.companyId || companyId || doctorId;
    await cacheDel(`tenant:${tenantId}:doctors:*`);
    await cacheDel(`tenant:${doctorId}:regenerate-code:*`);
    await cacheDel(`admin:regenerate-code:*`);
  } catch (e) {}

  return formatResponse(true, { data: { ...updatedDoctor, loginCode } }, null, 200);
}

export const PATCH = withApiHandler(regenerateLoginCode, { allowedRoles: DOCTOR_ADMIN_ROLES });
