import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handleGetAppointments(request: Request) {
  const auth = await authorizeFinanceTenant(request);
  if (!auth.authorized) return auth.response;
  const companyId = auth.companyId;

  const cacheKey = buildTenantCacheKey(companyId, "finance-appointments", {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const appointments = await prisma.financeAppointment.findMany({
    take: 500,
    where: { companyId },
    include: {
      client: {
        include: { user: { select: { name: true, email: true } } },
      },
      expert: {
        include: { user: { select: { name: true } } },
      },
    },
    orderBy: { date: "asc" },
  });

  try {
    if (appointments) {
      await cacheSet(cacheKey, appointments, 60);
    }
  } catch (e) { }

  return formatResponse(true, appointments, null, 200);
}

async function handlePostAppointment(request: Request, context: any) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const auth = await authorizeFinanceTenant(request, body?.companyId || null);
  if (!auth.authorized) return auth.response;
  const companyId = context.companyId || auth.companyId;

  const { clientId, expertId, date, notes, status } = body;

  if (!clientId || !expertId || !date) {
    return formatResponse(false, null, "Missing required fields: clientId, expertId, date.", 400);
  }
  if (!isValidObjectId(clientId) || !isValidObjectId(expertId)) {
    return formatResponse(false, null, "Invalid clientId or expertId", 400);
  }

  // Verify client and expert belong to the same tenant
  const [client, expert] = await Promise.all([
    prisma.client.findFirst({ where: { id: clientId, companyId }, select: { id: true } }),
    prisma.expert.findFirst({ where: { id: expertId, companyId }, select: { id: true } }),
  ]);

  if (!client || !expert) {
    return formatResponse(false, null, "Client or expert not found in this organization", 404);
  }

  const newAppointment = await prisma.financeAppointment.create({
    data: {
      clientId,
      expertId,
      date: new Date(date),
      notes,
      status: status || "SCHEDULED",
      companyId,
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:finance-appointments:*`);
  } catch (e) { }

  return formatResponse(true, newAppointment, null, 201);
}

export const GET = withApiHandler(handleGetAppointments, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { clientId: "client", expertId: "expert" },
});
export const POST = withApiHandler(handlePostAppointment, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { clientId: "client", expertId: "expert" },
});
