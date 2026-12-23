import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function checkoutHandler(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { allocationId, status } = body;

        if (!allocationId || !isValidObjectId(allocationId)) {
          return formatResponse(false, null, "Valid Allocation ID is required", 400);
        }

        const updatedAllocation = await prisma.$transaction(async (tx) => {
      const existing = await tx.hostelAllocation.findFirst({
              where: { id: allocationId, room: { block: { companyId } } },
              include: { room: true },
            });

            if(!existing) {
              throw new Error("Allocation record not found");
            }

      if(existing.status === "INACTIVE") {
              throw new Error("Resident is already checked out");
        }

          return tx.hostelAllocation.update({
            where: { id: allocationId },
            data: {
              status: status || "INACTIVE",
              endDate: new Date(),
            },
          });
        });

        try {
          await cacheDel(`tenant:${companyId}:allocate:*`);
          await cacheDel(`tenant:${companyId}:residents:*`);
          await cacheDel(`tenant:${companyId}:rooms:*`);
          await cacheDel(`admin:allocate:*`);
        } catch (e) { }

        return formatResponse(true, updatedAllocation, "Resident checked out successfully", 200);
      } catch (error: any) {
        console.error("[CHECKOUT_PATCH_ERROR]", error);
        return formatResponse(false, null, "Internal Server Error", 400);
      }
    }

export const PATCH = withApiHandler(checkoutHandler, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["property.manage"],
    });
