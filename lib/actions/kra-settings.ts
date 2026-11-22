"use server";

import prisma from "@/server/db/prismadb";
import { revalidatePath } from "next/cache";
import { encryptKRA } from "../crypto/aes";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { enforceServerActionAccess } from "@/lib/route-access/enforcement";

export async function saveKraConfiguration(
  companyId: string,
  formData: FormData,
) {
  const session = await getAuthSession();
  if (!session || !(session.user as any)?.id) {
    return { success: false, message: "Unauthorized: Valid session required" };
  }

  const tenantScope = await resolveAuthorizedCompany(session.user as any, companyId);
  if (!tenantScope.authorized || !tenantScope.companyId) {
    return {
      success: false,
      message: tenantScope.error || "Forbidden: Tenant authorization failed",
    };
  }

  const authorizedCompanyId = tenantScope.companyId;

  const actionAccess = await enforceServerActionAccess({
    actionId: "action:lib:actions:kra-settings:saveKraConfiguration",
    pathname: "/__action/lib/actions/kra-settings/saveKraConfiguration",
    user: session.user as any,
    authoritativeCompanyId: authorizedCompanyId,
    unverifiedCompanyId: companyId,
  });
  if (!actionAccess.allowed) {
    return { success: false, code: actionAccess.code, message: actionAccess.error };
  }

  const kraPin = formData.get("kraPin") as string;
  const branchId = (formData.get("branchId") as string) || "00";
  const managerKey = formData.get("managerKey") as string;
  const environment = formData.get("environment") as string;
  const etimsEnabled = formData.get("etimsEnabled") === "true";

  // Basic validation
  if (!kraPin || !authorizedCompanyId) {
    return { success: false, message: "Missing required fields" };
  }

  // Encrypt the manager key if provided
  const encryptedManagerKey = managerKey ? encryptKRA(managerKey) : null;

  try {
    // Upsert ensures we either update the existing config or create a new one
    await prisma.kraConfiguration.upsert({
      where: { companyId: authorizedCompanyId },
      update: {
        kraPin,
        branchId,
        managerKey: encryptedManagerKey,
        environment,
        etimsEnabled,
        updatedAt: new Date(),
      },
      create: {
        companyId: authorizedCompanyId,
        kraPin,
        branchId,
        managerKey: encryptedManagerKey,
        environment,
        etimsEnabled,
      },
    });

    revalidatePath("/settings/kra"); // Revalidates the page to show fresh data
    return { success: true, message: "KRA Configuration saved successfully" };
  } catch (error) {
    console.error("KRA Save Error:", error);
    return {
      success: false,
      message: "Failed to save configuration to database",
    };
  }
}
