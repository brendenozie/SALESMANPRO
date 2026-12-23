/**
 * lib/events/eventStaff.ts
 *
 * Work at an event, kept on the shared `Task` model so it also appears on the store's task board.
 * ASSIGNMENT is given to a staff member by a manager; ISSUE is reported by staff for a manager.
 */
import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { notifyEventAdmins } from "@/lib/events/ticketNotifier";

const TASK = {
  id: true, kind: true, taskName: true, description: true, dueTime: true, status: true, priority: true,
  assignedToId: true, createdById: true, createdAt: true, updatedAt: true,
  assignedTo: { select: { name: true } },
  createdBy: { select: { name: true } },
} as const;

export async function listEventWork(companyId: string, eventId: string, onlyUserId?: string) {
  const tasks = await prisma.task.findMany({
    where: {
      companyId,
      eventId,
      ...(onlyUserId ? { OR: [{ assignedToId: onlyUserId }, { createdById: onlyUserId }] } : {}),
    },
    select: TASK,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return {
    assignments: tasks.filter((t) => t.kind === "ASSIGNMENT"),
    issues: tasks.filter((t) => t.kind === "ISSUE"),
  };
}

async function tellUser(companyId: string, userId: string, eventId: string, title: string, message: string, key: string, eventType: "EVENT_STAFF_ASSIGNED" | "EVENT_TASK_UPDATED") {
  await NotificationService.publishEvent({
    companyId,
    eventType,
    severity: "INFO",
    title,
    message,
    actionUrl: `/admin/manage-check-in?eventId=${eventId}`,
    resourceType: "event",
    resourceId: eventId,
    recipientPolicy: { type: "SPECIFIC_USERS", userIds: [userId] },
    channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
    idempotencyKey: key,
  }).catch((err) => console.warn("[eventStaff]", err?.message || err));
}

export async function assignStaff(input: {
  companyId: string; event: { id: string; title: string; startDateTime: Date }; byUserId: string;
  userId: string; duty: string; instructions?: string; time?: string;
}) {
  const staff = await prisma.staffProfile.findFirst({
    where: { companyId: input.companyId, userId: input.userId, employmentStatus: "ACTIVE" },
    select: { id: true },
  });
  if (!staff) return null;
  const task = await prisma.task.create({
    data: {
      kind: "ASSIGNMENT",
      taskName: input.duty,
      description: input.instructions || null,
      dueDate: input.event.startDateTime,
      dueTime: input.time || "",
      companyId: input.companyId,
      eventId: input.event.id,
      assignedToId: input.userId,
      createdById: input.byUserId,
    },
    select: TASK,
  });
  await tellUser(
    input.companyId, input.userId, input.event.id, `You are assigned to ${input.event.title}`,
    `${input.duty}${input.time ? ` at ${input.time}` : ""}${input.instructions ? `. ${input.instructions}` : ""}`,
    `event-assignment-${task.id}`, "EVENT_STAFF_ASSIGNED",
  );
  return task;
}

export async function reportIssue(input: {
  companyId: string; event: { id: string; title: string; startDateTime: Date }; byUserId: string; byName: string;
  title: string; details?: string; urgent?: boolean;
}) {
  const task = await prisma.task.create({
    data: {
      kind: "ISSUE",
      taskName: input.title,
      description: input.details || null,
      dueDate: input.event.startDateTime,
      dueTime: "",
      priority: input.urgent ? "HIGH" : "MEDIUM",
      companyId: input.companyId,
      eventId: input.event.id,
      createdById: input.byUserId,
    },
    select: TASK,
  });
  await notifyEventAdmins({
    companyId: input.companyId,
    eventType: "EVENT_ISSUE_REPORTED",
    severity: input.urgent ? "CRITICAL" : "WARNING",
    title: `${input.urgent ? "Urgent: " : ""}${input.title} (${input.event.title})`,
    message: `Reported by ${input.byName}${input.details ? `: ${input.details}` : ""}`,
    page: "manage-events",
    query: `eventId=${input.event.id}`,
    resourceId: input.event.id,
    key: `event-issue-${task.id}`,
    excludeUserId: input.byUserId,
  });
  return task;
}

/** Tells the other side when work is done: the manager about an assignment, the reporter about a problem. */
export async function updateEventTask(input: {
  companyId: string; eventId: string; eventTitle: string; taskId: string; byUserId: string; byName: string; canManage: boolean;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELED";
}): Promise<{ ok: true; task: any } | { ok: false; status: number; message: string }> {
  const task = await prisma.task.findFirst({ where: { id: input.taskId, companyId: input.companyId, eventId: input.eventId }, select: TASK });
  if (!task) return { ok: false, status: 404, message: "Not found" };
  const own = task.kind === "ASSIGNMENT" && task.assignedToId === input.byUserId && input.status !== "CANCELED";
  if (!input.canManage && !own) return { ok: false, status: 403, message: "Only a manager or the person assigned can change this." };
  if (task.status === input.status) return { ok: true, task };

  const updated = await prisma.task.update({ where: { id: task.id }, data: { status: input.status }, select: TASK });
  const words = { PENDING: "reopened", IN_PROGRESS: "started", COMPLETED: "completed", CANCELED: "cancelled" }[input.status];
  const key = `event-task-${task.id}-${input.status}-${updated.updatedAt?.getTime()}`;
  const title = `${task.taskName}: ${words}`;
  const message = `${input.eventTitle}. By ${input.byName}.`;
  const other = task.kind === "ISSUE" || input.byUserId !== task.assignedToId ? (task.kind === "ISSUE" ? task.createdById : task.assignedToId) : null;
  if (other && other !== input.byUserId) {
    await tellUser(input.companyId, other, input.eventId, title, message, key, "EVENT_TASK_UPDATED");
  } else if (task.kind === "ASSIGNMENT" && input.byUserId === task.assignedToId) {
    await notifyEventAdmins({
      companyId: input.companyId, eventType: "EVENT_TASK_UPDATED", title, message, page: "manage-events",
      query: `eventId=${input.eventId}`, resourceId: input.eventId, key, quiet: true, excludeUserId: input.byUserId,
    });
  }
  return { ok: true, task: updated };
}
