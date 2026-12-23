import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const CLIENT_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  status: true,
  image: true,
};

const getClientLogic = async (_req: Request, context: { params: any; user?: any }) => {
  const params = await Promise.resolve(context.params);
  const clientId = params?.clientId || params?.id;

  if (!isValidObjectId(clientId)) {
    return formatResponse(false, null, "Invalid client ID", 400);
  }

  const client = await prisma.client.findUnique({
    where: { id: clientId },
    include: {
      user: { select: CLIENT_USER_SELECT },
    },
  });

  if (!client) {
    return formatResponse(false, null, "Client not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, client.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  return formatResponse(true, client, "Client retrieved successfully", 200);
};

export const GET = withApiHandler(getClientLogic, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { clientId: "client" },
});

const putClientLogic = async (req: Request, context: { params: any; user?: any }) => {
  const params = await Promise.resolve(context.params);
  const clientId = params?.clientId || params?.id;

  if (!isValidObjectId(clientId)) {
    return formatResponse(false, null, "Invalid client ID", 400);
  }

  const existingClient = await prisma.client.findUnique({
    where: { id: clientId },
  });

  if (!existingClient) {
    return formatResponse(false, null, "Client not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existingClient.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, email, phone, status, dealStatus, notes } = body;

  const account = await prisma.user.findUnique({ where: { id: existingClient.userId } });
  const changesLogin =
    (email !== undefined && String(email).trim().toLowerCase() !== account?.email) || (status !== undefined && status !== account?.status);
  if (account && changesLogin && !(await mayEditLogin(existingClient.companyId, account))) {
    return formatResponse(false, null, "This person signs in with another account type. Their sign-in is managed there.", 403);
  }

  await prisma.user.update({
    where: { id: existingClient.userId },
    data: {
      ...(name !== undefined && { name }),
      ...(email !== undefined && { email: String(email).trim().toLowerCase() }),
      ...(phone !== undefined && { phone }),
      ...(status !== undefined && { status }),
    },
  });

  const updatedClient = await prisma.client.update({
    where: { id: clientId },
    data: {
      ...(dealStatus !== undefined && { dealStatus }),
      ...(notes !== undefined && { notes }),
    },
    include: {
      user: { select: CLIENT_USER_SELECT },
    },
  });

  try {
    await cacheDel(`tenant:${existingClient.companyId}:finance-clients:*`);
  } catch (e) {}

  return formatResponse(true, updatedClient, "Client updated successfully", 200);
};

export const PUT = withApiHandler(putClientLogic, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { clientId: "client" },
});

const deleteClientLogic = async (_req: Request, context: { params: any; user?: any }) => {
  const params = await Promise.resolve(context.params);
  const clientId = params?.clientId || params?.id;

  if (!isValidObjectId(clientId)) {
    return formatResponse(false, null, "Invalid client ID", 400);
  }

  const existingClient = await prisma.client.findUnique({
    where: { id: clientId },
  });

  if (!existingClient) {
    return formatResponse(false, null, "Client not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existingClient.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  await prisma.client.delete({ where: { id: clientId } });

  try {
    await cacheDel(`tenant:${existingClient.companyId}:finance-clients:*`);
  } catch (e) {}

  return formatResponse(true, null, "Client deleted successfully", 200);
};

export const DELETE = withApiHandler(deleteClientLogic, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { clientId: "client" },
});
