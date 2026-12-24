import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  afterwards, findCustomerContact, findLeadCompany, findTeamMember, formatViewingTime, leadEvent, leadKind, LEAD_WORDS, notifyTeam, seesOwnLeadsOnly, tellCustomer, visibleLeads,
} from "@/lib/properties/leads";
import { ShowingStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

/** Which steps a viewing or test drive may take. Moving it to a new time is always Scheduled again. */
const NEXT: Record<ShowingStatus, ShowingStatus[]> = {
  Requested: ["Scheduled", "Canceled"],
  Scheduled: ["Completed", "Canceled", "No_Show"],
  Completed: [],
  Canceled: ["Scheduled"],
  No_Show: ["Scheduled", "Completed"],
};
const AGENT_GAP_MS = 30 * 60 * 1000;
  async function getShowing(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant context is required", 403);
    }

    const { showingId } = context.params || {};
    if (!isValidObjectId(showingId)) {
      return formatResponse(false, null, "Invalid showing ID", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "showings", { showingId, ...visibleLeads(context, "showing") });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

      const showing = await prisma.showing.findFirst({
        where: { id: showingId, companyId, ...visibleLeads(context, "showing") },
      });

      if (!showing) {
        return formatResponse(false, null, "Showing not found", 404);
      }

      try {
        await cacheSet(cacheKey, showing, 60);
      } catch (e) { }

    return formatResponse(true, showing, "Showing fetched successfully", 200);
  }

async function updateShowing(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const { showingId } = context.params || {};
  if (!isValidObjectId(showingId)) return formatResponse(false, null, "Invalid showing ID", 400);

  const existing = await prisma.showing.findFirst({ where: { id: showingId, companyId, ...visibleLeads(context, "showing") } });
  if (!existing) return formatResponse(false, null, "Showing not found", 404);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { propertyId, propertyName, clientId, clientName, clientEmail, clientPhone, agentId, dateTime, status, notes, note } = parsed_body.data as any;

  const company = await findLeadCompany(companyId);
  if (!company) return formatResponse(false, null, "Company not found", 404);
  const managed = leadKind(company);
  const words = LEAD_WORDS[managed || "PROPERTY"];
  const by = context.user?.name || context.user?.email;
  const events: any[] = [];
  const data: Record<string, any> = {};

  if (propertyId) data.propertyId = propertyId;
  if (propertyName) data.propertyName = propertyName;
  if (clientId) data.clientId = clientId;
  if (clientName) data.clientName = clientName;
  if (clientEmail !== undefined) data.clientEmail = clientEmail || null;
  if (clientPhone !== undefined) data.clientPhone = clientPhone || null;
  if (notes !== undefined) data.notes = notes;
  if (note) events.push(leadEvent("NOTE", String(note).slice(0, 2000), { by }));

  let newAgent: { id: string; name: string } | null = null;
  if (agentId && agentId !== existing.agentId) {
    if (seesOwnLeadsOnly(context.authContext)) return formatResponse(false, null, `Only a manager can reassign a ${words.visit}`, 403);
    newAgent = await findTeamMember(companyId, agentId);
    if (!newAgent) return formatResponse(false, null, "Agent not found", 404);
    data.agentId = newAgent.id;
    data.agentName = newAgent.name;
    events.push(leadEvent("ASSIGNED", `Assigned to ${newAgent.name}`, { by }));
  }

  let moved = false;
  if (dateTime) {
    const when = new Date(dateTime);
    if (isNaN(when.getTime())) return formatResponse(false, null, "Invalid dateTime format. Must be a valid date string.", 400);
    moved = when.getTime() !== existing.dateTime.getTime();
    if (moved) {
      data.dateTime = when;
      data.reminderSentAt = null;
    }
  }

  let nextStatus = existing.status as ShowingStatus;
  if (status) {
    if (!Object.values(ShowingStatus).includes(status)) {
      return formatResponse(false, null, `Invalid status. Must be one of: ${Object.values(ShowingStatus).join(", ")}`, 400);
    }
    if (managed && status !== existing.status && !NEXT[existing.status].includes(status)) {
      return formatResponse(false, null, `A ${words.visit} that is ${existing.status} cannot become ${status}`, 409);
    }
    nextStatus = status;
  }
  const statusChanged = nextStatus !== existing.status;
  if (statusChanged) data.status = nextStatus;

  const when: Date = data.dateTime || existing.dateTime;
  const agentNow = data.agentId || existing.agentId;
  if (nextStatus === "Scheduled" && (statusChanged || moved || newAgent)) {
    if (managed && (statusChanged || moved) && when.getTime() <= Date.now()) {
      return formatResponse(false, null, "Choose a date and time in the future", 400);
    }
    const clash = agentNow && await prisma.showing.findFirst({
      where: {
        companyId, agentId: agentNow, status: "Scheduled", id: { not: existing.id },
        dateTime: { gte: new Date(when.getTime() - AGENT_GAP_MS), lte: new Date(when.getTime() + AGENT_GAP_MS) },
      },
      select: { propertyName: true },
    });
    if (clash) return formatResponse(false, null, `The agent already has a ${words.visit} at that time (${clash.propertyName})`, 409);
  }

  const whenText = formatViewingTime(when);
  const shown = nextStatus === "Scheduled" ? "confirmed" : nextStatus.toLowerCase().replace("_", " ");
  if (statusChanged) events.push(leadEvent("STATUS", nextStatus === "Scheduled" ? `Confirmed for ${whenText}` : `Marked ${shown}`, { by }));
  else if (moved) events.push(leadEvent("STATUS", `Moved to ${whenText}`, { by }));
  if (events.length) data.activity = { push: events };
  if (Object.keys(data).length === 0) return formatResponse(false, null, "No fields provided for update", 400);

  const updated = await prisma.showing.update({
    where: { id: existing.id },
    data,
    include: { agent: { select: { id: true, name: true, email: true, phone: true, image: true } } },
  });

  try {
    await cacheDel(`tenant:${companyId}:showings:*`);
    await cacheDel(`admin:showings:*`);
  } catch (e) { }

  if (newAgent) {
    notifyTeam({
      company, model: "showing", id: existing.id, key: `assigned-${newAgent.id}-${when.getTime()}`, agentId: newAgent.id, onlyAgent: true,
      title: `A ${words.visit} was assigned to you`, message: `${updated.propertyName}, ${whenText}, with ${updated.clientName}`,
    });
  } else if (agentNow && (statusChanged || moved) && agentNow !== context.user?.id) {
    notifyTeam({
      company, model: "showing", id: existing.id, key: `${nextStatus}-${when.getTime()}`, agentId: agentNow, onlyAgent: true,
      title: `${words.Visit} ${moved && !statusChanged ? "moved" : shown}`, message: `${updated.propertyName}, ${whenText}, with ${updated.clientName}`,
    });
  }

  if (statusChanged || (moved && nextStatus === "Scheduled")) {
    const text = nextStatus === "Scheduled"
      ? `Your ${words.visitOf} ${updated.propertyName} is confirmed for ${whenText}.${updated.agentName ? ` You will meet ${updated.agentName}.` : ""}`
      : nextStatus === "Canceled" ? `Your ${words.visitOf} ${updated.propertyName} on ${whenText} has been canceled. Contact us to choose another time.`
      : nextStatus === "Completed" ? `Thank you for ${managed === "VEHICLE" ? "test driving" : "viewing"} ${updated.propertyName}. Reply to this message if you have any questions.`
      : nextStatus === "No_Show" ? `We missed you at ${updated.propertyName} on ${whenText}. Contact us to choose another time.` : null;
    if (text) {
      afterwards((async () => {
        const contact = updated.clientEmail || updated.clientPhone
          ? { email: updated.clientEmail, phone: updated.clientPhone }
          : await findCustomerContact(companyId, updated.clientId);
        if (!contact.email && !contact.phone) return;
        await tellCustomer({
          company, model: "showing", id: updated.id, key: `${nextStatus}-${when.getTime()}`, name: updated.clientName, ...contact,
          subject: `${words.Visit} ${shown}: ${updated.propertyName}`, text,
        });
      })());
    }
  }

  return formatResponse(true, updated, "Showing updated successfully", 200);
}

async function deleteShowing(_req: Request, context: HandlerContext) {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Tenant context is required", 403);
            }

            const { showingId } = context.params || {};
            if (!isValidObjectId(showingId)) {
              return formatResponse(false, null, "Invalid showing ID", 400);
            }

            const existing = await prisma.showing.findFirst({
              where: { id: showingId, companyId, ...visibleLeads(context, "showing") },
              select: { id: true },
            });
            if (!existing) {
              return formatResponse(false, null, "Showing not found", 404);
            }

            await prisma.showing.delete({ where: { id: showingId } });

            try {
            await cacheDel(`tenant:${companyId}:showings:*`);
            await cacheDel(`admin:showings:*`);
          } catch (e) { }

          return formatResponse(true, null, "Showing deleted successfully", 200);
        }

        const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
        export const GET = withApiHandler(getShowing, { ...handlerOptions, requiredPermissions: ["property.view", "products.view", "services.view", "customers.view"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
        export const PATCH = withApiHandler(updateShowing, { ...handlerOptions, requiredPermissions: ["property.manage", "services.manage", "customers.edit"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
        export const PUT = withApiHandler(updateShowing, { ...handlerOptions, requiredPermissions: ["property.manage", "services.manage", "customers.edit"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
        export const DELETE = withApiHandler(deleteShowing, { ...handlerOptions, requiredPermissions: ["property.manage", "services.manage", "customers.edit"], companyRecords: { showingId: "showing", propertyId: "marketplaceListings", clientId: ["client", "consumer", "user"] } });
