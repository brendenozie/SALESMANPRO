import { findForeignLink } from "@/lib/auth/tenantRecords";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const onboardSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  role: z.string().trim().optional(),
  phoneNumber: z.string().trim().optional(),
  staffId: z.string().trim().min(1, "Staff ID is required"),
  shiftLabel: z.string().trim().optional(),
  userId: objectIdSchema.optional().nullable(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Missing required companyId", 400);
      }

      const parsed = await parseJsonBody(req, onboardSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { name, role, phoneNumber, staffId, shiftLabel, userId } = parsed.data;
      const foreign = await findForeignLink(companyId, { user: userId });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

      const existing = await prisma.hostelStaff.findUnique({
        where: { staffId },
      });
      if (existing) {
        return formatResponse(false, null, "Staff ID already exists", 400);
      }

      const newStaff = await prisma.hostelStaff.create({
        data: {
          name,
          role: role || "WARDEN",
          phoneNumber: phoneNumber || "",
          staffId,
          shiftLabel,
          companyId,
          isOnDuty: false,
          ...(userId && { userId }),
        },
        include: {
          user: true,
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:onboard:*`);
        await cacheDel(`admin:onboard:*`);
      } catch { }

      return formatResponse(true, newStaff, "Staff onboarded successfully", 201);
    } catch (error) {
      console.error("ONBOARD_ERROR", error);
      return formatResponse(false, null, "Failed to onboard staff", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
