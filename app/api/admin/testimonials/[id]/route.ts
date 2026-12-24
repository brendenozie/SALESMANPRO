import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/testimonials/[id]/route.ts
import prisma from '@/server/db/prismadb';
import { formatResponse } from "@/lib/formatResponse";

import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/testimonials/[id]
async function handleGET(request: Request, { params }: { params: { id: string } }) {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    
    const cacheKey = buildTenantCacheKey(id, "testimonials", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const testimonial = await prisma.testimonial.findUnique({
      where: { id },
      include: {
        author: { select: { name: true, image: true } },
      },
    });

    if (!testimonial) {
      return formatResponse(false, null, 'Testimonial not found', 404);
    }

  try {
    if (testimonial) {
      await cacheSet(cacheKey, testimonial, 60);
    }
  } catch (e) {}

  
    return formatResponse(true, testimonial);
  } catch (error: any) {
    console.error('Failed to fetch testimonial:', error);
    return formatResponse(false, null, 'Failed to fetch testimonial', 500);
  }
}

// PUT /api/testimonials/[id]
async function handlePUT(request: Request, { params }: { params: { id: string } }) {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { quote, authorName, authorTitle, status } = body;

    const updatedTestimonial = await prisma.testimonial.update({
      where: { id },
      data: { quote, authorName, authorTitle, status },
    });

    
    try {
      await cacheDel(`tenant:${updatedTestimonial.companyId}:testimonials:*`);
      await cacheDel(`admin:testimonials:*`);
    } catch (e) {}
    return formatResponse(true, updatedTestimonial);
  } catch (error: any) {
    console.error('Failed to update testimonial:', error);
    return formatResponse(false, null, 'Failed to update testimonial', 500);
  }
}

// DELETE /api/testimonials/[id]
async function handleDELETE(request: Request, { params }: { params: { id: string } }) {
  


  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const removed = await prisma.testimonial.delete({ where: { id } });
    
    try {
      await cacheDel(`tenant:${removed.companyId}:testimonials:*`);
      await cacheDel(`admin:testimonials:*`);
    } catch (e) {}
    return formatResponse(true, { message: 'Testimonial deleted successfully' });
  } catch (error: any) {
    console.error('Failed to delete testimonial:', error);
    return formatResponse(false, null, 'Failed to delete testimonial', 500);
  }
}

// Export handlers wrapped in withApiHandler
export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "finance.view"], companyRecords: { id: "testimonial" } });
export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish", "finance.transactions"], companyRecords: { id: "testimonial" } });
export const DELETE = withApiHandler(handleDELETE, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish", "finance.transactions"], companyRecords: { id: "testimonial" } });
