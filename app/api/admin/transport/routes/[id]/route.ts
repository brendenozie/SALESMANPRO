import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PATCH = withApiHandler(async (request: Request, { params }: any) => {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const updatedRoute = await prisma.transportRoute.update({
    where: { id },
    data: { ...body },
    include: { vehicle: true }
  });

  
    try {
      await cacheDel(`tenant:${'global'}:routes:*`);
      await cacheDel(`admin:routes:*`);
    } catch (e) {}
    return formatResponse(true, updatedRoute, "Route updated", 200);
}, { requireAuth: true });

export const DELETE = withApiHandler(async (request: Request, { params }: any) => {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  await prisma.transportRoute.delete({ where: { id } });
  
    try {
      await cacheDel(`tenant:${'global'}:routes:*`);
      await cacheDel(`admin:routes:*`);
    } catch (e) {}
    return formatResponse(true, null, "Route deleted", 200);
}, { requireAuth: true });