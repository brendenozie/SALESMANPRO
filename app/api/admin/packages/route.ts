import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function handleGetPackages(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required to fetch packages.", 403);
  }

  const cacheKey = buildTenantCacheKey(companyId, "packages", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const packages = await prisma.package.findMany({
    take: 200,
    where: { companyId },
    orderBy: { createdAt: "desc" },
  });

  try {
    if (packages) {
      await cacheSet(cacheKey, packages, 60);
    }
  } catch (e) {}

  return formatResponse(true, packages, "Packages fetched successfully", 200);
}

async function handlePostPackage(request: Request, context: any) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId;
  const { title, price, frequency, features, status, isFeatured } = body;

  if (!companyId || !title || price === undefined) {
    return formatResponse(false, null, "Missing required fields: companyId, title, and price.", 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "packages", {});

  try {
    const newPackage = await prisma.package.create({
      data: {
        title,
        price: String(price),
        frequency,
        features,
        status,
        isFeatured,
        companyId,
      },
    });

    try {
      await cacheDel(cacheKey);
    } catch (e) {}
    return formatResponse(true, newPackage, null, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return formatResponse(false, null, "Invalid companyId provided.", 404);
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGetPackages, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.view"],
});
export const POST = withApiHandler(handlePostPackage, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.create"],
});
