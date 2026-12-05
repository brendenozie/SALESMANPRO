import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { Prisma } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

/**
 * Legacy OfferContract endpoint (misplaced under /deliveries1).
 * SECURITY: every read/write is scoped to the authenticated tenant (context.companyId).
 * Previously these handlers queried by `id` only, allowing cross-tenant IDOR.
 */

const portalPayloadSchema = z.object({}).passthrough();

const VALID_STATUSES = ["Pending", "Accepted", "Rejected", "Closed"];

async function resolveOfferId(context: any): Promise<string | undefined> {
  const params = await context?.params;
  return params?.offerId;
}

// --- GET ---
async function handleGetOffer(_request: Request, context: any) {
  const offerId = await resolveOfferId(context);
  if (!offerId || !isValidObjectId(offerId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId as string | undefined;
  if (!companyId) {
    return formatResponse(false, null, "Company context required", 403);
  }

  const cacheKey = buildTenantCacheKey(companyId, "offers", { offerId });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const offer = await prisma.offerContract.findFirst({
    where: { id: offerId, companyId },
    include: {
      property: { select: { name: true, id: true, images: true } },
      client: { select: { name: true, id: true, email: true } },
      agent: { select: { name: true, id: true, email: true } },
    },
  });

  if (!offer) {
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
    createdAt: offer.createdAt.toISOString(),
    updatedAt: offer.updatedAt.toISOString(),
  };

  try {
    await cacheSet(cacheKey, formattedOffer, 60);
  } catch (e) {}

  return formatResponse(true, formattedOffer, "Offer fetched successfully", 200);
}

// --- PATCH ---
async function handlePatchOffer(request: Request, context: any) {
  const offerId = await resolveOfferId(context);
  if (!offerId || !isValidObjectId(offerId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId as string | undefined;
  if (!companyId) {
    return formatResponse(false, null, "Company context required", 403);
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
  } = body;

  const updateData: { [key: string]: any } = {};

  if (propertyId !== undefined) updateData.propertyId = propertyId;
  if (propertyName !== undefined) updateData.propertyName = propertyName;
  if (clientId !== undefined) updateData.clientId = clientId;
  if (clientName !== undefined) updateData.clientName = clientName;
  if (agentId !== undefined) updateData.agentId = agentId;
  if (agentName !== undefined) updateData.agentName = agentName;

  if (offerAmount !== undefined) {
    const amount = parseFloat(offerAmount);
    if (isNaN(amount)) {
      return formatResponse(false, null, "Offer amount must be a valid number.", 400);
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
    if (closureDate) {
      const date = new Date(closureDate);
      if (isNaN(date.getTime())) {
        return formatResponse(false, null, "Invalid closureDate format. Must be a valid date string.", 400);
      }
      updateData.closureDate = date;
    } else {
      updateData.closureDate = null;
    }
  }

  if (notes !== undefined) updateData.notes = notes;
  if (contractUrl !== undefined) updateData.contractUrl = contractUrl;

  if (status) {
    if (!VALID_STATUSES.includes(status)) {
      return formatResponse(
        false,
        null,
        `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`,
        400
      );
    }
    updateData.status = status;
  }

  if (Object.keys(updateData).length === 0) {
    return formatResponse(false, null, "No fields provided for update.", 400);
  }

  const existing = await prisma.offerContract.findFirst({
    where: { id: offerId, companyId },
    select: { id: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Offer not found.", 404);
  }

  try {
    const updatedOffer = await prisma.offerContract.update({
      where: { id: offerId },
      data: updateData,
    });

    try {
      await cacheDel(`tenant:${companyId}:offers:*`);
      await cacheDel(`admin:offers:*`);
    } catch (e) {}

    return formatResponse(true, updatedOffer, "Offer updated successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Offer not found or referenced data invalid.", 404);
    }
    throw error;
  }
}

// --- DELETE ---
async function handleDeleteOffer(_request: Request, context: any) {
  const offerId = await resolveOfferId(context);
  if (!offerId || !isValidObjectId(offerId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId as string | undefined;
  if (!companyId) {
    return formatResponse(false, null, "Company context required", 403);
  }

  const existing = await prisma.offerContract.findFirst({
    where: { id: offerId, companyId },
    select: { id: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Offer not found.", 404);
  }

  try {
    await prisma.offerContract.delete({ where: { id: offerId } });

    try {
      await cacheDel(`tenant:${companyId}:offers:*`);
      await cacheDel(`admin:offers:*`);
    } catch (e) {}
    return formatResponse(true, null, "Offer deleted successfully.", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Offer not found.", 404);
    }
    throw error;
  }
}

export const GET = withApiHandler(handleGetOffer);
export const PATCH = withApiHandler(handlePatchOffer);
export const DELETE = withApiHandler(handleDeleteOffer);
