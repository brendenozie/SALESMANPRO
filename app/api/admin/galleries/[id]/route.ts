import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
/**
 * GET: Fetch single gallery with items
 */
    export const GET = withApiHandler(
      async (_req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return formatResponse(false, null, "Invalid gallery ID", 400);
          }

            const gallery = await prisma.gallery.findFirst({
              where: { id, companyId: context.companyId! },
              include: { items: { orderBy: { order: "asc" } } },
            });

            if (!gallery) {
              return formatResponse(false, null, "Gallery not found", 404);
            }

            return formatResponse(true, gallery, "Gallery fetched successfully", 200);
          } catch (error: any) {
            return formatResponse(false, null, "Failed to fetch gallery", 500);
          }
        },
        { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { id: "gallery", galleryId: "gallery" } }
);

/**
 * PATCH / PUT: Update existing gallery details
 */
    export const PATCH = withApiHandler(
      async (req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return formatResponse(false, null, "Invalid gallery ID", 400);
          }
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          const existing = await prisma.gallery.findFirst({
            where: { id, companyId: context.companyId! },
          });
          if (!existing) {
            return formatResponse(false, null, "Gallery not found", 404);
          }

          const updatedGallery = await prisma.gallery.update({
            where: { id },
            data: {
              ...(body.title && { title: body.title }),
              ...(body.description !== undefined && { description: body.description }),
              ...(body.type !== undefined && { type: body.type }),
              ...(body.isFeatured !== undefined && { isFeatured: Boolean(body.isFeatured) }),
            },
            include: { items: true },
          });

          await cacheDel(`admin:galleries:${existing.companyId}`);

      return formatResponse(true, updatedGallery, "Gallery updated successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, "Update failed", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { id: "gallery", galleryId: "gallery" } }
);

export const PUT = PATCH;

/**
 * DELETE: Remove a gallery and its items
 */
    export const DELETE = withApiHandler(
      async (_req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return formatResponse(false, null, "Invalid gallery ID", 400);
          }

          const existing = await prisma.gallery.findFirst({
            where: { id, companyId: context.companyId! },
          });

          if (!existing) {
            return formatResponse(false, null, "Gallery not found", 404);
          }

          await prisma.galleryItem.deleteMany({
            where: { galleryId: id },
          });

          await prisma.gallery.delete({
            where: { id },
          });

      await cacheDel(`admin:galleries:${existing.companyId}`);

    return formatResponse(true, null, "Gallery deleted successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, "Delete failed", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { id: "gallery", galleryId: "gallery" } }
);
