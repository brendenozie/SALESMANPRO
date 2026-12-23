import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { InquiryStatus } from "@prisma/client";
import { findLeadCompany, findTeamMember, leadEvent, notifyTeam, seesOwnLeadsOnly, visibleLeads } from "@/lib/properties/leads";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateSchema = z.object({
  status: z.enum(["New", "Read", "Responded", "Archived"]).optional(),
  assignedToAgentId: z.string().max(60).optional().nullable(),
  note: z.string().trim().max(2000).optional(),
  message: z.string().max(10_000).optional(),
  clientPhone: z.string().max(40).optional().nullable(),
  clientEmail: z.string().max(254).optional(),
  clientName: z.string().max(150).optional(),
}).passthrough();

async function findInquiry(context: HandlerContext) {
  const inquiryId = (await context.params)?.inquiryId;
  if (!context.companyId || !isValidObjectId(inquiryId)) return null;
  return prisma.inquiry.findFirst({
    where: { id: inquiryId, companyId: context.companyId, ...visibleLeads(context, "inquiry") },
    include: { company: { select: { id: true, name: true, slug: true, logoUrl: true } } },
  });
}

async function clearCache(companyId: string) {
  try {
    await cacheDel(`tenant:${companyId}:inquiries:*`);
    await cacheDel(`admin:inquiries:*`);
  } catch (e) { }
}

async function handleGetInquiry(_req: Request, context: HandlerContext) {
  const inquiry = await findInquiry(context);
  if (!inquiry) return formatResponse(false, null, "Inquiry not found", 404);
  return formatResponse(true, inquiry, "Inquiry fetched successfully", 200);
}

async function handleUpdateInquiry(req: Request, context: HandlerContext) {
  const existing = await findInquiry(context);
  if (!existing) return formatResponse(false, null, "Inquiry not found", 404);

  const parsed_body = await parseJsonBody(req, updateSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { status, assignedToAgentId, note, message, clientPhone, clientEmail, clientName } = parsed_body.data;
  const by = context.user?.name || context.user?.email;
  const events: any[] = [];
  const data: any = {};

  if (status && status !== existing.status) {
    data.status = status as InquiryStatus;
    events.push(leadEvent("STATUS", `Marked ${status}`, { by }));
  }
  let agent: { id: string; name: string } | null = null;
  if (assignedToAgentId !== undefined && (assignedToAgentId || null) !== (existing.assignedToAgentId || null)) {
    if (seesOwnLeadsOnly(context.authContext)) return formatResponse(false, null, "Only a manager can reassign an inquiry", 403);
    agent = assignedToAgentId ? await findTeamMember(existing.companyId, assignedToAgentId) : null;
    if (assignedToAgentId && !agent) return formatResponse(false, null, "Agent not found", 404);
    data.assignedToAgentId = agent?.id ?? null;
    data.assignedToAgentName = agent?.name ?? null;
    events.push(leadEvent("ASSIGNED", agent ? `Assigned to ${agent.name}` : "Unassigned", { by }));
  }
  if (note) events.push(leadEvent("NOTE", note, { by }));
  if (message !== undefined) data.message = message;
  if (clientPhone !== undefined) data.clientPhone = clientPhone;
  if (clientEmail !== undefined) data.clientEmail = clientEmail;
  if (clientName !== undefined) data.clientName = clientName;
  if (events.length) data.activity = { push: events };

  const updated = await prisma.inquiry.update({ where: { id: existing.id }, data });
  await clearCache(existing.companyId);

  if (agent) {
    const company = await findLeadCompany(existing.companyId);
    if (company) {
      notifyTeam({
        company, model: "inquiry", id: existing.id, key: `assigned-${agent.id}`, agentId: agent.id, onlyAgent: true,
        title: "An inquiry was assigned to you",
        message: `${existing.clientName}${existing.propertyName ? ` - ${existing.propertyName}` : ""}: ${existing.message}`,
      });
    }
  }
  return formatResponse(true, updated, "Inquiry updated successfully", 200);
}

async function handleDeleteInquiry(_req: Request, context: HandlerContext) {
  const existing = await findInquiry(context);
  if (!existing) return formatResponse(false, null, "Inquiry not found", 404);
  if (seesOwnLeadsOnly(context.authContext)) return formatResponse(false, null, "Archive the inquiry instead of deleting it", 403);
  await prisma.inquiry.delete({ where: { id: existing.id } });
  await clearCache(existing.companyId);
  return formatResponse(true, null, "Inquiry deleted successfully", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view" as const] };
export const GET = withApiHandler(handleGetInquiry, handlerOptions);
export const PATCH = withApiHandler(handleUpdateInquiry, handlerOptions);
export const PUT = withApiHandler(handleUpdateInquiry, handlerOptions);
export const DELETE = withApiHandler(handleDeleteInquiry, handlerOptions);
