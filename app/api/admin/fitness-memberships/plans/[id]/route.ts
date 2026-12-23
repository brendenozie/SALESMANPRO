import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
      const plan = await prisma.membershipPlan.findFirst({
        where: { id, companyId },
      });

      if (!plan) {
        return formatResponse(false, null, "Membership plan not found", 404);
      }

  return formatResponse(true, plan, "Membership plan retrieved", 200);
},
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
);

  export const PUT = withApiHandler(
    async (request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
      const existing = await prisma.membershipPlan.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Membership plan not found", 404);
      }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const updated = await prisma.membershipPlan.update({
    where: { id },
    data: {
      name: body.name,
      description: body.description,
      price: body.price !== undefined ? parseFloat(body.price) : undefined,
      interval: body.interval,
      durationDays: body.durationDays !== undefined ? parseInt(body.durationDays, 10) : undefined,
      hasGymAccess: body.hasGymAccess,
      hasClassAccess: body.hasClassAccess,
      hasDigitalAccess: body.hasDigitalAccess,
      allowedLocationIds: body.allowedLocationIds,
      features: body.features,
      isActive: body.isActive,
    },
  });

    return formatResponse(true, updated, "Membership plan updated", 200);
  },
    { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
  );

  export const DELETE = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const existing = await prisma.membershipPlan.findFirst({
    where: { id, companyId },
    select: { id: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Membership plan not found", 404);
  }

  const updated = await prisma.membershipPlan.update({
    where: { id },
    data: { isActive: false },
  });

  return formatResponse(true, updated, "Membership plan deactivated", 200);
},
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
