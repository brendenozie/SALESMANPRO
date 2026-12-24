import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ownsRecords } from "@/lib/auth/tenantRecords";
import { announceTask, listTeam, MANAGE_TASKS, mayManageTasks, taskView, TASK_SELECT } from "@/lib/tasks/taskBoard";

const VALID_STATUSES = new Set(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELED"]);
const VALID_PRIORITIES = new Set(["LOW", "MEDIUM", "HIGH"]);

function normalizeTaskStatus(input?: string): "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELED" {
  const upper = (input || "PENDING").toUpperCase();
  if (upper === "ONGOING") return "IN_PROGRESS";
  if (upper === "CANCELLED") return "CANCELED";
  if (VALID_STATUSES.has(upper)) return upper as any;
  return "PENDING";
}

function normalizeTaskPriority(input?: string): "LOW" | "MEDIUM" | "HIGH" {
  const upper = (input || "MEDIUM").toUpperCase();
  if (VALID_PRIORITIES.has(upper)) return upper as any;
  return "MEDIUM";
}

export const GET = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const { searchParams } = new URL(req.url);
    const manages = mayManageTasks(context.authContext);
    if (searchParams.get("team") === "1") return formatResponse(true, manages ? await listTeam(companyId) : [], "Team fetched", 200);
    const statusParam = searchParams.get("status");
    // Staff see the work they were given. Managers see the whole board.
    const where: any = { companyId, ...(manages ? {} : { assignedToId: context.user?.id }) };
    if (statusParam) {
      where.status = normalizeTaskStatus(statusParam);
    }

    const tasks = await prisma.task.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: 200,
      select: { ...TASK_SELECT, companyId: true },
    });

    return formatResponse(true, tasks.map((t) => taskView(t, manages)), "Tasks fetched", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["dashboard.view"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    const userId = context.user?.id;
    if (!companyId || !userId) {
      return formatResponse(false, null, "Authorized companyId and user required", 403);
    }

    const body = await req.json().catch(() => ({}));
    const taskName = String(body?.taskName || "").trim();
    if (!taskName) {
      return formatResponse(false, null, "taskName is required", 400);
    }

    const dueDate = body?.dueDate ? new Date(body.dueDate) : null;
    const dueTime = String(body?.dueTime || "09:00").trim();
    const description = body?.description ? String(body.description).trim() : null;
    const status = normalizeTaskStatus(body?.status);
    const priority = normalizeTaskPriority(body?.priority);

    const assignedToId = body?.assignedToId ? String(body.assignedToId) : null;
    if (assignedToId && !(await ownsRecords(companyId, "user", assignedToId))) {
      return formatResponse(false, null, "Choose someone from your team.", 400);
    }

    const created = await prisma.task.create({
      data: {
        taskName,
        description,
        dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
        dueTime,
        status,
        priority,
        companyId,
        createdById: userId,
        assignedToId,
      },
      select: { ...TASK_SELECT, companyId: true },
    });

    announceTask(null, created, { id: userId, name: context.user?.name });
    return formatResponse(true, taskView(created, true), "Task created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: MANAGE_TASKS }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return formatResponse(false, null, "Valid task id is required", 400);
    }

    const manages = mayManageTasks(context.authContext);
    const existing = await prisma.task.findFirst({
      where: { id, companyId, ...(manages ? {} : { assignedToId: context.user?.id }) },
    });
    if (!existing) {
      return formatResponse(false, null, "Task not found", 404);
    }

    const data: any = {};
    if (body?.status !== undefined) data.status = normalizeTaskStatus(body.status);
    if (!manages && Object.keys(body).some((key) => !["id", "status", "companyId"].includes(key))) {
      return formatResponse(false, null, "You can move your tasks. Ask a manager to change anything else.", 403);
    }
    if (body?.assignedToId !== undefined) {
      data.assignedToId = body.assignedToId ? String(body.assignedToId) : null;
      if (data.assignedToId && !(await ownsRecords(companyId, "user", data.assignedToId))) {
        return formatResponse(false, null, "Choose someone from your team.", 400);
      }
    }
    if (body?.taskName !== undefined) data.taskName = String(body.taskName).trim();
    if (body?.description !== undefined) data.description = body.description ? String(body.description).trim() : null;
    if (body?.dueTime !== undefined) data.dueTime = String(body.dueTime).trim();
    if (body?.dueDate !== undefined) {
      const parsed = body.dueDate ? new Date(body.dueDate) : null;
      data.dueDate = parsed && !isNaN(parsed.getTime()) ? parsed : null;
    }
    if (body?.priority !== undefined) data.priority = normalizeTaskPriority(body.priority);

    const updated = await prisma.task.update({
      where: { id },
      data,
      select: { ...TASK_SELECT, companyId: true },
    });

    announceTask(existing, updated, { id: context.user!.id, name: context.user?.name });
    return formatResponse(true, taskView(updated, manages), "Task updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["dashboard.view"] }
);

export const DELETE = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return formatResponse(false, null, "Valid task id is required", 400);
    }

    const existing = await prisma.task.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Task not found", 404);
    }

    await prisma.task.delete({ where: { id } });
    return formatResponse(true, { id }, "Task deleted", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: MANAGE_TASKS }
);
