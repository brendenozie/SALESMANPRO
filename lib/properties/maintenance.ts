/**
 * lib/properties/maintenance.ts
 *
 * Repair requests, from the tenant to the person who does the work and back. Managers assign and see all of them;
 * staff without `property.manage` update the ones assigned to them.
 */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { hasAnyPermission, type AuthorizationContext } from "@/lib/rbac";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { afterwards, findTeamMember, leadEvent, seesOwnLeadsOnly } from "./leads";
import { clearPropertyCaches, PropertyError } from "./units";

export const TICKET_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
const STATUS_WORDS: Record<string, string> = { PENDING: "waiting to be started", IN_PROGRESS: "in progress", COMPLETED: "completed", CANCELLED: "cancelled" };

type Actor = { access?: AuthorizationContext; id?: string | null; name?: string | null };
const manages = (actor: Actor) => hasAnyPermission(actor.access, ["property.manage"]);

/** Staff set up to see only their own work get the tickets assigned to them. */
export const visibleTickets = (actor: Actor): Prisma.HostelMaintenanceRequestWhereInput =>
  !manages(actor) && seesOwnLeadsOnly(actor.access) ? { assignedToId: actor.id || "000000000000000000000000" } : {};

export const TICKET_INCLUDE = {
  room: { select: { id: true, roomNumber: true, block: { select: { name: true } } } },
  reporter: { select: { id: true, name: true, email: true, phone: true, image: true, role: true } },
} as const;

/** One shape for the page, the list and every change. */
export function ticketView(t: any) {
  return {
    id: `MNT-${t.id.slice(-5).toUpperCase()}`, dbId: t.id, room: t.room?.roomNumber || "", wing: t.room?.block?.name || "",
    category: t.category, issue: t.description, priority: t.priority, status: t.status, notes: t.notes || "",
    assignedToId: t.assignedToId || null, assignedToName: t.assignedToName || null, activity: t.activity || [],
    reportedBy: { name: t.reporter?.name || "Unknown", avatar: t.reporter?.image || null, role: t.reporter?.role || null, phone: t.reporter?.phone || null },
    createdAt: t.createdAt, resolvedDate: t.resolvedDate || null,
  };
}

export async function listTickets(companyId: string, actor: Actor) {
  const rows = await prisma.hostelMaintenanceRequest.findMany({ where: { room: { block: { companyId } }, ...visibleTickets(actor) }, include: TICKET_INCLUDE, orderBy: { createdAt: "desc" }, take: 200 });
  return rows.map(ticketView);
}

