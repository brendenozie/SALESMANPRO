import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  const getOrders = async (_request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const cacheKey = buildTenantCacheKey(companyId, "libraryAcquisitions", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const orders = await prisma.libraryAcquisition.findMany({
      where: { companyId },
    orderBy: { createdAt: "desc" },
      take: 200,
    });

    try {
      if (orders) {
        await cacheSet(cacheKey, orders, 60);
      }
    } catch (e) { }

    return formatResponse(true, orders, "Orders synced", 200);
  };

    const updateStatus = async (request: Request, context: { companyId?: string }) => {
      const companyId = context.companyId!;
      const parsedBody = await parseJsonBody(request, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { orderId, status } = parsedBody.data as any;

      if (!orderId || !isValidObjectId(orderId)) {
        return formatResponse(false, null, "Valid orderId is required", 400);
      }

      const existing = await prisma.libraryAcquisition.findFirst({
        where: { id: orderId, companyId },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Acquisition order not found", 404);
      }

      const result = await prisma.$transaction(async (tx) => {
        const order = await tx.libraryAcquisition.update({
          where: { id: orderId },
      data: { status },
        });

          if (status === "Received") {
            const bookData = Array.from({ length: order.qty }).map(() => ({
              title: order.title,
              companyId,
              status: "AVAILABLE",
              category: order.category || "General",
              isbn: "PENDING-ASSET",
            }));

            await tx.libraryBook.createMany({ data: bookData });
          }
          return order;
        });

      try {
        await cacheDel(`tenant:${companyId}:libraryAcquisitions:*`);
        await cacheDel(`admin:libraryAcquisitions:*`);
      } catch (e) { }

      return formatResponse(true, result, "Inventory updated", 200);
    };

    export const GET = withApiHandler(getOrders, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });
    export const PATCH = withApiHandler(updateStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] });
