import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getShowing(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant context is required", 403);
    }

    const { showingId } = context.params || {};
    if (!isValidObjectId(showingId)) {
      return formatResponse(false, null, "Invalid showing ID", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "showings", { showingId });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

      const showing = await prisma.showing.findFirst({
        where: { id: showingId, companyId },
      });

      if (!showing) {
        return formatResponse(false, null, "Showing not found", 404);
      }

      try {
        await cacheSet(cacheKey, showing, 60);
      } catch (e) { }

    return formatResponse(true, showing, "Showing fetched successfully", 200);
  }

    async function updateShowing(req: Request, context: HandlerContext) {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

        const { showingId } = context.params || {};
        if (!isValidObjectId(showingId)) {
          return formatResponse(false, null, "Invalid showing ID", 400);
        }

          const existing = await prisma.showing.findFirst({
            where: { id: showingId, companyId },
            select: { id: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Showing not found", 404);
          }

          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            propertyId,
            propertyName,
            clientId,
            clientName,
            agentId,
            agentName,
            dateTime,
            status,
            notes,
          } = body;

          const updateData: Record<string, any> = {};
          if (propertyId) updateData.propertyId = propertyId;
          if (propertyName) updateData.propertyName = propertyName;
          if (clientId) updateData.clientId = clientId;
          if (clientName) updateData.clientName = clientName;
          if (agentId) updateData.agentId = agentId;
          if (agentName) updateData.agentName = agentName;
          if (dateTime) {
            if (isNaN(new Date(dateTime).getTime())) {
              return formatResponse(false, null, "Invalid dateTime format. Must be a valid date string.", 400);
            }
              updateData.dateTime = new Date(dateTime);
            }
            if (status) {
              const validStatuses = ["Scheduled", "Completed", "Canceled", "Requested", "Confirmed", "Rescheduled", "No_Show"];
              if (!validStatuses.includes(status)) {
                return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
              }
              updateData.status = status;
            }
            if (notes !== undefined) updateData.notes = notes;

            if (Object.keys(updateData).length === 0) {
              return formatResponse(false, null, "No fields provided for update", 400);
            }

            const updatedShowing = await prisma.showing.update({
              where: { id: showingId },
              data: updateData,
            });

            // The viewer is stored as an account or as a customer record.

            const viewer = status

              ? (await prisma.user.findUnique({ where: { id: updatedShowing.clientId }, select: { email: true, phone: true, name: true } })) ||

                (await prisma.client.findUnique({ where: { id: updatedShowing.clientId }, select: { user: { select: { email: true, phone: true, name: true } } } }))?.user

              : null;

            if (viewer) {
              dispatchPropertyNotification({
                companyId,
                recipientEmail: viewer.email,
                recipientPhone: viewer.phone,
                recipientName: viewer.name || updatedShowing.clientName,
                subject: `Property Viewing ${status}: ${updatedShowing.propertyName}`,
                message: `Your property viewing for ${updatedShowing.propertyName} scheduled on ${updatedShowing.dateTime.toLocaleString()} is now ${status}.`,
                data: { propertyName: updatedShowing.propertyName },
              }).catch(() => {});
            }

            try {
              await cacheDel(`tenant:${companyId}:showings:*`);
              await cacheDel(`admin:showings:*`);
            } catch (e) { }

            return formatResponse(true, updatedShowing, "Showing updated successfully", 200);
          }

          async function deleteShowing(_req: Request, context: HandlerContext) {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Tenant context is required", 403);
            }

            const { showingId } = context.params || {};
            if (!isValidObjectId(showingId)) {
              return formatResponse(false, null, "Invalid showing ID", 400);
            }

            const existing = await prisma.showing.findFirst({
              where: { id: showingId, companyId },
              select: { id: true },
            });
            if (!existing) {
              return formatResponse(false, null, "Showing not found", 404);
            }

            await prisma.showing.delete({ where: { id: showingId } });

            try {
            await cacheDel(`tenant:${companyId}:showings:*`);
            await cacheDel(`admin:showings:*`);
          } catch (e) { }

          return formatResponse(true, null, "Showing deleted successfully", 200);
        }

        const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
        export const GET = withApiHandler(getShowing, { ...handlerOptions, requiredPermissions: ["property.view", "products.view", "services.view", "customers.view"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
        export const PATCH = withApiHandler(updateShowing, { ...handlerOptions, requiredPermissions: ["property.manage", "services.manage", "customers.edit"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
        export const PUT = withApiHandler(updateShowing, { ...handlerOptions, requiredPermissions: ["property.manage", "services.manage", "customers.edit"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
        export const DELETE = withApiHandler(deleteShowing, { ...handlerOptions, requiredPermissions: ["property.manage", "services.manage", "customers.edit"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
