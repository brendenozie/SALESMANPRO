/**
 * lib/tasks/taskBoard.ts
 *
 * The shared task board: managers hand out work, and each person sees and moves their own.
 */
import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { hasAnyPermission, type AuthorizationContext, type PermissionId } from "@/lib/rbac";

export const MANAGE_TASKS: PermissionId[] = ["staff.view", "staff.edit"];
export const mayManageTasks = (auth?: AuthorizationContext) => Boolean(auth && hasAnyPermission(auth, MANAGE_TASKS));

export const TASK_SELECT = {
  id: true,
  taskName: true,
  description: true,
  dueDate: true,
  dueTime: true,
  icon: true,
  status: true,
  priority: true,
  createdAt: true,
  updatedAt: true,
  createdById: true,
  assignedToId: true,
  assignedTo: { select: { name: true } },
} as const;

export const taskView = ({ assignedTo, ...task }: any, canManage: boolean) => ({ ...task, assignedToName: assignedTo?.name || null, canManage });

/** Everyone who can be given work: active staff, and the people who run the store. */
export async function listTeam(companyId: string): Promise<Array<{ id: string; name: string }>> {
  const [staff, admins] = await Promise.all([
    prisma.staffProfile.findMany({ where: { companyId, employmentStatus: "ACTIVE" }, select: { jobTitle: true, user: { select: { id: true, name: true, email: true } } }, take: 500 }),
    prisma.user.findMany({ where: { companyId, role: "ADMIN", isActive: true }, select: { id: true, name: true, email: true }, take: 50 }),
  ]);
  const team = new Map<string, string>();
  for (const a of admins) team.set(a.id, a.name || a.email || "Administrator");
  for (const s of staff) if (s.user) team.set(s.user.id, `${s.user.name || s.user.email}${s.jobTitle ? `, ${s.jobTitle}` : ""}`);
  return [...team].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

type Task = { id: string; taskName: string; companyId: string; status: string; assignedToId: string | null; createdById: string };

/** Tells a person about work they were given, and the manager when it moves. Never the one who made the change. */
export function announceTask(before: Task | null, after: Task, actor: { id: string; name?: string | null }) {
  const send = (userId: string, eventType: "TASK_ASSIGNED" | "TASK_UPDATED", title: string, message: string, key: string) =>
    NotificationService.publishEvent({
      eventType,
      severity: "INFO",
      companyId: after.companyId,
      title,
      message,
      actionUrl: "/admin/tasks",
      resourceType: "staff",
      resourceId: after.id,
      recipientPolicy: { type: "SPECIFIC_USERS", userIds: [userId] },
      channels: ["IN_APP"],
      idempotencyKey: key,
    }).catch((err) => console.warn("[TASK_NOTICE]", after.id, err?.message));

  const now = Date.now();
  if (after.assignedToId && after.assignedToId !== before?.assignedToId && after.assignedToId !== actor.id) {
    void send(after.assignedToId, "TASK_ASSIGNED", "New task for you", after.taskName, `task-${after.id}-assigned-${after.assignedToId}-${now}`);
  }
  if (before && before.status !== after.status && after.createdById !== actor.id) {
    const state = after.status === "COMPLETED" ? "finished" : after.status === "IN_PROGRESS" ? "started" : after.status === "CANCELED" ? "cancelled" : "reopened";
    void send(after.createdById, "TASK_UPDATED", `Task ${state}: ${after.taskName}`, `${actor.name || "A team member"} ${state} it.`, `task-${after.id}-${after.status}-${now}`);
  }
}
