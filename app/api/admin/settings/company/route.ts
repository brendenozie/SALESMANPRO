import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
// app/api/settings/company/route.ts
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb"; // Use your Prisma instance

import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { syncCompanyToWebsiteConfig } from "@/lib/website-builder/store-website-sync";
import { invalidateAllStoreAndWebsiteCaches } from "@/lib/website-builder/store-website-cache";
import {
  computeTrackedStoreDiffs,
  recordStoreChangeAudit,
} from "@/lib/stores/store-change-audit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET company settings
async function getCompanySettings(req: Request, context: any) {

  const companyId = context.companyId;

  if (!companyId) return formatResponse(false, null, "Company ID is required", 400);

  const cacheKey = buildTenantCacheKey(companyId, "company", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  try {
    const companySettings = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, contactEmail: true, contactPhone: true, address: true, logoUrl: true, currency: true },
    });

    if (!companySettings) return formatResponse(false, null, "Company not found", 404);

    try {
      if (companySettings) {
        await cacheSet(cacheKey, companySettings, 60);
      }
    } catch (e) { }

    return formatResponse(true, companySettings, "Company settings fetched successfully", 200);
  } catch (error: any) {
    console.error("Failed to fetch company settings:", error);
    return formatResponse(false, null, "Failed to fetch company settings", 500);
  }
}

// PUT update company settings
async function updateCompanySettings(req: Request, context: any) {
  const url = new URL(req.url);
  const companyId = context.companyId;

  if (!companyId) return formatResponse(false, null, "Company ID is required", 400);

  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, contactEmail, contactPhone, address, logoUrl, currency } = body;

    const existingCompany = await prisma.company.findUnique({
      where: { id: companyId },
    });

    const updatedSettings = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...(name !== undefined && { name }),
        ...(contactEmail !== undefined && { contactEmail }),
        ...(contactPhone !== undefined && { contactPhone }),
        ...(address !== undefined && { address }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(currency !== undefined && { currency }),
      },
    });

    // Record concise audit trail
    recordStoreChangeAudit({
      companyId,
      actorUserId: context.user?.id || "unknown",
      origin: "MANUAL",
      source: "ADMIN_COMPANY_SETTINGS",
      diffs: computeTrackedStoreDiffs(existingCompany, updatedSettings),
    });

    // Keep Website Builder draft + published configs in sync with Admin Settings edits
    try {
      const existingWebsite = await prisma.website.findUnique({
        where: { companyId },
      });
      if (existingWebsite && existingCompany) {
        const nextDraft = existingWebsite.draftConfig
          ? syncCompanyToWebsiteConfig(
              existingWebsite.draftConfig as any,
              updatedSettings as any,
              existingCompany as any,
            )
          : undefined;
        const nextPublished = existingWebsite.publishedConfig
          ? syncCompanyToWebsiteConfig(
              existingWebsite.publishedConfig as any,
              updatedSettings as any,
              existingCompany as any,
            )
          : undefined;

        await prisma.website.update({
          where: { id: existingWebsite.id },
          data: {
            name: updatedSettings.name || existingWebsite.name,
            ...(nextDraft
              ? {
                  draftConfig: nextDraft as any,
                  theme: nextDraft.theme as any,
                  navigation: nextDraft.navigation as any,
                }
              : {}),
            ...(nextPublished ? { publishedConfig: nextPublished as any } : {}),
            updatedAt: new Date(),
          },
        });
      }
    } catch (syncErr) {
      console.warn("Failed to sync Admin Company Settings to Website:", syncErr);
    }

    try {
      await invalidateAllStoreAndWebsiteCaches({
        companyId,
        slug: updatedSettings.slug,
        domain: updatedSettings.domain,
        userId: updatedSettings.userId || context.user?.id,
      });
      await cacheDel(`tenant:${companyId}:company:*`);
      await cacheDel(`tenant:${companyId}:company_details:*`);
      await cacheDel(`tenant:${companyId}:storefront:*`);
      await cacheDel(`admin:company:*`);
      if (updatedSettings.slug) await revalidateCompanyCache(updatedSettings.slug);
    } catch (e) { }

    return formatResponse(true, updatedSettings, "Company settings updated successfully", 200);
  } catch (error: any) {
    console.error("Failed to update company settings:", error);
    return formatResponse(false, null, "Failed to update company settings", 500);
  }
}

// Export handlers wrapped with withApiHandler
export const GET = withApiHandler(getCompanySettings, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage", "settings.store", "settings.company"] });
export const PUT = withApiHandler(updateCompanySettings, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.store", "settings.company"] });
