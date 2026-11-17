import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

    const patchShiftSchema = z.object({
      status: z.string().trim().min(1, "Status is required"),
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
              if(!id || !isValidObjectId(id)) {
              return formatResponse(false, null, "Valid shift ID is required", 400);
            }

            const parsed = await parseJsonBody(req, patchShiftSchema);
            if ("error" in parsed) {
              return parsed.error;
            }

            const { status } = parsed.data;

            const existing = await prisma.transportShift.findFirst({
              where: { id, companyId },
              select: { id: true, vehicleId: true },
            });

            if (!existing) {
              return formatResponse(false, null, "Shift not found", 404);
            }

            const updatedShift = await prisma.transportShift.update({
              where: { id },
              data: { status: status as any },
            });

            if (status === "COMPLETED") {
              await prisma.transportVehicle.update({
                where: { id: updatedShift.vehicleId },
                data: { status: "ACTIVE" },
              });
            }

            try {
              await cacheDel(`tenant:${companyId}:shifts:*`);
              await cacheDel(`admin:shifts:*`);
            } catch { }

            return formatResponse(true, updatedShift, `Shift marked as ${status}`, 200);
          } catch (error) {
            console.error("[TRANSPORT_SHIFT_PATCH_ERROR]", error);
            return formatResponse(false, null, "Update failed", 500);
          }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
