import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { ShowingStatus } from "@prisma/client";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getAuthSession } from "@/lib/auth";
import { sendTenantWhatsAppNotification } from "@/lib/whatsapp/outbound";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function resolvePublicCompanyId(idOrSlug: string): Promise<string | null> {
  if (isValidObjectId(idOrSlug)) {
    const comp = await prisma.company.findUnique({ where: { id: idOrSlug }, select: { id: true } });
    return comp?.id || null;
  }
  const comp = await prisma.company.findFirst({
    where: { slug: idOrSlug },
    select: { id: true },
  });
  return comp?.id || null;
}

async function getShowings(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

  const cacheKey = buildTenantCacheKey(companyId, "showings", {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const showings = await prisma.showing.findMany({
    where: { companyId },
    include: {
      agent: { select: { id: true, name: true, email: true, phone: true, image: true } },
    },
    orderBy: { dateTime: "asc" },
    take: 200,
  });

  try {
    await cacheSet(cacheKey, showings, 60);
  } catch (e) { }

  return formatResponse(true, showings, "Showings fetched successfully", 200);
}

async function createShowing(req: Request) {
  try {
    const session = await getAuthSession().catch(() => null);
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      companyId: rawCompanyId,
      propertyId,
      propertyName,
      clientId: rawClientId,
      clientName: rawClientName,
      clientPhone: rawClientPhone,
      agentId,
      agentName,
      dateTime,
      status,
      notes,
      consumerId: rawConsumerId,
    } = body;

    const consumerId = rawConsumerId || (session?.user as any)?.id || undefined;
    const clientId = rawClientId || (session?.user as any)?.id || undefined;
    const clientName = rawClientName || session?.user?.name || undefined;

    if (!rawCompanyId || !propertyId || !propertyName || !clientName || !dateTime) {
      return formatResponse(false, null, "Missing required fields", 400);
    }

    const companyId = await resolvePublicCompanyId(rawCompanyId);
    if (!companyId) {
      return formatResponse(false, null, "Company not found", 404);
    }

    if (isNaN(new Date(dateTime).getTime())) {
      return formatResponse(false, null, "Invalid dateTime format. Must be a valid date string.", 400);
    }

    const userRole = String((session?.user as any)?.role || "").toUpperCase();
    const isPrivilegedStaff = Boolean(
      session?.user &&
      (await resolveAuthorizedCompany(session.user, companyId)).authorized &&
      ["SUPER_ADMIN", "ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(userRole),
    );

    const validStatuses: ShowingStatus[] = [
      ShowingStatus.Scheduled,
      ShowingStatus.Completed,
      ShowingStatus.Canceled,
    ];
    if (isPrivilegedStaff && status && !validStatuses.includes(status as ShowingStatus)) {
      return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
    }

    const safeStatus: ShowingStatus =
      isPrivilegedStaff && status ? (status as ShowingStatus) : ShowingStatus.Scheduled;

    let resolvedClientId: string | undefined =
      (consumerId && isValidObjectId(consumerId) ? consumerId : undefined) ||
      (clientId && isValidObjectId(clientId) ? clientId : undefined);

    if (!resolvedClientId) {
      const companyOwner = await prisma.company.findUnique({
        where: { id: companyId },
        select: { userId: true },
      });
      resolvedClientId = companyOwner?.userId ?? undefined;
    }

    if (!resolvedClientId) {
      return formatResponse(false, null, "Could not resolve valid client reference for showing.", 400);
    }

    const requestedTime = new Date(dateTime);
    const windowStart = new Date(requestedTime.getTime() - 30 * 60 * 1000);
    const windowEnd = new Date(requestedTime.getTime() + 30 * 60 * 1000);

    if (agentId && isValidObjectId(agentId)) {
      const existingAgentShowing = await prisma.showing.findFirst({
        where: {
          companyId,
          agentId,
          status: ShowingStatus.Scheduled,
          dateTime: { gte: windowStart, lte: windowEnd },
        },
      });
      if (existingAgentShowing) {
        return formatResponse(
          false,
          null,
          "Agent is already scheduled for another showing within this 30-minute time window.",
          409
        );
      }
    }

    const newShowing = await prisma.showing.create({
      data: {
        companyId,
        propertyId: String(propertyId),
        propertyName: String(propertyName),
        clientId: resolvedClientId,
        clientName: String(clientName),
        agentId: agentId && isValidObjectId(agentId) ? String(agentId) : null,
        agentName: agentName ? String(agentName) : null,
        dateTime: requestedTime,
        status: safeStatus,
        notes: notes ? String(notes) : null,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:showings:*`);
      await cacheDel(`admin:showings:*`);
    } catch (e) { }

    if (rawClientPhone && safeStatus === ShowingStatus.Scheduled) {
      void sendTenantWhatsAppNotification({
        companyId,
        to: String(rawClientPhone),
        text: `Hello ${clientName}, your test drive / viewing for ${propertyName} is confirmed for ${requestedTime.toLocaleString()}.`,
      }).catch(() => {});
    }

    return formatResponse(true, newShowing, "Showing created successfully", 201);
  } catch (error: any) {
    console.error("Error creating showing:", error);
    if (error.code === "P2025") {
      return formatResponse(false, null, "Referenced property, client, or agent not found", 404);
    }
    return formatResponse(false, null, "Failed to create showing", 500);
  }
}

export const GET = withApiHandler(getShowings, {
  requiredPermissions: ["property.view", "products.view", "services.view", "customers.view"],
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
});
export const POST = withApiHandler(createShowing, { requireAuth: false, requireRateLimit: true });
