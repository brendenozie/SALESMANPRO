import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ServiceStatus } from "@prisma/client";
import { HEALTHCARE_STAFF_ROLES, resolveScopedCompanyId } from "@/lib/healthcare/auth";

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

async function handleGetServices(request: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
  if (scoped.error) return scoped.error;
  const companyId = scoped.companyId;
  const searchTerm = searchParams.get("searchTerm") || "";
  const filterStatus = searchParams.get("filterStatus") || "All";

  const whereClause: any = { companyId };

  if (filterStatus && filterStatus !== "All") {
    whereClause.status = filterStatus;
  }

  if (searchTerm) {
    const lowerCaseSearchTerm = searchTerm.toLowerCase();
    whereClause.OR = [
      { name: { contains: lowerCaseSearchTerm, mode: "insensitive" } },
      { description: { contains: lowerCaseSearchTerm, mode: "insensitive" } },
    ];
  }

  const cacheKey = buildTenantCacheKey(companyId, "health-services", {
    searchTerm,
    filterStatus,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const services = await prisma.service.findMany({
    take: 200,
    where: whereClause,
    orderBy: { name: "asc" },
  });

  const formattedServices = await Promise.all(
    services.map((service) => formatServiceData(service)),
  );

  try {
    await cacheSet(cacheKey, formattedServices, 60);
  } catch (e) {
    console.error("Error caching health services data:", e);
  }

  return formatResponse(true, formattedServices, "Services fetched successfully", 200);
}

async function handleCreateService(request: Request, context: { companyId?: string }) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, description, price, duration, status, companyId: bodyCompanyId } = body;

  const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
  if (scoped.error) return scoped.error;
  const companyId = scoped.companyId;

  if (!name || price === undefined || !duration) {
    return formatResponse(
      false,
      null,
      "Missing required fields: name, price, duration",
      400,
    );
  }

  if (price !== undefined && !(Number(price) >= 0)) {
    return formatResponse(false, null, "Please enter a valid price", 400);
  }
  if (status !== undefined && !["ACTIVE", "INACTIVE", "ARCHIVED"].includes(status)) {
    return formatResponse(false, null, "Invalid service status", 400);
  }

  try {
    const newService = await prisma.service.create({
      data: {
        companyId,
        name,
        description,
        price: parseFloat(price),
        duration: String(duration),
        status: (status || "ACTIVE") as ServiceStatus,
      },
    });

    const formattedNewService = await formatServiceData(newService);

    try {
      await cacheDel(`tenant:${companyId}:health-services:*`);
      await revalidateCompanyCache(companyId);
      await cacheDel(`admin:health-services:*`);
    } catch (e) {}

    return formatResponse(true, formattedNewService, "Service created successfully", 201);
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

export const GET = withApiHandler(handleGetServices, { requiredPermissions: ["healthcare.view", "healthcare.manage"] });
export const POST = withApiHandler(handleCreateService, { requiredPermissions: ["healthcare.manage"] });
