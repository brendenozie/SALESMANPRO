import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const residentCheckoutSchema = z.object({
  userId: objectIdSchema,
});

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, residentCheckoutSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { userId } = parsed.data;

      // Try finding by allocation id first (scoped to companyId)
      let allocation = await prisma.hostelAllocation.findFirst({
        where: { id: userId, hostelMember: { companyId } },
        include: { room: true },
      });

      // If not found by allocation id, try finding active allocation by hostelMemberId (scoped to companyId)
      if (!allocation) {
        allocation = await prisma.hostelAllocation.findFirst({
          where: {
            hostelMemberId: userId,
            hostelMember: { companyId },
            status: "ACTIVE",
          },
          include: { room: true },
        });
      }

      if (!allocation) {
        return formatResponse(false, null, "Active hostel allocation not found", 404);
      }

      // Update allocation to VACATED
      const updatedAllocation = await prisma.hostelAllocation.update({
        where: { id: allocation.id },
        data: {
          status: "VACATED",
          endDate: new Date(),
        },
      });

      // Update room availability if capacity is freed
      if (allocation.roomId) {
        try {
          const [activeCount, room] = await Promise.all([
            prisma.hostelAllocation.count({
              where: { roomId: allocation.roomId, status: "ACTIVE" },
            }),
            prisma.hostelRoom.findUnique({
              where: { id: allocation.roomId },
            }),
          ]);

          if (room && activeCount < room.capacity) {
            await prisma.hostelRoom.update({
              where: { id: allocation.roomId },
              data: { isAvailable: true },
            });
          }
        } catch (err) {
          console.error("[CHECKOUT_ROOM_UPDATE_ERROR]", err);
        }
      }

      return formatResponse(
        true,
        updatedAllocation,
        "Resident checked out successfully and room vacancy restored",
        200
      );
    } catch (error) {
      console.error("[HOSTEL_CHECKOUT_ERROR]", error);
      return formatResponse(false, null, "Failed to process checkout", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
