import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const clientSelect = {
  id: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
    },
  },
};

const getClient = async (
  _req: Request,
  context: { params: { id: string }; user?: any }
) => {
  const clientId = context.params.id;
    if (!isValidObjectId(clientId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const searchParams = new URL(_req.url).searchParams;
  const companyId = context.user?.companyId;

  if (!clientId) {
    return formatResponse(false, null, "Missing client id", 400);
  }

  const cacheKey = `admin:client:${companyId || 'global'}:${clientId}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      companyId: context.user.companyId, // 🔒 tenant isolation
    },
    select: clientSelect,
  });

  if (!client) {
    return formatResponse(false, null, "Client not found", 404);
  }

  // Cache the result for 1 minute
  try {
    await cacheSet(cacheKey, client, 60);
  } catch (e) {}

  return formatResponse(true, {
    id: client.id,
    name: client.user.name,
    email: client.user.email,
    phoneNumber: client.user.phone,
    totalPurchases: 0, // extend later with aggregates
    lastPurchaseDate: null,
    averageOrderValue: 0,
  });
};

const updateClient = async (
  req: Request,
  context: { params: { id: string }; user?: any }
) => {
  const clientId = context.params.id;
    if (!isValidObjectId(clientId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!clientId) {
    return formatResponse(false, null, "Missing client id", 400);
  }

  const parsedBody = await parseJsonBody(req, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { name, email, phoneNumber } = parsedBody.data as any;
  const companyId = context.companyId || context.user?.companyId;

  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      companyId: companyId,
    },
    select: { userId: true },
  });

  if (!client) {
    return formatResponse(false, null, "Client not found", 404);
  }

  const updatedUser = await prisma.user.update({
    where: { id: client.userId },
    data: {
      ...(name && { name }),
      ...(email && { email }),
      ...(phoneNumber && { phone: phoneNumber }),
    },
  });

  // Invalidate cache for this specific client
  const cacheKey = `admin:client:${companyId || 'global'}:*`;
  try {
    await cacheDel(cacheKey);
  } catch (e) {}

  return formatResponse(true, {
    id: clientId,
    name: updatedUser.name,
    email: updatedUser.email,
    phoneNumber: updatedUser.phone,
    totalPurchases: 0,
    lastPurchaseDate: null,
    averageOrderValue: 0,
  });
};

const deleteClient = async (
  _req: Request,
  context: { params: { id: string }; user?: any }
) => {
  const clientId = context.params.id;
    if (!isValidObjectId(clientId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const searchParams = new URL(_req.url).searchParams;
  const companyId = searchParams.get("companyId") || context.user?.companyId;

  if (!clientId) {
    return formatResponse(false, null, "Missing client id", 400);
  }

  await prisma.client.delete({
    where: {
      id: clientId,
      companyId: companyId,
    },
  });

  // Invalidate cache for this specific client
  const cacheKey = `admin:client:${companyId || 'global'}:*`;
  try {
    await cacheDel(cacheKey);
  } catch (e) {}

  return formatResponse(true, null, "Client deleted successfully", 204);
};

export const GET = withApiHandler(getClient, { requireAuth: true });
export const PATCH = withApiHandler(updateClient, { requireAuth: true });
export const DELETE = withApiHandler(deleteClient, { requireAuth: true });
