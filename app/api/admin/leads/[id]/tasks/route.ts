/**
 * app/api/admin/leads/[id]/tasks/route.ts
 *
 * Tenant-isolated Lead Tasks & Follow-up Reminders API.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { CrmScope, isSuperAdminRole } from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";

const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(200),
  description: z.string().trim().optional().nullable(),
  type: z.enum(["FOLLOW_UP", "CALL", "MEETING", "DEMO", "EMAIL_FOLLOW_UP", "ONBOARDING"]).optional().default("FOLLOW_UP"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional().default("MEDIUM"),
  dueAt: z.string().optional().nullable(),
  assignedToUserId: objectIdSchema.optional().nullable(),
});

const patchTaskSchema = z.object({
  taskId: objectIdSchema,
  status: z.enum(["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
});

async function verifyLeadAccess(leadId: string, context: any) {
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) return { error: formatResponse(false, null, "Lead not found", 404) };
  const isSuperAdmin = isSuperAdminRole(context.user?.role);
  if (lead.crmScope === "PLATFORM" && !isSuperAdmin) {
    return { error: formatResponse(false, null, "Forbidden", 403) };
  }
  if (lead.companyId !== context.companyId && !isSuperAdmin) {
    return { error: formatResponse(false, null, "Forbidden", 403) };
  }
  return { lead };
}

export const GET = withApiHandler(
  async (_req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Invalid Lead ID", 400);
    const access = await verifyLeadAccess(id, context);
    if (access.error) return access.error;

    const tasks = await prisma.leadTask.findMany({
      where: { leadId: id },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    });
    return formatResponse(true, tasks, "Tasks retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"], companyRecords: { id: "lead", taskId: "leadTask", assignedToUserId: "user", leadId: "lead" } }
);

export const POST = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Invalid Lead ID", 400);
    const access = await verifyLeadAccess(id, context);
    if (access.error) return access.error;
    const lead = access.lead!;

    const parsed = await parseJsonBody(req, createTaskSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    const crmScope = (lead.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;

    const task = await prisma.leadTask.create({
      data: {
        companyId: lead.companyId,
        leadId: lead.id,
        crmScope,
        title: body.title,
        description: body.description || null,
        type: body.type,
        priority: body.priority,
        dueAt: body.dueAt ? new Date(body.dueAt) : null,
        assignedToUserId: body.assignedToUserId || context.user?.id || null,
        createdByUserId: context.user?.id || null,
      },
    });

    if (body.dueAt) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { nextFollowUpAt: new Date(body.dueAt), lastActivityAt: new Date() },
      });
    }

    await LeadService.logActivity({
      companyId: lead.companyId,
      leadId: lead.id,
      crmScope,
      type: "TASK_CREATED",
      title: `Task Scheduled: ${body.title}`,
      description: body.description || undefined,
      channel: "INTERNAL",
      actorUserId: context.user?.id,
    });

    return formatResponse(true, task, "Task created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "lead", taskId: "leadTask", assignedToUserId: "user", leadId: "lead" } }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Invalid Lead ID", 400);
    const access = await verifyLeadAccess(id, context);
    if (access.error) return access.error;
    const lead = access.lead!;

    const parsed = await parseJsonBody(req, patchTaskSchema);
    if (!parsed.success) return parsed.response;
    const { taskId, status } = parsed.data;
    const crmScope = (lead.crmScope === "PLATFORM" ? "PLATFORM" : "STORE") as CrmScope;

    const task = await prisma.leadTask.update({
      where: { id: taskId },
      data: {
        status,
        completedAt: status === "COMPLETED" ? new Date() : null,
      },
    });

    if (status === "COMPLETED") {
      await LeadService.logActivity({
        companyId: lead.companyId,
        leadId: lead.id,
        crmScope,
        type: "TASK_COMPLETED",
        title: `Completed Task: ${task.title}`,
        channel: "INTERNAL",
        actorUserId: context.user?.id,
      });
    }

    return formatResponse(true, task, "Task updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "lead", taskId: "leadTask", assignedToUserId: "user", leadId: "lead" } }
);
