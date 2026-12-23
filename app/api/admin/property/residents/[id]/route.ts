import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const updateResidentLogic = async (request: Request, context: HandlerContext) => {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid resident ID", 400);
    }

    const existing = await prisma.hostelMember.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Resident not found", 404);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const updateData: Record<string, any> = {};
    if (body.status !== undefined) updateData.status = body.status;
    if (body.accountBalance !== undefined) updateData.accountBalance = Number(body.accountBalance);

    if (Object.keys(updateData).length === 0) {
      return formatResponse(false, null, "No valid fields provided for update", 400);
    }

  const updated = await prisma.hostelMember.update({
        where: { id },
        data: updateData,
      });

      try {
        await cacheDel(`tenant:${companyId}:residents:*`);
        await cacheDel(`admin:residents:*`);
    } catch (e) { }

    return formatResponse(true, updated, "Resident record updated", 200);
  };

  const deleteResidentLogic = async (_request: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

      const id = context.params?.id;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid resident ID", 400);
      }

        const existing = await prisma.hostelMember.findFirst({
          where: { id, companyId },
          include: { hostelAllocations: { where: { status: "ACTIVE" } } },
        });
        if(!existing) {
          return formatResponse(false, null, "Resident not found", 404);
        }

  if(existing.hostelAllocations.length > 0) {
        return formatResponse(false, null, "Cannot delete resident with active room allocation. Check out first.", 400);
      }

      await prisma.hostelMember.delete({ where: { id } });

      try {
        await cacheDel(`tenant:${companyId}:residents:*`);
        await cacheDel(`admin:residents:*`);
    } catch (e) { }

    return formatResponse(true, null, "Resident removed", 200);
  };

  const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
  export const PUT = withApiHandler(updateResidentLogic, { ...handlerOptions, requiredPermissions: ["property.manage"] });
  export const PATCH = withApiHandler(updateResidentLogic, { ...handlerOptions, requiredPermissions: ["property.manage"] });
  export const DELETE = withApiHandler(deleteResidentLogic, { ...handlerOptions, requiredPermissions: ["property.manage"] });
