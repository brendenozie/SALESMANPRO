import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveCompany, verifyEntitlement } from "@/server/services/fitnessService";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
import prisma from "@/server/db/prismadb";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
  export const POST = withApiHandler(
    async (request, { user }) => {
      if (!user) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const parsed_body = await parseJsonBody(request, requestPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { companyId, targetType, targetId } = body;

      if (!companyId || !targetType || !targetId) {
        return formatResponse(false, null, "companyId, targetType, and targetId are required", 400);
      }

          const company = await resolveCompany(companyId);
          if(!company) {
            return formatResponse(false, null, "Company not found", 404);
          }

    const isStaff = canAccessDashboard(user) && (await resolveStaffCompany(user, company.id)).authorized;
          let consumerId: string | undefined;

          if(isStaff && body.consumerId) {
            const tenant = await resolveAuthorizedCompany(user, company.id);
        if (!tenant.authorized) {
          return formatResponse(false, null, tenant.error || "Forbidden", tenant.status || 403);
        }
        const c = await prisma.consumer.findFirst({
          where: { id: body.consumerId, companyId: company.id },
          select: { id: true },
        });
        consumerId = c?.id;
      } else {
        const consumer = await prisma.consumer.findFirst({
          where: { companyId: company.id, userId: user.id },
          select: { id: true },
        });
        consumerId = consumer?.id;
      }

      const result = await verifyEntitlement(company.id, consumerId || "", {
        targetType,
        targetId,
      });

return formatResponse(result.hasAccess, result, result.hasAccess ? "Entitlement verified" : "Access denied", 200);
  },
{ requireAuth: true }
);
