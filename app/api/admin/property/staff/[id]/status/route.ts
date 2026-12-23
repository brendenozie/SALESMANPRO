import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function patchStaffStatus(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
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

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { isOnDuty } = body;

      if (typeof isOnDuty !== "boolean") {
        return formatResponse(false, null, "Invalid status value", 400);
      }

      const updatedStaff = await prisma.hostelStaff.update({
        where: { id },
        data: { isOnDuty },
        select: { id: true, name: true, isOnDuty: true },
      });

      try {
        await cacheDel(`tenant:${companyId}:staff:*`);
      } catch (e) { }

      return formatResponse(true, updatedStaff, "Staff status updated successfully", 200);
    } catch (error: any) {
      console.error("[STAFF_STATUS_PATCH]", error);
      return formatResponse(false, null, "Failed to update status", 500);
    }
  }

  export const PATCH = withApiHandler(patchStaffStatus, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.manage"],
  });
