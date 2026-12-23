import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { createConsumerMembership } from "@/server/services/fitnessService";
import { FitnessMembershipStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (request, context) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required", 403);
      }

      const { searchParams } = new URL(request.url);
      const status = (searchParams.get("status") as FitnessMembershipStatus) || undefined;
      const consumerId = searchParams.get("consumerId") || undefined;

      const where: any = { companyId };
      if (status) where.status = status;
      if (consumerId) where.consumerId = consumerId;

              const memberships = await prisma.fitnessMembership.findMany({
                take: 500,
                where,
                include: {
                  plan: true,
                  consumer: {
                    select: {
                      id: true,
                      loginCode: true,
                      membershipType: true,
                      membershipStatus: true,
                      user: { select: { id: true, name: true, email: true, phone: true, image: true } },
                    },
                  },
                },
      orderBy: { createdAt: "desc" },
    });

return formatResponse(true, memberships, "Memberships fetched successfully", 200);
  },
{ requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] }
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
      if (!body.consumerId || !body.planId) {
        return formatResponse(false, null, "consumerId and planId are required", 400);
      }

      try {
        const membership = await createConsumerMembership(companyId, {
          consumerId: body.consumerId,
          planId: body.planId,
          startDate: body.startDate,
          orderId: body.orderId,
          notes: body.notes,
        });

  return formatResponse(true, membership, "Membership assigned successfully", 201);
} catch (err: any) {
  const status = err?.message?.includes("already has an active membership") ? 409 : 400;
  return formatResponse(false, null, err?.message || "Failed to assign membership", status);
}
  },
{ requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
