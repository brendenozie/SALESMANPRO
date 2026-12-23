import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const VALID_STATUSES = ["Pending", "Accepted", "Rejected", "Closed"];

async function handleGetOffer(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required.", 403);
  }

  const { offerId } = context.params || {};
  if (!isValidObjectId(offerId)) {
    return formatResponse(false, null, "Invalid offer ID.", 400);
  }

    const cacheKey = buildTenantCacheKey(companyId, "offers", { offerId });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

      const offer = await prisma.offerContract.findFirst({
        where: { id: offerId, companyId },
        include: {
          property: { select: { name: true, id: true, images: true } },
          client: { select: { name: true, id: true, email: true } },
          agent: { select: { name: true, id: true, email: true } },
        },
      });

      if(!offer) {
        return formatResponse(false, null, "Offer not found.", 404);
      }

  const formattedOffer = {
        id: offer.id,
        propertyId: offer.propertyId,
        propertyName: offer.property?.name || offer.propertyName,
        clientId: offer.clientId,
        clientName: offer.client?.name || offer.clientName,
        agentId: offer.agentId,
        agentName: offer.agent?.name || offer.agentName,
        offerAmount: offer.offerAmount,
        status: offer.status,
        offerDate: offer.offerDate.toISOString(),
        closureDate: offer.closureDate?.toISOString() || undefined,
        notes: offer.notes,
        contractUrl: offer.contractUrl,
        depositAmount: Number(offer.depositAmount || 0),
        balanceDue: Number(offer.balanceDue ?? Math.max(0, offer.offerAmount - Number(offer.depositAmount || 0) - Number(offer.tradeInValue || 0))),
        financingStatus: offer.financingStatus || "CASH",
        lenderName: offer.lenderName || null,
        logbookStatus: offer.logbookStatus || "PENDING",
        tradeInValue: Number(offer.tradeInValue || 0),
        tradeInSummary: offer.tradeInSummary || null,
        handoverChecklist: offer.handoverChecklist || null,
        handoverCompletedAt: offer.handoverCompletedAt?.toISOString() || null,
        createdAt: offer.createdAt.toISOString(),
        updatedAt: offer.updatedAt.toISOString(),
      };

      try {
        await cacheSet(cacheKey, formattedOffer, 60);
      } catch(e) { }

  return formatResponse(true, formattedOffer, "Offer fetched successfully", 200);
    }

async function handlePatchOffer(request: Request, context: HandlerContext) {
        const companyId = context.companyId;
        if (!companyId) {
          return formatResponse(false, null, "Tenant context is required.", 403);
        }

          const { offerId } = context.params || {};
          if (!isValidObjectId(offerId)) {
            return formatResponse(false, null, "Invalid offer ID.", 400);
          }

          const existing = await prisma.offerContract.findFirst({
            where: { id: offerId, companyId },
            select: { id: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Offer not found.", 404);
          }

          const parsed_body = await parseJsonBody(request, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            propertyId,
            propertyName,
            clientId,
            clientName,
            agentId,
            agentName,
            offerAmount,
            status,
            offerDate,
            closureDate,
            notes,
            contractUrl,
            depositAmount,
            balanceDue,
            financingStatus,
            lenderName,
            logbookStatus,
            tradeInValue,
            tradeInSummary,
            handoverChecklist,
            handoverCompletedAt,
          } = body;

          const updateData: Record<string, any> = {};
          if (depositAmount !== undefined) updateData.depositAmount = Math.max(0, Number(depositAmount) || 0);
          if (balanceDue !== undefined) updateData.balanceDue = Math.max(0, Number(balanceDue) || 0);
          if (financingStatus !== undefined) updateData.financingStatus = String(financingStatus);
          if (lenderName !== undefined) updateData.lenderName = lenderName ? String(lenderName) : null;
          if (logbookStatus !== undefined) updateData.logbookStatus = String(logbookStatus);
          if (tradeInValue !== undefined) updateData.tradeInValue = Math.max(0, Number(tradeInValue) || 0);
          if (tradeInSummary !== undefined) updateData.tradeInSummary = tradeInSummary ? String(tradeInSummary) : null;
          if (handoverChecklist !== undefined) updateData.handoverChecklist = handoverChecklist;
          if (handoverCompletedAt !== undefined) updateData.handoverCompletedAt = handoverCompletedAt ? new Date(handoverCompletedAt) : null;

          if (propertyId !== undefined) updateData.propertyId = propertyId;
          if (propertyName !== undefined) updateData.propertyName = propertyName;
          if (clientId !== undefined) updateData.clientId = clientId;
          if (clientName !== undefined) updateData.clientName = clientName;
          if (agentId !== undefined) updateData.agentId = agentId;
          if (agentName !== undefined) updateData.agentName = agentName;

          if (offerAmount !== undefined) {
            const amount = parseFloat(offerAmount);
              if (isNaN(amount) || amount <= 0) {
                return formatResponse(false, null, "Offer amount must be a positive number.", 400);
              }
              updateData.offerAmount = amount;
            }

            if (offerDate) {
              const date = new Date(offerDate);
              if (isNaN(date.getTime())) {
                return formatResponse(false, null, "Invalid offerDate format. Must be a valid date string.", 400);
              }
              updateData.offerDate = date;
            }

            if (closureDate !== undefined) {
              updateData.closureDate = closureDate ? new Date(closureDate) : null;
            }

            if (notes !== undefined) updateData.notes = notes;
            if (contractUrl !== undefined) updateData.contractUrl = contractUrl;

            if (status) {
              if (!VALID_STATUSES.includes(status)) {
                return formatResponse(false, null, `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`, 400);
              }
              updateData.status = status;
            }

            if (Object.keys(updateData).length === 0) {
              return formatResponse(false, null, "No fields provided for update.", 400);
            }

            const updatedOffer = await prisma.offerContract.update({
              where: { id: offerId },
              data: updateData,
            });

            try {
              await cacheDel(`tenant:${companyId}:offers:*`);
              await cacheDel(`admin:offers:*`);
            } catch (e) { }

            return formatResponse(true, updatedOffer, "Offer updated successfully", 200);
          }

          async function handleDeleteOffer(_request: Request, context: HandlerContext) {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Tenant context is required.", 403);
            }

          const { offerId } = context.params || {};
          if (!isValidObjectId(offerId)) {
            return formatResponse(false, null, "Invalid offer ID.", 400);
          }

            const existing = await prisma.offerContract.findFirst({
              where: { id: offerId, companyId },
              select: { id: true },
            });
            if (!existing) {
              return formatResponse(false, null, "Offer not found.", 404);
            }

            await prisma.offerContract.delete({ where: { id: offerId } });

            try {
              await cacheDel(`tenant:${companyId}:offers:*`);
              await cacheDel(`admin:offers:*`);
            } catch (e) { }

          return formatResponse(true, null, "Offer deleted successfully.", 200);
        }

        const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
        export const GET = withApiHandler(handleGetOffer, { ...handlerOptions, requiredPermissions: ["customers.view", "orders.view"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
        export const PATCH = withApiHandler(handlePatchOffer, { ...handlerOptions, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
        export const PUT = withApiHandler(handlePatchOffer, { ...handlerOptions, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
        export const DELETE = withApiHandler(handleDeleteOffer, { ...handlerOptions, requiredPermissions: ["customers.delete", "orders.cancel"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
