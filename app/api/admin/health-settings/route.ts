import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { SocialChannel } from "@prisma/client";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

import { clinicPolicies } from "@/lib/healthcare/appointments";
import { DayKey, readOpeningHours } from "@/lib/healthcare/openingHours";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const BOOKING_FIELDS = [
  "confirmationMode", "slotIntervalMinutes", "minNoticeMinutes", "changeCutoffHours",
  "allowCustomerCancel", "allowCustomerReschedule", "closedDates",
];

async function fetchCompanySettings(companyId: string) {
  return prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      slug: true,
      paymentSettingsId: true,
      name: true,
      address: true,
      contactEmail: true,
      contactPhone: true,
      openingHours: true,
      serviceBookingPolicies: true,
      themeSettings: true,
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
    booking: clinicPolicies(company.serviceBookingPolicies),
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
    booking,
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
    select: { id: true, paymentSettingsId: true, serviceBookingPolicies: true },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found", 404);
  }

  if (clinicName !== undefined && !String(clinicName).trim()) {
    return formatResponse(false, null, "Clinic name cannot be empty", 400);
  }
  if (openingHours && typeof openingHours === "object") {
    const hours = readOpeningHours(openingHours);
    const bad = Object.entries(openingHours).find(([k, v]) => v && hours[k.toLowerCase().slice(0, 3) as DayKey] === null);
    if (bad) return formatResponse(false, null, `Check the hours for ${bad[0]}: closing must be after opening`, 400);
  }
  // Rules kept by other parts of the platform live in the same field, so only the ones sent here change.
  const stored = (company.serviceBookingPolicies && typeof company.serviceBookingPolicies === "object" ? company.serviceBookingPolicies : {}) as Record<string, any>;
  let policies: Record<string, any> | undefined;
  if (booking && typeof booking === "object") {
    const sent = Object.fromEntries(BOOKING_FIELDS.filter((k) => booking[k] !== undefined).map((k) => [k, booking[k]]));
    const clean = clinicPolicies({ ...stored, ...sent }) as Record<string, any>;
    policies = { ...stored, ...Object.fromEntries(Object.keys(sent).map((k) => [k, clean[k]])) };
    if (sent.minNoticeMinutes !== undefined) policies.minNoticeHours = clean.minNoticeHours;
  }

  await prisma.company.update({
    where: { id: companyId },
    data: {
      ...(policies ? { serviceBookingPolicies: policies } : {}),
      name: clinicName,
      address: clinicAddress,
      contactEmail: clinicEmail,
      contactPhone,
      openingHours,
      themeSettings,
      updatedAt: new Date(),
    },
  });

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
    await revalidateCompanyCache(companyId);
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
