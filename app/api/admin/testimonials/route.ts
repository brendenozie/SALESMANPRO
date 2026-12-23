import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/testimonials/route.ts
import prisma from '@/server/db/prismadb';
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/testimonials
async function handleGET(request: Request, context: { companyId?: string }) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = context.companyId;
    const status = searchParams.get('status');

    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (status) where.status = String(status);

    const cacheKey = buildTenantCacheKey(companyId, "testimonials", { status });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const testimonials = await prisma.testimonial.findMany({
      take: 100,
      where,
    });

    try {
      if (testimonials) {
        await cacheSet(cacheKey, testimonials, 60);
      }
    } catch (e) { }

    return formatResponse(true, { testimonials, cached: false });
  } catch (error: any) {
    console.error('Failed to fetch testimonials:', error);
    return formatResponse(false, null, 'Failed to fetch testimonials', 500);
  }
}

// POST /api/testimonials
async function handlePOST(request: Request, context: any) {
  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId;
    const {
      quote,
      authorId,
      authorName,
      authorTitle,
      status,
    } = body;

    const newTestimonial = await prisma.testimonial.create({
      data: { quote, authorId, authorName, authorTitle, status, companyId },
    });

    try {
      await cacheDel(`tenant:${companyId}:testimonials:*`);
      await cacheDel(`admin:testimonials:*`);
    } catch (e) { }
    return formatResponse(true, { newTestimonial });
  } catch (error: any) {
    console.error('Failed to create testimonial:', error);
    return formatResponse(false, null, 'Failed to create testimonial', 500);
  }
}

// Export handlers wrapped in withApiHandler
export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "finance.view"] });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish", "finance.transactions"], companyRecords: { authorId: "user" } });
