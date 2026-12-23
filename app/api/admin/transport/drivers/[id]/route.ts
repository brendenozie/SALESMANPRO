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
    const existing = await prisma.transportAssignment.findUnique({
      where: { id },
      select: { id: true, route: { select: { companyId: true } } },
    });
    if (!existing) return formatResponse(false, null, "Assignment not found", 404);
    if (!isSuperAdmin && existing.route?.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Assignment belongs to another company", 403);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const updated = await prisma.transportAssignment.update({
      where: { id },
      data: {
        endDate: body.endDate ? new Date(body.endDate) : undefined,
        routeId: body.routeId || undefined,
      },
    });

    try {
      await cacheDel(`tenant:${existing.route?.companyId}:drivers:*`);
      await cacheDel(`admin:drivers:*`);
    } catch {}
    return formatResponse(true, updated, "Assignment updated", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { id: "transportAssignment", routeId: "transportRoute" },
  },
);

export const DELETE = withApiHandler(
  async (_request: Request, context: any) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const existing = await prisma.transportAssignment.findUnique({
      where: { id },
      select: { id: true, route: { select: { companyId: true } } },
    });
    if (!existing) return formatResponse(false, null, "Assignment not found", 404);
    if (!isSuperAdmin && existing.route?.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Assignment belongs to another company", 403);
    }

    await prisma.transportAssignment.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${existing.route?.companyId}:drivers:*`);
      await cacheDel(`admin:drivers:*`);
    } catch {}
    return formatResponse(true, null, "Assignment removed", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { id: "transportAssignment", routeId: "transportRoute" },
  },
);
