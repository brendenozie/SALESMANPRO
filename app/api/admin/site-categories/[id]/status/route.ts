import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/showings/[showingId]/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PATCH = withApiHandler(async (request, { params }) => {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { status } = body; // Expecting "active" or "inactive"

  if (!status) {
    return formatResponse(false, null, "Status is required", 400);
  }

  const updatedCategory = await prisma.companyCategory.update({
    where: { id },
    data: { status },
    select: { id: true, name: true, status: true } // Keep it lightweight
  });

  // Clear caches so the UI reflects the change
  await cacheDel(`tenant:${'unscoped'}:companycategory:*`);
  await cacheDel(`admin:companycategory:*`);

  return formatResponse(true, updatedCategory, `Industry is now ${status}`, 200);
});