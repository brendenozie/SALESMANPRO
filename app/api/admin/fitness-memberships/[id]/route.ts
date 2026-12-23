import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { updateMembershipStatus } from "@/server/services/fitnessService";
import { FitnessMembershipStatus } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

              const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
              const membership = await prisma.fitnessMembership.findFirst({
                where: { id, companyId },
                include: {
                  plan: true,
                  consumer: {
                    include: {
                      user: { select: { id: true, name: true, email: true, phone: true } },
                    },
                  },
                  checkIns: {
                    orderBy: { checkInTime: "desc" },
                    take: 10,
                  },
                },
    });

  if (!membership) {
    return formatResponse(false, null, "Membership not found", 404);
  }

return formatResponse(true, membership, "Membership retrieved", 200);
  },
{ requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
);

  export const PUT = withApiHandler(
    async (request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      try {
        const updated = await updateMembershipStatus(companyId, id, {
          status: body.status as FitnessMembershipStatus,
          endDate: body.endDate,
          notes: body.notes,
        });

  return formatResponse(true, updated, "Membership updated successfully", 200);
} catch (err: any) {
  return formatResponse(false, null, err?.message || "Membership not found", 404);
}
  },
{ requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);

  export const DELETE = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const updated = await updateMembershipStatus(companyId, id, {
      status: FitnessMembershipStatus.CANCELLED,
    });

    return formatResponse(true, updated, "Membership cancelled successfully", 200);
  } catch (err: any) {
    return formatResponse(false, null, err?.message || "Membership not found", 404);
  }
},
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
