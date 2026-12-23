import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const CASE_SELECT = {
  id: true,
  title: true,
  description: true,
  caseType: true,
  status: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  clientId: true,
  assignedToUserId: true,
  client: {
    select: {
      id: true,
      user: { select: { id: true, name: true, image: true, email: true } },
    },
  },
  assignedTo: {
    select: {
      id: true,
      specialty: true,
      photoUrl: true,
      user: { select: { id: true, name: true, image: true, email: true } },
    },
  },
};

const getCase = async (_req: Request, context: { params: any; user?: any }) => {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid case ID", 400);
  }

  const singleCase = await prisma.case.findUnique({
    where: { id },
    select: { ...CASE_SELECT, companyId: true },
  });

  if (!singleCase) {
    return formatResponse(false, null, "Case not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, singleCase.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  return formatResponse(true, singleCase, null, 200);
};

const updateCase = async (req: Request, context: { params: any; user?: any }) => {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid case ID", 400);
  }

  const existing = await prisma.case.findUnique({
    where: { id },
    select: { id: true, companyId: true, status: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Case not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existing.companyId);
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
  const { clientId, assignedToUserId, assignedToId, title, description, status, caseType, notes } = body;
  const resolvedExpertId = assignedToUserId || assignedToId;

  const updatedCase = await prisma.case.update({
    where: { id },
    data: {
      ...(title !== undefined && { title }),
      ...(description !== undefined && { description }),
      ...(status !== undefined && { status }),
      ...(caseType !== undefined && { caseType }),
      ...(notes !== undefined && { notes }),
      ...(clientId && isValidObjectId(clientId) && { client: { connect: { id: clientId } } }),
      ...(resolvedExpertId && isValidObjectId(resolvedExpertId) && {
        assignedTo: { connect: { id: resolvedExpertId } },
      }),
    },
    select: CASE_SELECT,
  });

  try {
    await cacheDel(`admin:cases:${existing.companyId}:*`);
    await cacheDel(`admin:case:${id}`);
  } catch (e) {}

  return formatResponse(true, updatedCase, "Case updated successfully", 200);
};

const deleteCase = async (_req: Request, context: { params: any; user?: any }) => {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid case ID", 400);
  }

  const existing = await prisma.case.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Case not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existing.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  await prisma.case.delete({ where: { id } });

  try {
    await cacheDel(`admin:cases:${existing.companyId}:*`);
    await cacheDel(`admin:case:${id}`);
  } catch (e) {}

  return formatResponse(true, { id }, "Case deleted successfully", 200);
};

export const GET = withApiHandler(getCase, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { id: "case", clientId: "client", assignedToUserId: ["expert", "user"] },
});
export const PUT = withApiHandler(updateCase, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { id: "case", clientId: "client", assignedToUserId: ["expert", "user"] },
});
export const DELETE = withApiHandler(deleteCase, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { id: "case", clientId: "client", assignedToUserId: ["expert", "user"] },
});
