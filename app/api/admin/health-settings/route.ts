import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { SocialChannel } from "@prisma/client";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const SETTINGS_ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];

async function fetchCompanySettings(companyId: string) {
  return prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      slug: true,
      analyticsConfigId: true,
      paymentSettingsId: true,
      name: true,
      address: true,
      contactEmail: true,
      contactPhone: true,
      openingHours: true,
      themeSettings: true,
      AnalyticsConfig: {
        select: { isActive: true, googleAnalyticsId: true, facebookPixelId: true, hotjarSiteId: true },
      },
      PaymentSettings: {
        select: { mpesaShortcode: true },
      },
      socialLinks: {
        select: { channel: true, url: true },
      },
    },
  });
}

function formatSettings(company: Awaited<ReturnType<typeof fetchCompanySettings>>) {
  if (!company) return null;

  return {
    clinicName: company.name,
    clinicAddress: company.address,
    clinicEmail: company.contactEmail,
    contactPhone: company.contactPhone,
    openingHours: company.openingHours,
    notificationsEnabled: company.AnalyticsConfig?.isActive || false,
    themeSettings: company.themeSettings,
    paymentSettings: {
      mpesaShortcode: company.PaymentSettings?.mpesaShortcode || "",
    },
    socialLinks: company.socialLinks || [],
  };
}

async function handleGetSettings(
  _request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    context.params?.adminSlug,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const cacheKey = buildTenantCacheKey(companyId, "health-settings", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const company = await fetchCompanySettings(companyId);
  if (!company) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const settings = formatSettings(company);

  try {
    if (settings) {
      await cacheSet(cacheKey, settings, 60);
    }
  } catch (e) {
    console.error("Error caching settings data:", e);
  }

  return formatResponse(true, settings, "Settings fetched successfully", 200);
}

async function handleUpdateSettings(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    clinicName,
    clinicAddress,
    clinicEmail,
    contactPhone,
    openingHours,
    notificationsEnabled,
    themeSettings,
    paymentSettings,
    socialLinks,
    companyId: bodyCompanyId,
  } = body;

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    context.params?.adminSlug || bodyCompanyId,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, analyticsConfigId: true, paymentSettingsId: true },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found", 404);
  }

  await prisma.company.update({
    where: { id: companyId },
    data: {
      name: clinicName,
      address: clinicAddress,
      contactEmail: clinicEmail,
      contactPhone,
      openingHours,
      themeSettings,
      updatedAt: new Date(),
    },
  });

  if (notificationsEnabled !== undefined) {
    const analyticsData = { isActive: Boolean(notificationsEnabled) };
    if (company.analyticsConfigId) {
      await prisma.analyticsConfig.update({
        where: { id: company.analyticsConfigId },
        data: analyticsData,
      });
    } else {
      await prisma.analyticsConfig.create({
        data: {
          ...analyticsData,
          company: { connect: { id: companyId } },
        },
      });
    }
  }

  if (paymentSettings) {
    const paymentData = {
      stripeKey: paymentSettings.stripeKey,
      paypalKey: paymentSettings.paypalKey,
      mpesaShortcode: paymentSettings.mpesaShortcode,
    };
    if (company.paymentSettingsId) {
      await prisma.paymentSettings.update({
        where: { id: company.paymentSettingsId },
        data: paymentData,
      });
    } else {
      await prisma.paymentSettings.create({
        data: { ...paymentData, company: { connect: { id: companyId } } },
      });
    }
  }

  if (Array.isArray(socialLinks)) {
    await prisma.socialLink.deleteMany({ where: { companyId } });
    const socialLinkData = socialLinks
      .filter((link: any) => link?.channel && link?.url)
      .map((link: any) => ({
        companyId,
        channel: link.channel as SocialChannel,
        url: link.url,
      }));
    if (socialLinkData.length > 0) {
      await prisma.socialLink.createMany({ data: socialLinkData });
    }
  }

  const updatedCompany = await fetchCompanySettings(companyId);
  const updatedSettings = formatSettings(updatedCompany);

  try {
    await cacheDel(`tenant:${companyId}:health-settings:*`);
    await cacheDel(`admin:health-settings:*`);
  } catch (e) {}

  return formatResponse(
    true,
    { message: "Settings updated successfully", settings: updatedSettings },
    "Settings updated successfully",
    200,
  );
}

export const GET = withApiHandler(handleGetSettings, { requiredPermissions: ["settings.company", "settings.store"] });
export const PUT = withApiHandler(handleUpdateSettings, { requiredPermissions: ["settings.company"] });
