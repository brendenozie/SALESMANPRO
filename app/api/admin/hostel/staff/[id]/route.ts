import { ownsRecords, writableFields } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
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

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { userId } = body || {};
      const updateData = writableFields("hostelStaff", body);
      if (!(await ownsRecords(companyId, "user", userId))) {
        return formatResponse(false, null, "User not found for this company", 404);
      }

      const existing = await prisma.hostelStaff.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Staff member not found", 404);
      }

      const updatedStaff = await prisma.hostelStaff.update({
        where: { id },
        data: {
          ...updateData,
          ...(userId && { user: { connect: { id: userId } } }),
        },
      });

      try {
        await cacheDel(`admin:hostelStaff:*`);
        await cacheDel(`tenant:*:staff:*`);
      } catch { }

      return formatResponse(true, updatedStaff, "Staff updated successfully", 200);
    } catch (error) {
      console.error("[HOSTEL_STAFF_PATCH_ERROR]", error);
      return formatResponse(false, null, "Update failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit", "property.manage"] }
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
        return formatResponse(false, null, "Valid staff ID is required", 400);
      }

      const existing = await prisma.hostelStaff.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Staff member not found", 404);
      }

      await prisma.hostelStaff.delete({
        where: { id },
      });

      try {
        await cacheDel(`admin:hostelStaff:*`);
        await cacheDel(`tenant:*:staff:*`);
      } catch { }

      return formatResponse(true, null, "Staff deleted successfully", 200);
    } catch (error) {
      console.error("[HOSTEL_STAFF_DELETE_ERROR]", error);
      return formatResponse(false, null, "Delete failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.delete", "property.manage"] }
);
