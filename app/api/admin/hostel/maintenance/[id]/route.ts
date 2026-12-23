import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const patchMaintenanceSchema = z.object({
  status: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  description: z.string().trim().optional(),
  notes: z.string().trim().optional().nullable(),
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
        return formatResponse(false, null, "Valid ticket ID is required", 400);
      }

      const parsed = await parseJsonBody(req, patchMaintenanceSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { status, priority, description, notes } = parsed.data;

      const existing = await prisma.hostelMaintenanceRequest.findFirst({
        where: { id, room: { block: { companyId } } },
      });

      if (!existing) {
        return formatResponse(false, null, "Ticket not found", 404);
      }

      const isResolved = status === "COMPLETED" || status === "RESOLVED";

      const updated = await prisma.hostelMaintenanceRequest.update({
        where: { id },
        data: {
          status: (status as any) || existing.status,
          priority: (priority as any) || existing.priority,
          description: description || existing.description,
          notes: notes !== undefined ? notes : existing.notes,
          resolvedDate: isResolved ? new Date() : existing.resolvedDate,
        },
        include: {
          room: {
            select: {
              roomNumber: true,
              block: { select: { name: true } },
            },
          },
          reporter: { select: { name: true } },
        },
      });

      try {
        await cacheDel(`tenant:*:maintenance:*`);
        await cacheDel(`admin:maintenance:*`);
      } catch { }

      return formatResponse(true, updated, "Ticket updated successfully", 200);
    } catch (error) {
      console.error("[MAINTENANCE_PATCH_ERROR]", error);
      return formatResponse(false, null, "Failed to update ticket", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);

export const DELETE = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid ticket ID is required", 400);
      }

      const existing = await prisma.hostelMaintenanceRequest.findFirst({
        where: { id, room: { block: { companyId } } },
        select: { id: true },
      });

      if (!existing) {
        return formatResponse(false, null, "Ticket not found", 404);
      }

      await prisma.hostelMaintenanceRequest.delete({
        where: { id },
      });

      try {
        await cacheDel(`tenant:*:maintenance:*`);
        await cacheDel(`admin:maintenance:*`);
      } catch { }

      return formatResponse(true, null, "Ticket deleted successfully", 200);
    } catch (error) {
      console.error("[MAINTENANCE_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete ticket", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
