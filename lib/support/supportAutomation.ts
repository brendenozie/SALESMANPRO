/**
 * lib/support/supportAutomation.ts
 *
 * Automated SLA monitoring, breach escalation, and stale-ticket auto-closure.
 * Safe to invoke from cron jobs or Super Admin manual sweep.
 */

import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { isUnset } from "@/lib/isUnset";

export interface SupportAutomationSummary {
  warningsSent: number;
  breachesEscalated: number;
  ticketsAutoClosed: number;
  ranAt: string;
}

export async function runSupportAutomationSweep(opts?: {
  warningWindowMinutes?: number;
  autoCloseAfterHours?: number;
}): Promise<SupportAutomationSummary> {
  const now = new Date();
  const warningWindowMs = (opts?.warningWindowMinutes ?? 60) * 60_000;
  const autoCloseMs = (opts?.autoCloseAfterHours ?? 72) * 3600_000;

  let warningsSent = 0;
  let breachesEscalated = 0;
  let ticketsAutoClosed = 0;

  // 1. SLA Warning (approaching resolution deadline within warningWindowMinutes)
  const warningHorizon = new Date(now.getTime() + warningWindowMs);
  const approachingTickets = await prisma.supportTicket.findMany({
    where: {
      status: {
        in: ["NEW", "OPEN", "ASSIGNED", "IN_PROGRESS", "REOPENED"],
      },
      AND: [isUnset("slaPausedAt"), isUnset("slaBreachedAt")],
      resolutionDueAt: {
        gt: now,
        lte: warningHorizon,
      },
    },
    take: 100,
  });

  for (const t of approachingTickets) {
    const policy = t.assignedToId
      ? { type: "SPECIFIC_USERS" as const, userIds: [t.assignedToId] }
      : { type: "SUPER_ADMINS" as const };

    const res = await NotificationService.publishEvent({
      eventType: "TICKET_SLA_WARNING",
      severity: "WARNING",
      companyId: t.companyId,
      storeId: t.storeId,
      title: `SLA Warning: ${t.ticketNumber}`,
      message: `Ticket "${t.subject}" is approaching its resolution SLA deadline.`,
      actionUrl: `/super-admin/support`,
      resourceType: "ticket",
      resourceId: t.id,
      recipientPolicy: policy,
      channels: ["IN_APP", "EMAIL", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `ticket:${t.id}:sla_warn:${now.toISOString().slice(0, 13)}`,
    }).catch(() => ({ success: false, isDuplicate: false }));

    if (res?.success && !res?.isDuplicate) {
      warningsSent++;
    }
  }

  // 2. SLA Breach & Auto-Escalation
  const breachedTickets = await prisma.supportTicket.findMany({
    where: {
      status: {
        in: ["NEW", "OPEN", "ASSIGNED", "IN_PROGRESS", "REOPENED"],
      },
      AND: [isUnset("slaPausedAt"), isUnset("slaBreachedAt")],
      resolutionDueAt: {
        lt: now,
      },
    },
    take: 100,
  });

  for (const t of breachedTickets) {
    await prisma.supportTicket.update({
      where: { id: t.id },
      data: {
        status: "ESCALATED",
        slaBreachedAt: now,
        updatedAt: now,
        auditLogs: {
          create: {
            actorName: "SLA Automation",
            actorRole: "SYSTEM",
            action: "ESCALATED",
            fromValue: t.status,
            toValue: "ESCALATED",
            note: "Automatic escalation due to SLA resolution deadline breach",
          },
        },
      },
    });

    await NotificationService.publishEvent({
      eventType: "TICKET_ESCALATED",
      severity: "CRITICAL",
      companyId: t.companyId,
      storeId: t.storeId,
      title: `SLA Breached & Escalated: ${t.ticketNumber}`,
      message: `Ticket "${t.subject}" breached its SLA target and was auto-escalated.`,
      actionUrl: `/super-admin/support`,
      resourceType: "ticket",
      resourceId: t.id,
      recipientPolicy: { type: "SUPER_ADMINS" },
      channels: ["IN_APP", "EMAIL", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `ticket:${t.id}:sla_breach`,
    }).catch(() => {});

    breachesEscalated++;
  }

  // 3. Auto-Close Stale RESOLVED Tickets
  const closeCutoff = new Date(now.getTime() - autoCloseMs);
  const staleResolved = await prisma.supportTicket.findMany({
    where: {
      status: "RESOLVED",
      resolvedAt: {
        lt: closeCutoff,
      },
    },
    take: 100,
  });

  for (const t of staleResolved) {
    await prisma.supportTicket.update({
      where: { id: t.id },
      data: {
        status: "CLOSED",
        closedAt: now,
        updatedAt: now,
        auditLogs: {
          create: {
            actorName: "SLA Automation",
            actorRole: "SYSTEM",
            action: "STATUS_CHANGED",
            fromValue: "RESOLVED",
            toValue: "CLOSED",
            note: `Auto-closed after ${opts?.autoCloseAfterHours ?? 72}h in RESOLVED state`,
          },
        },
      },
    });
    ticketsAutoClosed++;
  }

  return {
    warningsSent,
    breachesEscalated,
    ticketsAutoClosed,
    ranAt: now.toISOString(),
  };
}
