import { CONSUMER_CONTACT, withTenantNames } from "@/lib/properties/tenants";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getVisitors(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {

      const cacheKey = buildTenantCacheKey(companyId, "visitors", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

        const rows = await prisma.hostelVisitor.findMany({
          where: { companyId },
      include: {
            student: { select: { firstName: true } },
            educator: { include: { user: { select: { name: true } } } },
            hostelMember: { include: { consumer: CONSUMER_CONTACT } },
          },
          orderBy: { checkIn: "desc" },
          take: 200,
        });

            const visitors = rows.map(withTenantNames);
            try {
              await cacheSet(cacheKey, visitors, 60);
        } catch(e) { }

    return formatResponse(true, visitors, "Visitors fetched successfully", 200);
      } catch (error) {
        return formatResponse(false, null, "Failed to fetch visitors", 500);
      }
    }

      async function checkoutVisitor(req: Request, context: HandlerContext) {
        const companyId = context.companyId;
        if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

        try {
          const parsedBody = await parseJsonBody(req, portalPayloadSchema);
          if (!parsedBody.success) return parsedBody.response;
          const { id } = parsedBody.data as any;
          if (!isValidObjectId(id)) {
            return formatResponse(false, null, "Valid visitor ID is required", 400);
          }

          const existing = await prisma.hostelVisitor.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Visitor not found", 404);
          }

          const visitor = await prisma.hostelVisitor.update({
            where: { id },
              data: {
                status: "CHECKED_OUT",
                checkOut: new Date(),
              },
      include: {
                student: { select: { firstName: true } },
                educator: { include: { user: { select: { name: true } } } },
                hostelMember: { include: { consumer: CONSUMER_CONTACT } },
              },
            });

          try {
            await cacheDel(`tenant:${companyId}:visitors:*`);
          } catch (e) { }

          return formatResponse(true, withTenantNames(visitor), "Visitor checked out successfully", 200);
        } catch (error) {
          return formatResponse(false, null, "Check-out failed", 500);
        }
      }

      const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
      export const GET = withApiHandler(getVisitors, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
      export const PATCH = withApiHandler(checkoutVisitor, { ...handlerOptions, requiredPermissions: ["property.manage"] });
