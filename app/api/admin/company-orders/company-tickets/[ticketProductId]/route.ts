import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();
// --------------------
// Helpers
// --------------------

async function getCompanyId(adminSlug: string): Promise<string | null> {
  const cacheKey = `companyId:${adminSlug}`;

  const cachedCompanyId = await cacheGet(cacheKey);

  if (cachedCompanyId) {
    return cachedCompanyId as string;
  }

  const company = await prisma.company.findUnique({
    where: { slug: adminSlug },
    select: { id: true },
  });

  if (company) {
    await cacheSet(cacheKey, company.id);
  }

  return company?.id ?? null;
}

const toFloat = (value: unknown) =>
  value !== undefined && value !== null ? Number(value) : undefined;

const toInt = (value: unknown) =>
  value !== undefined && value !== null ? parseInt(value as string, 10) : undefined;

// --------------------
// GET
// --------------------

export const GET = withApiHandler(async (_, context: any) => {
  const params = context?.params || {};
  const { adminSlug, ticketProductId } = params;
  if (!isValidObjectId(ticketProductId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const companyId = context.companyId || context.user?.companyId || (adminSlug ? await getCompanyId(adminSlug) : null);
  if (!companyId) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const cacheKey = `admin:company-tickets:${companyId}:${ticketProductId}`;

  const cached = await cacheGet(cacheKey);

  if (cached) {
    return formatResponse(true, JSON.parse(cached as string));
  }

  const ticket = await prisma.marketplaceListings.findFirst({
    where: {
      id: ticketProductId,
      companyId,
    },
    select: {
      id: true,
      name: true,
      description: true,
      sellingPrice: true,
      quantity: true,
      isAvailable: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!ticket) {
    return formatResponse(false, null, "Ticket type not found", 404);
  }

  // TODO: Replace with real aggregation once event linkage exists
  const sold = Math.floor(ticket.quantity * 0.6);

  await cacheSet(cacheKey, JSON.stringify({
    id: ticket.id,
    eventName: "Associated Event Name (Needs lookup)",
    type: ticket.name,
    description: ticket.description,
    price: ticket.sellingPrice,
    quantity: ticket.quantity,
    sold,
    remaining: ticket.quantity - sold,
    isAvailable: ticket.isAvailable,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  }));

  return formatResponse(true, {
    eventName: "Associated Event Name (Needs lookup)",
    ...ticket,
  });
});

// --------------------
// PUT
// --------------------

export const PUT = withApiHandler(async (request, context: any) => {
  const params = context?.params || {};
  const { adminSlug, ticketProductId } = params;
  if (!isValidObjectId(ticketProductId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const parsedBody = await parseJsonBody(request, adminPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;

  const { type, description, price, quantity, isAvailable } = body;

  const companyId = context.companyId || context.user?.companyId || (adminSlug ? await getCompanyId(adminSlug) : null);
  if (!companyId) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const updateData = {
    ...(type && { name: type }),
    ...(description !== undefined && { description }),
    ...(price !== undefined && {
      sellingPrice: toFloat(price),
      buyingPrice: toFloat(price),
    }),
    ...(quantity !== undefined && { quantity: toInt(quantity) }),
    ...(isAvailable !== undefined && { isAvailable }),
  };

  if (Object.keys(updateData).length === 0) {
    return formatResponse(false, null, "No valid fields provided for update", 400);
  }

  const updatedTicket = await prisma.marketplaceListings.updateMany({
    where: {
      id: ticketProductId,
      companyId,
    },
    data: updateData,
  });

  if (updatedTicket.count === 0) {
    return formatResponse(false, null, "Ticket type not found", 404);
  }

  try {
    await cacheDel(`tenant:${companyId}:company-tickets:*`);
    await cacheDel(`admin:company-tickets:*`);
  } catch (e) { }
  return formatResponse(true, null, "Ticket type updated successfully");
});

// --------------------
// DELETE
// --------------------

export const DELETE = withApiHandler(async (_, context: any) => {
  const params = context?.params || {};
  const { adminSlug, ticketProductId } = params;
  if (!isValidObjectId(ticketProductId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const companyId = context.companyId || context.user?.companyId || (adminSlug ? await getCompanyId(adminSlug) : null);
  if (!companyId) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const deleted = await prisma.marketplaceListings.deleteMany({
    where: {
      id: ticketProductId,
      companyId,
    },
  });

  if (deleted.count === 0) {
    return formatResponse(false, null, "Ticket type not found", 404);
  }

  try {
    await cacheDel(`tenant:${companyId}:company-tickets:*`);
    await cacheDel(`admin:company-tickets:*`);
  } catch (e) { }

  return formatResponse(true, null, "Ticket type deleted successfully");
});