/** People with an account here, who can therefore be told and can update the work. */
export async function assignableStaff(companyId: string) {
  const [caretakers, staff] = await Promise.all([
    prisma.hostelStaff.findMany({ where: { companyId, userId: { not: null } }, select: { userId: true, name: true, role: true }, take: 200 }),
    prisma.staffProfile.findMany({ where: { companyId }, select: { userId: true, jobTitle: true, user: { select: { name: true, email: true } } }, take: 200 }),
  ]);
  const people = new Map<string, { id: string; name: string; job: string }>();
  for (const s of staff) if (s.userId) people.set(s.userId, { id: s.userId, name: s.user?.name || s.user?.email || "Team member", job: s.jobTitle || "Staff" });
  for (const c of caretakers) people.set(c.userId!, { id: c.userId!, name: c.name, job: c.role.charAt(0) + c.role.slice(1).toLowerCase() });
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function changeTicket(company: { id: string; name: string; slug: string | null }, id: string, change: { status?: string; priority?: string; notes?: string; description?: string; category?: string; assignedToId?: string | null }, actor: Actor) {
  const existing = await prisma.hostelMaintenanceRequest.findFirst({ where: { id, room: { block: { companyId: company.id } }, ...visibleTickets(actor) }, include: TICKET_INCLUDE });
  if (!existing) throw new PropertyError("Maintenance ticket not found", 404);
  const manager = manages(actor);
  if (!manager && (!existing.assignedToId || existing.assignedToId !== actor.id)) throw new PropertyError("This ticket is not assigned to you", 403);
  if (!manager && (change.assignedToId !== undefined || change.priority || change.description !== undefined || change.category !== undefined)) throw new PropertyError("Only a manager can change this", 403);
  if (change.status && !(TICKET_STATUSES as readonly string[]).includes(change.status)) throw new PropertyError(`Status must be one of: ${TICKET_STATUSES.join(", ")}`);
  if (change.priority && !(TICKET_PRIORITIES as readonly string[]).includes(change.priority)) throw new PropertyError(`Priority must be one of: ${TICKET_PRIORITIES.join(", ")}`);

  const events = [];
  const data: Prisma.HostelMaintenanceRequestUpdateInput = {};
  const by = actor.name;
  const moved = Boolean(change.status && change.status !== existing.status);
  if (moved) {
    data.status = change.status as any;
    data.resolvedDate = change.status === "COMPLETED" ? new Date() : null;
    events.push(leadEvent("STATUS", `Marked ${STATUS_WORDS[change.status!]}`, { by }));
  }
  if (change.priority) data.priority = change.priority as any;
  if (change.description !== undefined) data.description = String(change.description).slice(0, 4000);
  if (change.category !== undefined) data.category = String(change.category).slice(0, 60);
  if (change.notes !== undefined && change.notes !== (existing.notes || "")) {
    data.notes = String(change.notes).slice(0, 4000) || null;
    if (change.notes) events.push(leadEvent("NOTE", String(change.notes), { by }));
  }
  let assignee: { id: string; name: string } | null = null;
  if (change.assignedToId !== undefined && (change.assignedToId || null) !== (existing.assignedToId || null)) {
    if (change.assignedToId) {
      assignee = (await assignableStaff(company.id)).find((p) => p.id === change.assignedToId) || (await findTeamMember(company.id, change.assignedToId));
      if (!assignee) throw new PropertyError("Staff member not found", 404);
    }
    data.assignedToId = assignee?.id || null;
    data.assignedToName = assignee?.name || null;
    events.push(leadEvent("ASSIGNED", assignee ? `Assigned to ${assignee.name}` : "No longer assigned", { by }));
  }
  if (events.length) data.activity = { push: events as any };
  const updated = await prisma.hostelMaintenanceRequest.update({ where: { id }, data, include: TICKET_INCLUDE });
  await clearPropertyCaches(company.id);

  const where = `unit ${updated.room.roomNumber}`;
  if (assignee) {
    tellPeople(company, updated.id, `assigned-${assignee.id}-${updated.updatedAt.getTime()}`, "A repair was assigned to you", `${updated.category}, ${where}: ${updated.description}`, [assignee.id]);
  }
  // Whoever did the work tells the office by updating it.
  if (moved && !manager) tellPeople(company, updated.id, `status-${updated.updatedAt.getTime()}`, `Repair ${STATUS_WORDS[updated.status]}: ${where}`, `${updated.category}, by ${by || "staff"}`);
  // The tenant hears about the start, the end and a cancellation. Staff who file a ticket themselves do not need telling.
  if (moved && updated.reporter?.id !== actor.id && (updated.reporter?.email || updated.reporter?.phone)) {
    afterwards((async () => {
      const text = `Hello ${updated.reporter.name || "there"}, your repair request for ${where} (${updated.category.toLowerCase()}) is ${STATUS_WORDS[updated.status]}.${updated.status === "IN_PROGRESS" && updated.assignedToName ? ` ${updated.assignedToName} is working on it.` : ""}\n\n${company.name}`;
      const sent = await deliverToCustomer({ companyId: company.id, name: updated.reporter.name, email: updated.reporter.email, phone: updated.reporter.phone, subject: `Repair request: ${STATUS_WORDS[updated.status]}`, text, idempotencyKey: `maintenance:${updated.id}:${updated.updatedAt.getTime()}` });
      await prisma.hostelMaintenanceRequest.update({ where: { id: updated.id }, data: { activity: { push: leadEvent("CUSTOMER_UPDATE", `The tenant was told it is ${STATUS_WORDS[updated.status]}`, { channel: sent.channel, status: sent.status }) as any } } });
    })());
  }
  return updated;
}

/** In-app and email. Admins, unless particular people are named. */
export function tellPeople(company: { id: string; slug: string | null }, id: string, key: string, title: string, message: string, userIds?: string[]) {
  afterwards(NotificationService.publishEvent({
    eventType: "CUSTOMER_MESSAGE", severity: "INFO", scope: "STORE", companyId: company.id, title, message: message.slice(0, 300),
    actionUrl: `/admin/${company.slug || company.id}/property-maintenance-requests`, resourceType: "message", resourceId: id,
    recipientPolicy: userIds ? { type: "SPECIFIC_USERS", userIds } : { type: "COMPANY_ADMINS" }, channels: ["IN_APP", "EMAIL"], idempotencyKey: `maintenance:${id}:${key}`,
  } as any));
}
