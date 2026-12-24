import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { MembershipInterval } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { ownsRecords } from "@/lib/auth/tenantRecords";
import { refreshGymSite } from "@/lib/fitness/publicFitness";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(2000).optional().nullable(),
  price: z.coerce.number().min(0).optional(),
  interval: z.nativeEnum(MembershipInterval).optional(),
  durationDays: z.coerce.number().int().min(1).max(3650).optional(),
  hasGymAccess: z.boolean().optional(),
  hasClassAccess: z.boolean().optional(),
  hasDigitalAccess: z.boolean().optional(),
  allowedLocationIds: z.array(z.string()).max(200).optional(),
  features: z.array(z.string().max(200)).max(50).optional(),
  isActive: z.boolean().optional(),
  planType: z.enum(["TIME_BASED", "CREDIT_PACK"]).optional(),
  totalCredits: z.union([z.coerce.number().int().min(1).max(10000), z.literal(""), z.null()]).optional(),
});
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
  const body = parsed_body.data;
  if (!(await ownsRecords(companyId, "location", body.allowedLocationIds))) return formatResponse(false, null, "Location not found for this company", 404);
  const updated = await prisma.membershipPlan.update({
    where: { id },
    data: {
      name: body.name,
      description: body.description,
      price: body.price,
      interval: body.interval,
      durationDays: body.durationDays,
      hasGymAccess: body.hasGymAccess,
      hasClassAccess: body.hasClassAccess,
      hasDigitalAccess: body.hasDigitalAccess,
      allowedLocationIds: body.allowedLocationIds,
      features: body.features,
      isActive: body.isActive,
      planType: body.planType,
      ...(body.totalCredits !== undefined ? { totalCredits: Number(body.totalCredits) || null } : {}),
    },
  });
  await refreshGymSite(companyId);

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
  await refreshGymSite(companyId);

  return formatResponse(true, updated, "Membership plan deactivated", 200);
},
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
