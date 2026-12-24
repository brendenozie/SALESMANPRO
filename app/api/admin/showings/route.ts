import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { ShowingStatus } from "@prisma/client";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getAuthSession } from "@/lib/auth";
import { sendTenantWhatsAppNotification } from "@/lib/whatsapp/outbound";
import {
  afterwards, findCustomerContact, findLeadCompany, findListingAgent, findTeamMember, formatViewingTime, leadKind, LEAD_WORDS, notifyTeam, resolveLeadListing, tellCustomer, visibleLeads,
} from "@/lib/properties/leads";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getShowings(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

  const own = visibleLeads(context, "showing");
  const cacheKey = buildTenantCacheKey(companyId, "showings", own);
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const showings = await prisma.showing.findMany({
    where: { companyId, ...own },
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
      clientEmail: rawClientEmail,
      clientPhone: rawClientPhone,
      agentId,
      dateTime,
      website,
      status,
      notes,
      consumerId: rawConsumerId,
    } = body;

    // Only a bot fills in the hidden field. Answer as if it worked.
    if (website) return formatResponse(true, null, "Showing created successfully", 201);

    const clientName = rawClientName || session?.user?.name || undefined;
    if (!rawCompanyId || !propertyId || !clientName || !dateTime) {
      return formatResponse(false, null, "Missing required fields", 400);
    }

    const company = await findLeadCompany(rawCompanyId);
    if (!company) {
      return formatResponse(false, null, "Company not found", 404);
    }
    const companyId = company.id;
    const managed = leadKind(company);
    const words = LEAD_WORDS[managed || "PROPERTY"];

    if (isNaN(new Date(dateTime).getTime())) {
      return formatResponse(false, null, "Invalid dateTime format. Must be a valid date string.", 400);
    }

    const userRole = String((session?.user as any)?.role || "").toUpperCase();
    const isPrivilegedStaff = Boolean(
      session?.user &&
      (await resolveAuthorizedCompany(session.user, companyId)).authorized &&
      ["SUPER_ADMIN", "ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(userRole),
    );

    const validStatuses = Object.values(ShowingStatus);
    if (isPrivilegedStaff && status && !validStatuses.includes(status as ShowingStatus)) {
      return formatResponse(false, null, `Invalid status. Must be one of: ${validStatuses.join(", ")}`, 400);
    }

    const { listing, problem } = await resolveLeadListing(company, propertyId, "VISIT");
    if (problem && !isPrivilegedStaff) return formatResponse(false, null, problem.message, problem.status);
    const viewedName = listing?.name || propertyName;
    if (!isValidObjectId(propertyId) || !viewedName) {
      return formatResponse(false, null, "Missing required fields", 400);
    }

    // On a property or dealership website a visitor asks and the business confirms. Other verticals book directly.
    const asksOnly = Boolean(managed) && !isPrivilegedStaff;
    const safeStatus: ShowingStatus = isPrivilegedStaff && status
      ? (status as ShowingStatus)
      : asksOnly ? ShowingStatus.Requested : ShowingStatus.Scheduled;

    // Visitors do not choose whose account a viewing lands in. A guest's has none: it is not the owner's.
    const sessionUserId = (session?.user as any)?.id as string | undefined;
    const chosenClient = isPrivilegedStaff ? [rawConsumerId, rawClientId].find((id) => isValidObjectId(id)) : sessionUserId;
    const contact = {
      email: String(rawClientEmail || (isPrivilegedStaff ? "" : session?.user?.email) || "").trim().slice(0, 254) || null,
      phone: String(rawClientPhone || "").trim().slice(0, 40) || null,
    };
    if (isPrivilegedStaff && !contact.email && !contact.phone) Object.assign(contact, await findCustomerContact(companyId, chosenClient));

    const agent = isPrivilegedStaff && agentId
      ? await findTeamMember(companyId, agentId)
      : (await findListingAgent(companyId, listing)) || (managed ? null : await findTeamMember(companyId, agentId));
    if (isPrivilegedStaff && agentId && !agent) return formatResponse(false, null, "Agent not found", 404);

    const requestedTime = new Date(dateTime);
    if (asksOnly && requestedTime.getTime() <= Date.now()) {
      return formatResponse(false, null, "Choose a date and time in the future", 400);
    }
    if (asksOnly) {
      const repeat = await prisma.showing.findFirst({
        where: {
          companyId, propertyId, dateTime: requestedTime, status: { in: ["Requested", "Scheduled"] },
          OR: [...(contact.email ? [{ clientEmail: contact.email }] : []), ...(contact.phone ? [{ clientPhone: contact.phone }] : [])],
        },
        select: { id: true, status: true },
      });
      if (repeat) return formatResponse(true, repeat, "We already have this request", 200);
    }
    const windowStart = new Date(requestedTime.getTime() - 30 * 60 * 1000);
    const windowEnd = new Date(requestedTime.getTime() + 30 * 60 * 1000);

    if (agent && safeStatus === ShowingStatus.Scheduled) {
      const existingAgentShowing = await prisma.showing.findFirst({
        where: {
          companyId,
          agentId: agent.id,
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
        propertyName: String(viewedName),
        clientId: chosenClient || null,
        clientName: String(clientName).slice(0, 150),
        clientEmail: contact.email,
        clientPhone: contact.phone,
        agentId: agent?.id ?? null,
        agentName: agent?.name ?? null,
        dateTime: requestedTime,
        status: safeStatus,
        notes: notes ? String(notes).slice(0, 4000) : null,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:showings:*`);
      await cacheDel(`admin:showings:*`);
    } catch (e) { }

    const when = formatViewingTime(requestedTime);
    if (!isPrivilegedStaff) {
      notifyTeam({
        company, model: "showing", id: newShowing.id, key: "new", agentId: agent?.id,
        title: `${asksOnly ? `${words.Visit} requested by` : "New appointment with"} ${clientName}`,
        message: `${viewedName}, ${when}`,
      });
    } else if (agent) {
      notifyTeam({
        company, model: "showing", id: newShowing.id, key: `assigned-${agent.id}`, agentId: agent.id, onlyAgent: true,
        title: `A ${words.visit} was assigned to you`, message: `${viewedName}, ${when}, with ${clientName}`,
      });
    }
    if (managed && (contact.email || contact.phone) && ["Requested", "Scheduled"].includes(safeStatus)) {
      afterwards(tellCustomer({
        company, model: "showing", id: newShowing.id, key: safeStatus, name: String(clientName), ...contact,
        subject: `${asksOnly ? `${words.Visit} request received` : `${words.Visit} confirmed`}: ${viewedName}`,
        text: asksOnly
          ? `We have received your request to ${managed === "VEHICLE" ? "test drive" : "view"} ${viewedName} on ${when}. We will confirm the time shortly.`
          : `Your ${words.visitOf} ${viewedName} on ${when} is confirmed.`,
      }));
    } else if (!managed && rawClientPhone && safeStatus === ShowingStatus.Scheduled) {
      void sendTenantWhatsAppNotification({
        companyId,
        to: String(rawClientPhone),
        text: `Hello ${clientName}, your test drive / viewing for ${viewedName} is confirmed for ${requestedTime.toLocaleString()}.`,
      }).catch(() => {});
    }

    return formatResponse(true, managed === "VEHICLE" && !isPrivilegedStaff ? { id: newShowing.id, status: newShowing.status, dateTime: newShowing.dateTime, propertyName: viewedName } : newShowing, "Showing created successfully", 201);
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
