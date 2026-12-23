import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const statusSchema = z.object({
  isOnDuty: z.boolean(),
});

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid staff ID is required", 400);
      }

      const parsed = await parseJsonBody(req, statusSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { isOnDuty } = parsed.data;

      const existing = await prisma.hostelStaff.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Staff member not found", 404);
      }

      const updatedStaff = await prisma.hostelStaff.update({
        where: { id },
        data: { isOnDuty },
        select: {
          id: true,
          name: true,
          isOnDuty: true,
        },
      });

      return formatResponse(true, updatedStaff, "Staff status updated successfully", 200);
    } catch (error) {
      console.error("[STAFF_STATUS_PATCH]", error);
      return formatResponse(false, null, "Failed to update status", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
