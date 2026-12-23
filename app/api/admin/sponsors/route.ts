import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from '@/server/db/prismadb';
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET all sponsors (strictly tenant-scoped)
async function getSponsors(_req: Request, context: any) {
  try {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "companyId is required", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "sponsors", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const sponsors = await prisma.sponsor.findMany({
      where: { companyId },
      take: 100,
      orderBy: { createdAt: 'desc' },
    });

    try {
      if (sponsors) {
        await cacheSet(cacheKey, sponsors, 60);
      }
    } catch (e) {}

    return formatResponse(true, sponsors, 'Sponsors fetched successfully', 200);
  } catch (error: any) {
    console.error('Error fetching sponsors:', error);
    return formatResponse(false, null, 'Failed to fetch sponsors', 500);
  }
}

// POST a new sponsor (strictly tenant-scoped)
async function createSponsor(req: Request, context: any) {
  try {
    const companyId = context.companyId;
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { companyName, contactName, contactEmail, contactPhone, websiteUrl, logoUrl, status } = body;

    if (!companyName || !contactEmail || !websiteUrl || !companyId) {
      return formatResponse(false, null, 'Company Name, Contact Email, Website URL, and Company ID are required', 400);
    }

    const newSponsor = await prisma.sponsor.create({
      data: {
        companyName,
        contactName,
        contactEmail,
        contactPhone,
        websiteUrl,
        logoUrl,
        status,
        companyId,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:sponsors:*`);
      await cacheDel(`admin:sponsors:*`);
    } catch (e) {}
    return formatResponse(true, newSponsor, 'Sponsor created successfully', 201);
  } catch (error: any) {
    console.error('Error creating sponsor:', error);
    return formatResponse(false, null, 'Failed to create sponsor', 500);
  }
}

export const GET = withApiHandler(getSponsors, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });
export const POST = withApiHandler(createSponsor, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
