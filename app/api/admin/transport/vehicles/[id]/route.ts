import { writableFields } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const existing = await prisma.transportVehicle.findUnique({
      where: { id },
      select: { id: true, companyId: true },
    });
    if (!existing) return formatResponse(false, null, "Vehicle not found", 404);
    if (!isSuperAdmin && existing.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Vehicle belongs to another company", 403);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const safeData = writableFields("transportVehicle", parsed_body.data);

    const updatedVehicle = await prisma.transportVehicle.update({
      where: { id },
      data: safeData,
    });

    try {
      await cacheDel(`tenant:${existing.companyId}:vehicles:*`);
      await cacheDel(`admin:vehicles:*`);
    } catch {}
    return formatResponse(true, updatedVehicle, "Vehicle updated", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { id: "transportVehicle" },
  },
);

export const DELETE = withApiHandler(
  async (_request: Request, context: any) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const existing = await prisma.transportVehicle.findUnique({
      where: { id },
      select: { id: true, companyId: true },
    });
    if (!existing) return formatResponse(false, null, "Vehicle not found", 404);
    if (!isSuperAdmin && existing.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Vehicle belongs to another company", 403);
    }

    await prisma.transportVehicle.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${existing.companyId}:vehicles:*`);
      await cacheDel(`admin:vehicles:*`);
    } catch {}
    return formatResponse(true, null, "Vehicle removed from fleet", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { id: "transportVehicle" },
  },
);
