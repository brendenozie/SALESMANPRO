import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { listMembershipPlans, createMembershipPlan } from "@/server/services/fitnessService";
import { MembershipInterval } from "@prisma/client";
import { ownsRecords } from "@/lib/auth/tenantRecords";
import { refreshGymSite } from "@/lib/fitness/publicFitness";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({
  name: z.string().trim().min(1).max(120),
  price: z.coerce.number().min(0),
  durationDays: z.coerce.number().int().min(1).max(3650).optional(),
  totalCredits: z.union([z.coerce.number().int().min(1).max(10000), z.literal(""), z.null()]).optional(),
  features: z.array(z.string().max(200)).max(50).optional(),
  allowedLocationIds: z.array(z.string()).max(200).optional(),
}).passthrough();
  export const GET = withApiHandler(
    async (_request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const plans = await listMembershipPlans(companyId, false);
      return formatResponse(true, plans, "Membership plans fetched successfully", 200);
    },
    { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage", "fitness.desk", "finance.transactions", "finance.view"] }
  );

  export const POST = withApiHandler(
    async (request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  if (!body.name || body.price === undefined) {
    return formatResponse(false, null, "Plan name and price are required", 400);
  }

  if (!(await ownsRecords(companyId, "location", body.allowedLocationIds))) return formatResponse(false, null, "Location not found for this company", 404);
    const plan = await createMembershipPlan(companyId, {
      name: body.name,
      description: body.description,
      price: parseFloat(body.price),
      interval: body.interval as MembershipInterval,
      durationDays: body.durationDays ? parseInt(body.durationDays, 10) : 30,
      hasGymAccess: body.hasGymAccess !== undefined ? Boolean(body.hasGymAccess) : true,
      hasClassAccess: body.hasClassAccess !== undefined ? Boolean(body.hasClassAccess) : true,
      hasDigitalAccess: body.hasDigitalAccess !== undefined ? Boolean(body.hasDigitalAccess) : true,
      allowedLocationIds: body.allowedLocationIds || [],
      features: body.features || [],
      planType: body.planType || "TIME_BASED",
      totalCredits: body.totalCredits ? parseInt(body.totalCredits, 10) : null,
    });
    await refreshGymSite(companyId);

  return formatResponse(true, plan, "Membership plan created successfully", 201);
},
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
