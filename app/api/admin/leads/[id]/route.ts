import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function updateLead(req: Request, context: any) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;
  const parsed_data = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_data.success) return parsed_data.response;
  const data = parsed_data.data as any;

  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing || (companyId && existing.companyId !== companyId)) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  const lead = await prisma.lead.update({
    where: { id },
    data,
  });

  
    try {
      await cacheDel(`tenant:${lead.companyId}:leads:*`);
      await cacheDel(`admin:leads:*`);
    } catch (e) {}
    return formatResponse(true, lead, "Updated", 200);
}

export const PUT = withApiHandler(updateLead);
