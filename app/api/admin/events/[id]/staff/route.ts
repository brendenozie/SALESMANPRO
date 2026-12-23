import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { hasAnyPermission } from "@/lib/rbac";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { operatorName } from "@/lib/events/checkIn";
import { assignStaff, listEventWork, reportIssue, updateEventTask } from "@/lib/events/eventStaff";

async function loadEvent(context: any) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) return null;
  return prisma.event.findFirst({
    where: { id, companyId: context.companyId },
    select: { id: true, title: true, startDateTime: true },
  });
}

const canManage = (context: any) => hasAnyPermission(context.authContext, ["services.manage"]);

/** Managers see the whole team and every problem. Other staff see their own work. */
async function getWork(_request: Request, context: any) {
  const event = await loadEvent(context);
  if (!event) return formatResponse(false, null, "Event not found", 404);
  const manager = canManage(context);
  const work = await listEventWork(context.companyId, event.id, manager ? undefined : context.user.id);
  const staff = manager
    ? (
        await prisma.staffProfile.findMany({
          where: { companyId: context.companyId, employmentStatus: "ACTIVE", userId: { not: null } },
          select: { userId: true, jobTitle: true, user: { select: { name: true } } },
          take: 300,
        })
      ).map((s) => ({ userId: s.userId, name: s.user?.name || "Staff", jobTitle: s.jobTitle }))
    : [];
  return formatResponse(true, { ...work, staff, canManage: manager });
}

const createSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("ASSIGNMENT"),
    userId: z.string().refine(isValidObjectId),
    duty: z.string().trim().min(1).max(120),
    instructions: z.string().trim().max(1000).optional(),
    time: z.string().trim().max(20).optional(),
  }),
  z.object({
    kind: z.literal("ISSUE"),
    title: z.string().trim().min(1).max(120),
    details: z.string().trim().max(1000).optional(),
    urgent: z.boolean().optional(),
  }),
]);

async function createWork(request: Request, context: any) {
  const event = await loadEvent(context);
  if (!event) return formatResponse(false, null, "Event not found", 404);
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Please fill in the required fields.", 400);
  const base = { companyId: context.companyId, event, byUserId: context.user.id };

  if (parsed.data.kind === "ISSUE") {
    const { title, details, urgent } = parsed.data;
    return formatResponse(true, await reportIssue({ ...base, byName: operatorName(context.user), title, details, urgent }), "Reported", 201);
  }
  if (!canManage(context)) return formatResponse(false, null, "Assigning staff needs the manage permission", 403);
  const { userId, duty, instructions, time } = parsed.data;
  const task = await assignStaff({ ...base, userId, duty, instructions, time });
  return task ? formatResponse(true, task, "Assigned", 201) : formatResponse(false, null, "Staff member not found in your store", 404);
}

const updateSchema = z.object({
  taskId: z.string().refine(isValidObjectId),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELED"]),
});

async function updateWork(request: Request, context: any) {
  const event = await loadEvent(context);
  if (!event) return formatResponse(false, null, "Event not found", 404);
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Invalid request", 400);
  const result = await updateEventTask({
    companyId: context.companyId, eventId: event.id, eventTitle: event.title, byUserId: context.user.id,
    byName: operatorName(context.user), canManage: canManage(context), ...parsed.data,
  });
  return result.ok ? formatResponse(true, result.task) : formatResponse(false, null, result.message, result.status);
}

export const GET = withApiHandler(getWork, {
  requireAuth: true, requireTenant: true, requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "event" },
});
export const POST = withApiHandler(createWork, {
  requireAuth: true, requireTenant: true, requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "event" },
});
export const PATCH = withApiHandler(updateWork, {
  requireAuth: true, requireTenant: true, requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "event" },
});
