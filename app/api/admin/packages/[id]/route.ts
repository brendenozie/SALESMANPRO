import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function handleGetPackage(request: Request, context: any) {
  const { id } = context.params || {};
  const companyId = context.companyId;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const cacheKey = buildTenantCacheKey(companyId, `package:${id}`, {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const pkg = await prisma.package.findFirst({
    where: { id, companyId },
  });

  if (!pkg) {
    return formatResponse(false, null, "Package not found.", 404);
  }

  try {
    await cacheSet(cacheKey, pkg, 60);
  } catch (e) {}

  return formatResponse(true, pkg, "Package fetched successfully", 200);
}

async function handlePutPackage(request: Request, context: any) {
  const { id } = context.params || {};
  const companyId = context.companyId;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, price, frequency, features, status, isFeatured } = body;

  const existing = await prisma.package.findFirst({
    where: { id, companyId },
    select: { id: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Package not found.", 404);
  }

  const cacheKey = buildTenantCacheKey(companyId, `package:${id}`, {});

  try {
    const updatedPackage = await prisma.package.update({
      where: { id: existing.id },
      data: {
        title,
        price: price === undefined ? undefined : String(price),
        frequency,
        features,
        status,
        isFeatured,
        updatedAt: new Date(),
      },
    });

    try {
      await cacheDel(cacheKey);
      await cacheDel(buildTenantCacheKey(companyId, "packages", {}));
    } catch (e) {}

    return formatResponse(true, updatedPackage, null, 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Package not found.", 404);
    }
    throw error;
  }
}

async function handleDeletePackage(request: Request, context: any) {
  const { id } = context.params || {};
  const companyId = context.companyId;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const existing = await prisma.package.findFirst({
    where: { id, companyId },
    select: { id: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Package not found.", 404);
  }

  const cacheKey = buildTenantCacheKey(companyId, `package:${id}`, {});

  try {
    await prisma.package.delete({
      where: { id: existing.id },
    });

    try {
      await cacheDel(cacheKey);
      await cacheDel(buildTenantCacheKey(companyId, "packages", {}));
    } catch (e) {}

    return formatResponse(true, { message: "Package deleted successfully" }, null, 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Package not found.", 404);
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGetPackage, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.view"], companyRecords: { id: "package" },
});
export const PUT = withApiHandler(handlePutPackage, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.edit"], companyRecords: { id: "package" },
});
export const DELETE = withApiHandler(handleDeletePackage, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.delete"], companyRecords: { id: "package" },
});
