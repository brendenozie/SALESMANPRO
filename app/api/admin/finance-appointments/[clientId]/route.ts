import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handleGetAppointment(_request: Request, context: { params: any; user?: any }) {
  const params = await Promise.resolve(context.params);
  const id = params?.clientId || params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid appointment ID", 400);
  }

  const appointment = await prisma.financeAppointment.findUnique({
    where: { id },
    include: {
      client: { include: { user: { select: { name: true, email: true } } } },
      expert: { include: { user: { select: { name: true } } } },
    },
  });

  if (!appointment) {
    return formatResponse(false, null, "Appointment not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, appointment.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  return formatResponse(true, appointment, null, 200);
}

async function handlePutAppointment(request: Request, context: { params: any; user?: any }) {
  const params = await Promise.resolve(context.params);
  const id = params?.clientId || params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid appointment ID", 400);
  }

  const existing = await prisma.financeAppointment.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Appointment not found", 404);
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

  const parsedBody = await parseJsonBody(request, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { date, notes, status } = parsedBody.data as any;

  const updatedAppointment = await prisma.financeAppointment.update({
    where: { id },
    data: {
      ...(date && { date: new Date(date) }),
      ...(notes !== undefined && { notes }),
      ...(status && { status }),
    },
  });

  try {
    await cacheDel(`tenant:${existing.companyId}:finance-appointments:*`);
  } catch (e) {}

  return formatResponse(true, updatedAppointment, null, 200);
}

async function handleDeleteAppointment(_request: Request, context: { params: any; user?: any }) {
  const params = await Promise.resolve(context.params);
  const id = params?.clientId || params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid appointment ID", 400);
  }

  const existing = await prisma.financeAppointment.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Appointment not found", 404);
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

  await prisma.financeAppointment.delete({ where: { id } });

  try {
    await cacheDel(`tenant:${existing.companyId}:finance-appointments:*`);
  } catch (e) {}

  return formatResponse(true, null, "Appointment deleted successfully", 200);
}

export const GET = withApiHandler(handleGetAppointment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { clientId: ["financeAppointment", "client"], expertId: "expert" },
});
export const PUT = withApiHandler(handlePutAppointment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { clientId: ["financeAppointment", "client"], expertId: "expert" },
});
export const DELETE = withApiHandler(handleDeleteAppointment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { clientId: ["financeAppointment", "client"], expertId: "expert" },
});
