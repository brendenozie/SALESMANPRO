import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PATCH = withApiHandler(async (request, context) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { galleryId, orderedIds } = body;

  if (
    !isValidObjectId(galleryId) ||
    !Array.isArray(orderedIds) ||
    orderedIds.some((id: unknown) => typeof id !== "string" || !isValidObjectId(id))
  ) {
    return formatResponse(false, null, "Invalid payload", 400);
  }

  const gallery = await prisma.gallery.findFirst({
    where: { id: galleryId, companyId },
    select: { id: true },
  });
  if (!gallery) return formatResponse(false, null, "Gallery not found", 404);

  if (new Set(orderedIds).size !== orderedIds.length) {
    return formatResponse(false, null, "Duplicate gallery item IDs are not allowed", 400);
  }

  const items = await prisma.galleryItem.findMany({
    where: { galleryId, id: { in: orderedIds } },
    select: { id: true },
  });
  if (items.length !== orderedIds.length) {
    return formatResponse(false, null, "One or more gallery items were not found", 404);
  }

  await prisma.$transaction(
    orderedIds.map((id: string, index: number) =>
      prisma.galleryItem.update({
        where: { id },
        data: { order: index },
      }),
    ),
  );

  // Invalidate gallery cache
  try {
    await cacheDel(`admin:galleries:${companyId}`);
  } catch {}
  return formatResponse(true, null, "Order updated", 200);
}, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { galleryId: "gallery" } });
