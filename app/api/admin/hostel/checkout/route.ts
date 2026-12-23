import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const checkoutSchema = z.object({
  allocationId: objectIdSchema,
  status: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, checkoutSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { allocationId, status } = parsed.data;

      const updatedAllocation = await prisma.$transaction(async (tx) => {
        const existing = await tx.hostelAllocation.findFirst({
          where: { id: allocationId, hostelMember: { companyId } },
          include: { room: true },
        });

        if (!existing) {
          throw new Error("NOT_FOUND");
        }

        if (existing.status === "INACTIVE") {
          throw new Error("ALREADY_CHECKED_OUT");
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
        await cacheDel(`admin:allocate:*`);
      } catch {}

      return formatResponse(true, updatedAllocation, "Resident checked out successfully", 200);
    } catch (error: any) {
      if (error?.message === "NOT_FOUND") {
        return formatResponse(false, null, "Allocation record not found", 404);
      }
      if (error?.message === "ALREADY_CHECKED_OUT") {
        return formatResponse(false, null, "Resident is already checked out", 400);
      }
      console.error("[CHECKOUT_PATCH_ERROR]", error);
      return formatResponse(false, null, "Internal Server Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
