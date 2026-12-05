import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import prisma from "@/server/db/prismadb";

const updateSchema = z.object({
  caption: z.string().nullable().optional(),
  altText: z.string().nullable().optional(),
  featured: z.boolean().optional(),
});

async function findTenantGalleryItem(id: string, companyId: string) {
  const item = await prisma.galleryItem.findUnique({
    where: { id },
    select: { id: true, galleryId: true },
  });
  if (!item) return null;

  const gallery = await prisma.gallery.findFirst({
    where: { id: item.galleryId, companyId },
    select: { id: true },
  });
  return gallery ? item : null;
}

export const PATCH = withApiHandler(
  async (request, context, routeContext: { params: Promise<{ id: string }> }) => {
    const { id } = await routeContext.params;
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid item ID", 400);

    const parsedBody = await parseJsonBody(request, updateSchema);
    if (!parsedBody.success) return parsedBody.response;

    const item = await findTenantGalleryItem(id, companyId);
    if (!item) return formatResponse(false, null, "Gallery item not found", 404);

    const updated = await prisma.galleryItem.update({
      where: { id: item.id },
      data: parsedBody.data,
    });

    try {
      await cacheDel(`admin:galleries:${companyId}`);
    } catch {}

    return formatResponse(true, updated, "Gallery item updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const PUT = PATCH;

export const DELETE = withApiHandler(
  async (_request, context, routeContext: { params: Promise<{ id: string }> }) => {
    const { id } = await routeContext.params;
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid item ID", 400);

    const item = await findTenantGalleryItem(id, companyId);
    if (!item) return formatResponse(false, null, "Gallery item not found", 404);

    await prisma.galleryItem.delete({ where: { id: item.id } });

    try {
      await cacheDel(`admin:galleries:${companyId}`);
    } catch {}

    return formatResponse(true, null, "Gallery item deleted", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
