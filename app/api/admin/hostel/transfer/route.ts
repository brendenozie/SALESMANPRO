import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

    const transferSchema = z.object({
      allocationId: objectIdSchema,
      targetRoomId: objectIdSchema,
    });

      export const PATCH = withApiHandler(
        async (req, context) => {
          try {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Company ID is required", 400);
            }

              const parsed = await parseJsonBody(req, transferSchema);
              if (!parsed.success) {
      return parsed.response;
    }

                  const { allocationId, targetRoomId } = parsed.data;

                  const result = await prisma.$transaction(async (tx) => {
                    const existingAlloc = await tx.hostelAllocation.findFirst({
                      where: { id: allocationId, hostelMember: { companyId } },
                      select: { id: true, hostelMemberId: true },
                    });
                    if (!existingAlloc) {
                      throw new Error("ALLOCATION_NOT_FOUND");
                    }

                    const targetRoom = await tx.hostelRoom.findFirst({
                      where: { id: targetRoomId, block: { companyId } },
                      include: { _count: { select: { allocations: { where: { status: "ACTIVE" } } } } },
                    });

                    if (!targetRoom || targetRoom._count.allocations >= targetRoom.capacity) {
                      throw new Error("TARGET_ROOM_UNAVAILABLE");
                    }

                    await tx.hostelAllocation.update({
                      where: { id: allocationId },
                      data: { status: "INACTIVE", endDate: new Date() },
                    });

                    return tx.hostelAllocation.create({
                      data: {
                        hostelMemberId: existingAlloc.hostelMemberId,
                        roomId: targetRoomId,
                        status: "ACTIVE",
                        startDate: new Date(),
                      },
                    });
                  });

      try {
            await cacheDel(`tenant:${companyId}:rooms:*`);
            await cacheDel(`admin:rooms:*`);
            await cacheDel(`tenant:${companyId}:residents:*`);
            await cacheDel(`admin:residents:*`);
          } catch { }

          return formatResponse(true, result, "Transfer completed successfully", 200);
        } catch (error: any) {
          if (error?.message === "ALLOCATION_NOT_FOUND") {
            return formatResponse(false, null, "Allocation not found", 404);
          }
          if (error?.message === "TARGET_ROOM_UNAVAILABLE") {
            return formatResponse(false, null, "Target room is full or does not exist", 400);
          }
          console.error("[HOSTEL_TRANSFER_ERROR]", error);
          return formatResponse(false, null, "Transfer failed", 500);
        }
    },
      { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
    );
