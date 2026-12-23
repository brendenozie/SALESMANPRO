import { ownsRecords, writableFields } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function patchStaff(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid staff ID", 400);
    }

    const existing = await prisma.hostelStaff.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Staff member not found", 404);
    }

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { userId } = body || {};
      const updateData = writableFields("hostelStaff", body);
      if (!(await ownsRecords(companyId, "user", userId))) {
        return formatResponse(false, null, "User not found for this company", 404);
      }

      const updatedStaff = await prisma.hostelStaff.update({
        where: { id },
        data: {
          ...updateData,
        ...(userId && isValidObjectId(userId) && { user: { connect: { id: userId } } }),
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:staff:*`);
      await cacheDel(`admin:hostelStaff:${companyId}:*`);
    } catch (e) { }

    return formatResponse(true, updatedStaff, "Staff updated successfully", 200);
  } catch (error) {
    return formatResponse(false, null, "Update failed", 500);
  }
}

  async function deleteStaff(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid staff ID", 400);
    }

    const existing = await prisma.hostelStaff.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Staff member not found", 404);
    }

    try {
      await prisma.hostelStaff.delete({ where: { id } });

      try {
        await cacheDel(`tenant:${companyId}:staff:*`);
        await cacheDel(`admin:hostelStaff:${companyId}:*`);
      } catch (e) { }

      return formatResponse(true, null, "Staff deleted successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Delete failed", 500);
    }
  }

  const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
  export const PATCH = withApiHandler(patchStaff, { ...handlerOptions, requiredPermissions: ["staff.edit", "property.manage"] });
  export const PUT = withApiHandler(patchStaff, { ...handlerOptions, requiredPermissions: ["staff.edit", "property.manage"] });
  export const DELETE = withApiHandler(deleteStaff, { ...handlerOptions, requiredPermissions: ["staff.delete", "property.manage"] });
