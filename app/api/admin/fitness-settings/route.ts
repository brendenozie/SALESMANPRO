import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveCompany } from "@/server/services/fitnessService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const initializeSettings = async (companyId: string, companySlug: string, companyName: string) => {
  return prisma.companySettings.create({
    data: {
      companyId: companyId,
      companyName: companyName,
      contactEmail: `info@${companySlug || "gym"}.com`,
      contactPhone: "",
      address: "",
      city: "",
      state: "",
      zipCode: "",
      country: "",
      logoUrl: "",
      currency: "USD",
      timezone: "America/New_York",
      emailNotifications: true,
      smsNotifications: false,
    },
  });
};

const getSettingsLogic = async (_request: Request, context: any) => {
  const companyIdentifier = context?.companyId;

  if (!companyIdentifier) {
    return formatResponse(false, null, "Authorized tenant companyId is required", 403);
  }

  const company = await resolveCompany(companyIdentifier);
  if (!company) {
    return formatResponse(false, null, "Company not found for the given identifier.", 404);
  }

  const cacheKey = buildTenantCacheKey(company.id, "fitness-settings", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  let settings = await prisma.companySettings.findUnique({
    where: { companyId: company.id },
  });

  if (!settings) {
    settings = await initializeSettings(company.id, company.slug, company.name);
  }

  try {
    await cacheSet(cacheKey, settings, 60);
  } catch (e) {}

  return formatResponse(true, settings, "Settings fetched successfully", 200);
};

const putSettingsLogic = async (request: Request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyIdentifier = context?.companyId;

  if (!companyIdentifier) {
    return formatResponse(false, null, "Authorized tenant companyId is required", 403);
  }

  const company = await resolveCompany(companyIdentifier);
  if (!company) {
    return formatResponse(false, null, "Company not found for the given identifier.", 404);
  }

  const {
    companyName,
    gymName,
    contactEmail,
    contactPhone,
    address,
    city,
    state,
    zipCode,
    country,
    logoUrl,
    currency,
    timezone,
    emailNotifications,
    smsNotifications,
    monthlyMembershipGoal,
    monthlyRevenueGoal,
  } = body;

  const targetName = gymName || companyName || company.name;

  const updatedSettings = await prisma.companySettings.upsert({
    where: { companyId: company.id },
    update: {
      companyName: targetName,
      contactEmail: contactEmail,
      contactPhone: contactPhone,
      address: address,
      city: city,
      state: state,
      zipCode: zipCode,
      country: country,
      logoUrl: logoUrl,
      currency: currency,
      timezone: timezone,
      emailNotifications: emailNotifications !== undefined ? emailNotifications : undefined,
      smsNotifications: smsNotifications !== undefined ? smsNotifications : undefined,
      monthlyMembershipGoal: monthlyMembershipGoal !== undefined ? Math.max(1, parseInt(monthlyMembershipGoal, 10) || 50) : undefined,
      monthlyRevenueGoal: monthlyRevenueGoal !== undefined ? Math.max(0, parseFloat(monthlyRevenueGoal) || 0) : undefined,
    },
    create: {
      companyId: company.id,
      companyName: targetName,
      contactEmail: contactEmail || `info@${company.slug}.com`,
      contactPhone: contactPhone || "",
      address: address || "",
      city: city || "",
      state: state || "",
      zipCode: zipCode || "",
      country: country || "",
      logoUrl: logoUrl || "",
      currency: currency || "USD",
      timezone: timezone || "UTC",
      emailNotifications: emailNotifications ?? true,
      smsNotifications: smsNotifications ?? false,
    },
  });

  // Also sync company name/phone/address if provided
  try {
    await prisma.company.update({
      where: { id: company.id },
      data: {
        ...(targetName ? { name: targetName } : {}),
        ...(contactPhone ? { phone: contactPhone } : {}),
        ...(address ? { address } : {}),
      },
    });
  } catch (e) {}

  const cacheKey = buildTenantCacheKey(company.id, "fitness-settings", {});
  try {
    await cacheDel(cacheKey);
  } catch (e) {}

  return formatResponse(true, updatedSettings, "Settings updated successfully", 200);
};

export const GET = withApiHandler(getSettingsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage", "settings.store", "settings.company"] });
export const PUT = withApiHandler(putSettingsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"] });
