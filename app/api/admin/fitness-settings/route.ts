import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveCompany } from "@/server/services/fitnessService";
import { refreshGymSite } from "@/lib/fitness/publicFitness";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const SITE_FIELDS = { name: true, contactEmail: true, contactPhone: true, address: true, logoUrl: true, currency: true } as const;

/** Starts from what the business already told us. Nothing is made up. */
const initializeSettings = async (companyId: string) => {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: SITE_FIELDS });
  return prisma.companySettings.create({
    data: {
      companyId: companyId,
      companyName: c.name,
      contactEmail: c.contactEmail,
      contactPhone: c.contactPhone || "",
      address: c.address || "",
      city: "",
      state: "",
      zipCode: "",
      country: "",
      logoUrl: c.logoUrl || "",
      currency: c.currency || "KES",
      timezone: "Africa/Nairobi",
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
    settings = await initializeSettings(company.id);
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
      contactEmail: contactEmail || null,
      contactPhone: contactPhone || "",
      address: address || "",
      city: city || "",
      state: state || "",
      zipCode: zipCode || "",
      country: country || "",
      logoUrl: logoUrl || "",
      currency: currency || "KES",
      timezone: timezone || "Africa/Nairobi",
      emailNotifications: emailNotifications ?? true,
      smsNotifications: smsNotifications ?? false,
    },
  });

  // The website, receipts and messages read the business itself.
  await prisma.company.update({
    where: { id: company.id },
    data: {
      ...(targetName ? { name: targetName } : {}),
      ...(contactPhone !== undefined ? { contactPhone: contactPhone || null } : {}),
      ...(contactEmail ? { contactEmail } : {}),
      ...(address !== undefined ? { address: address || null } : {}),
      ...(logoUrl ? { logoUrl } : {}),
      ...(currency ? { currency } : {}),
    },
  });
  await refreshGymSite(company.id);

  const cacheKey = buildTenantCacheKey(company.id, "fitness-settings", {});
  try {
    await cacheDel(cacheKey);
  } catch (e) {}

  return formatResponse(true, updatedSettings, "Settings updated successfully", 200);
};

export const GET = withApiHandler(getSettingsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage", "settings.store", "settings.company"] });
export const PUT = withApiHandler(putSettingsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"] });
