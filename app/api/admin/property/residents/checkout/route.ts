import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function checkoutResident(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const targetId = body.userId || body.memberId || body.allocationId;

  if (!targetId || !isValidObjectId(targetId)) {
    return formatResponse(false, null, "Valid userId, memberId, or allocationId is required", 400);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const allocation = await tx.hostelAllocation.findFirst({
      where: {
        status: "ACTIVE",
        room: { block: { companyId } },
        OR: [{ hostelMemberId: targetId }, { id: targetId }],
      },
    });

    if (!allocation) {
      return null;
    }

    return tx.hostelAllocation.update({
      where: { id: allocation.id },
      data: {
        status: "INACTIVE",
        endDate: new Date(),
      },
    });
  });

  if (!updated) {
    return formatResponse(false, null, "No active allocation found for this resident", 404);
  }

  try {
    await cacheDel(`tenant:${companyId}:residents:*`);
    await cacheDel(`tenant:${companyId}:rooms:*`);
    await cacheDel(`tenant:${companyId}:allocate:*`);
  } catch (e) {}

  return formatResponse(true, updated, "Resident checked out successfully", 200);
}

export const PATCH = withApiHandler(checkoutResident, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage"],
});
export const POST = withApiHandler(checkoutResident, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage"],
});
