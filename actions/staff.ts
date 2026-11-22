"use server";

import prisma from "@/server/db/prismadb";
import { revalidatePath } from "next/cache";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { enforceServerActionAccess } from "@/lib/route-access/enforcement";

export async function addStaffMember(formData: any, companyId: string) {
  try {
    const session = await getAuthSession();
    if (!session || !(session.user as any)?.id) {
      return { success: false, error: "Unauthorized" };
    }

    const tenantScope = await resolveAuthorizedCompany(session.user as any, companyId);
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return { success: false, error: tenantScope.error || "Forbidden: Tenant isolation check failed" };
    }

    const authorizedCompanyId = tenantScope.companyId;

    const actionAccess = await enforceServerActionAccess({
      actionId: "action:actions:staff:addStaffMember",
      pathname: "/__action/actions/staff/addStaffMember",
      user: session.user as any,
      authoritativeCompanyId: authorizedCompanyId,
      unverifiedCompanyId: companyId,
    });
    if (!actionAccess.allowed) {
      return { success: false, code: actionAccess.code, error: actionAccess.error };
    }
    const { name, email, jobTitle, department, role } = formData;
    const safeRole = role && ["STAFF", "MANAGER", "ADMIN"].includes(String(role).toUpperCase())
      ? String(role).toUpperCase()
      : "STAFF";

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create the User
      const user = await tx.user.create({
        data: {
          name,
          email,
          companyId: authorizedCompanyId,
          role: safeRole as any,
          status: "ACTIVE",
          // 2. Create the linked StaffProfile
          staffProfile: {
            create: {
              companyId: authorizedCompanyId,
              jobTitle,
              department,
              employmentStatus: "ACTIVE",
              startDate: new Date(),
            },
          },
        },
      });
      return user;
    });

    revalidatePath(`/admin/staff/${authorizedCompanyId}`);
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Staff Creation Error:", error);
    return { success: false, error: error.message };
  }
}