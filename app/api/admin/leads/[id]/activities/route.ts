/**
 * app/api/admin/leads/[id]/activities/route.ts
 *
 * Log internal notes, phone calls, meetings, demos, and manual replies on a lead timeline.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { CrmScope, isSuperAdminRole } from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";
import { CrmAutomationService } from "@/lib/crm/automationService";

const activitySchema = z.object({
  type: z.enum([
    "NOTE_ADDED",
    "CALL_LOGGED",
    "DEMO_REQUESTED",
    "EMAIL_REPLIED",
    "MEETING_LOGGED",
  ]),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().optional(),
  channel: z.enum(["INTERNAL", "PHONE", "EMAIL", "WHATSAPP", "SMS"]).optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid Lead ID", 400);
    }

    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) return formatResponse(false, null, "Lead not found", 404);

    const isSuperAdmin = isSuperAdminRole(context.user?.role);
    if (lead.crmScope === "PLATFORM" && !isSuperAdmin) {
      return formatResponse(false, null, "Forbidden", 403);
    }
    if (lead.companyId !== context.companyId && !isSuperAdmin) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const parsed = await parseJsonBody(req, activitySchema);
    if (!parsed.success) return parsed.response;
    const { type, title, description, channel } = parsed.data;
    const crmScope = (lead.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;

    if (type === "EMAIL_REPLIED") {
      await CrmAutomationService.handleReplyReceived({
        leadId: lead.id,
        channel: (channel === "WHATSAPP" || channel === "SMS" ? channel : "EMAIL"),
        snippet: description || title,
      });
      return formatResponse(true, { logged: true, pausedAutomation: true }, "Reply recorded and sequences paused", 201);
    }

    const activity = await LeadService.logActivity({
      companyId: lead.companyId,
      leadId: lead.id,
      crmScope,
      type,
      title,
      description,
      channel: channel || (type === "CALL_LOGGED" ? "PHONE" : "INTERNAL"),
      actorUserId: context.user?.id,
      actorName: context.user?.name || undefined,
    });

    if (type === "DEMO_REQUESTED") {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { stage: "demo_requested" },
      });
    }

    await LeadService.recalculateAndSaveScore(lead.id);
    return formatResponse(true, activity, "Activity logged", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "lead", leadId: "lead" } }
);
