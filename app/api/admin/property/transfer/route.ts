import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function transferHandler(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { allocationId, targetRoomId } = parsedBody.data as any;

      if (!isValidObjectId(allocationId) || !isValidObjectId(targetRoomId)) {
        return formatResponse(false, null, "Valid allocationId and targetRoomId are required", 400);
      }

      const result = await prisma.$transaction(async (tx) => {
      const existingAlloc = await tx.hostelAllocation.findFirst({
            where: { id: allocationId, room: { block: { companyId } } },
          });
          if(!existingAlloc) {
            throw new Error("Allocation record not found for this tenant");
          }

      const targetRoom = await tx.hostelRoom.findFirst({
              where: { id: targetRoomId, block: { companyId } },
              include: { _count: { select: { allocations: { where: { status: "ACTIVE" } } } } },
            });

            if(!targetRoom || targetRoom._count.allocations >= targetRoom.capacity) {
          throw new Error("Target room is full or does not exist");
        }

          const oldAlloc = await tx.hostelAllocation.update({
            where: { id: allocationId },
            data: { status: "INACTIVE", endDate: new Date() },
          });

          return tx.hostelAllocation.create({
            data: {
              hostelMemberId: oldAlloc.hostelMemberId,
              roomId: targetRoomId,
              status: "ACTIVE",
              startDate: new Date(),
          },
      });
      });

      try {
        await cacheDel(`tenant:${companyId}:rooms:*`);
        await cacheDel(`tenant:${companyId}:residents:*`);
        await cacheDel(`admin:rooms:*`);
        await cacheDel(`admin:residents:*`);
      } catch (e) { }


      return formatResponse(true, result, "Transfer completed successfully", 200);
    } catch (error: any) {
      return formatResponse(false, null, "Failed to transfer property", 400);
    }
  }

  export const PATCH = withApiHandler(transferHandler, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.manage"],
  });
