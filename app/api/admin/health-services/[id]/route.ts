import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const SERVICE_ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];

async function formatServiceData(service: any) {
  return {
    id: service.id,
    name: service.name,
    description: service.description || "N/A",
    price: service.price,
    duration: service.duration,
    status: service.status,
    createdAt: service.createdAt ? new Date(service.createdAt).toLocaleDateString() : "N/A",
  };
}

async function handleGetService(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";
  const tenantId = companyId || "global";

  const cacheKey = buildTenantCacheKey(tenantId, "health-services", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const service = await prisma.service.findUnique({
    where: { id },
  });

  if (!service) {
    return formatResponse(false, null, "Service not found", 404);
  }
  if (!isSuperAdmin && companyId && service.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const formattedService = await formatServiceData(service);

  try {
    await cacheSet(cacheKey, formattedService, 60);
  } catch (e) {
    console.error("Error caching service data:", e);
  }

  return formatResponse(true, formattedService, "Service fetched successfully", 200);
}

async function handleUpdateService(
  request: Request,
  context: any,
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;
  const user = context.user;
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

  const existing = await prisma.service.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Service not found", 404);
  }
  if (!isSuperAdmin && companyId && existing.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, description, price, duration, status } = body;

  if (price !== undefined && !(Number(price) >= 0)) {
    return formatResponse(false, null, "Please enter a valid price", 400);
  }
  if (status !== undefined && !["ACTIVE", "INACTIVE", "ARCHIVED"].includes(status)) {
    return formatResponse(false, null, "Invalid service status", 400);
  }

  try {
    const updatedService = await prisma.service.update({
      where: { id },
      data: {
        name,
        description,
        price: price !== undefined ? parseFloat(price) : undefined,
        duration: duration === undefined ? undefined : String(duration),
        status,
      },
    });

    const formattedUpdatedService = await formatServiceData(updatedService);

    try {
      const tenantId = existing.companyId || companyId || id;
      await cacheDel(`tenant:${tenantId}:health-services:*`);
      await revalidateCompanyCache(tenantId);
      await cacheDel(`admin:health-services:*`);
    } catch (e) {}

    return formatResponse(true, formattedUpdatedService, "Service updated successfully", 200);
  } catch (err: any) {
    if (err.code === "P2002" && err.meta?.target?.includes("name")) {
      return formatResponse(
        false,
        null,
        "A service with this name already exists for this company.",
        409,
      );
    }
    throw err;
  }
}

async function handleDeleteService(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

  const existing = await prisma.service.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Service not found", 404);
  }
  if (!isSuperAdmin && companyId && existing.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  await prisma.service.delete({ where: { id } });

  try {
    const tenantId = existing.companyId || companyId || id;
    await cacheDel(`tenant:${tenantId}:health-services:*`);
    await revalidateCompanyCache(tenantId);
    await cacheDel(`admin:health-services:*`);
  } catch (e) {}

  return formatResponse(true, null, "Service deleted successfully", 200);
}

export const GET = withApiHandler(handleGetService, { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: "service" } });
export const PUT = withApiHandler(handleUpdateService, { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "service" } });
export const DELETE = withApiHandler(handleDeleteService, { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "service" } });
