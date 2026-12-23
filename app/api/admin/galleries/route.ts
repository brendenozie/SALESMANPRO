import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (request, context) => {
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const companyId = context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Company ID required", 400);
  }
  if (requestedCompanyId && requestedCompanyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Tenant scope mismatch", 403);
  }

  const cacheKey = `admin:galleries:${companyId}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch {}

  const galleries = await prisma.gallery.findMany({
    take: 200,
    where: { companyId },
    include: {
      items: { orderBy: { order: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  try {
    await cacheSet(cacheKey, galleries, 60);
  } catch {}

  return formatResponse(true, galleries, "Fetched", 200);
}, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.view", "cms.publish"] });

export const POST = withApiHandler(async (request, context) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  const { title, description, type } = body;

  if (!title || !companyId) {
    return formatResponse(false, null, "Required fields missing", 400);
  }

  const gallery = await prisma.gallery.create({
    data: {
      title,
      description,
      type,
      companyId,
    },
  });

  try {
    await cacheDel(`admin:galleries:${companyId}`);
  } catch {}

  return formatResponse(true, gallery, "Created", 201);
}, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"] });
