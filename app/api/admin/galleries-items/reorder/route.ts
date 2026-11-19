import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PATCH = withApiHandler(async (request, context) => {
  const companyId = context.companyId || context.user?.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { galleryId, orderedIds } = body;

  if (!galleryId || !Array.isArray(orderedIds)) {
    return formatResponse(false, null, "Invalid payload", 400);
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
  const gallery = await prisma.gallery.findUnique({
    where: { id: galleryId },
  });

  if (gallery) {
    try {
      await cacheDel(`admin:galleries:${gallery.companyId}`);
    } catch {}
  }

  return formatResponse(true, null, "Order updated", 200);
});
