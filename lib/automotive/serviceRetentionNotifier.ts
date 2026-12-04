import prisma from "@/server/db/prismadb";
import { sendTenantWhatsAppNotification } from "@/lib/whatsapp/outbound";

export interface ServiceRetentionSweepReport {
  scanned: number;
  sent: number;
  completedWithoutPhone: number;
  failed: number;
}

/**
 * Scans due Automotive service retention Tasks (dueDate <= now, status === "PENDING")
 * created by /api/admin/automotive/service-reminder, dispatches a non-blocking
 * WhatsApp follow-up when a phone number is present, and marks each task COMPLETED
 * so subsequent cron ticks are strictly idempotent.
 */
export async function scanAndSendDueServiceReminders(
  batchLimit = 50,
): Promise<ServiceRetentionSweepReport> {
  const now = new Date();
  const limit = Math.max(1, Math.min(200, batchLimit));

  const dueTasks = await prisma.task
    .findMany({
      where: {
        status: "PENDING",
        dueDate: { lte: now },
        taskName: { contains: "Service Checkup:" },
      },
      orderBy: { dueDate: "asc" },
      take: limit,
      select: {
        id: true,
        companyId: true,
        taskName: true,
        assignedToId: true,
        createdById: true,
      },
    })
    .catch(() => []);

  const report: ServiceRetentionSweepReport = {
    scanned: dueTasks.length,
    sent: 0,
    completedWithoutPhone: 0,
    failed: 0,
  };

  for (const task of dueTasks) {
    try {
      // Extract optional phone from taskName format: "<Label>: <Vehicle> (<Customer> • <Phone>)"
      const phoneMatch = task.taskName.match(/•\s*([^)]+)\)/);
      const customerPhone = phoneMatch ? phoneMatch[1].trim() : null;

      let whatsappSent = false;
      if (task.companyId && customerPhone) {
        const res = await sendTenantWhatsAppNotification({
          companyId: task.companyId,
          to: customerPhone,
          text: `Hello! This is your scheduled automotive service reminder (${task.taskName}). Reply to book your service bay slot today.`,
        });
        whatsappSent = res.sent;
      }

      // Mark COMPLETED idempotently so this reminder is never sent twice
      await prisma.task.update({
        where: { id: task.id },
        data: { status: "COMPLETED" },
      });

      const auditUserId = task.assignedToId || task.createdById;
      if (auditUserId) {
        await prisma.auditLog
          .create({
            data: {
              userId: auditUserId,
              action: "SERVICE_RETENTION_DUE_SENT",
              details: JSON.stringify({
                companyId: task.companyId,
                taskId: task.id,
                whatsappSent,
                customerPhone,
              }),
            },
          })
          .catch(() => null);
      }

      if (whatsappSent) report.sent += 1;
      else report.completedWithoutPhone += 1;
    } catch (err) {
      report.failed += 1;
      console.error(`[SERVICE_RETENTION_CRON_ITEM_ERROR] taskId=${task.id}`, err);
    }
  }

  return report;
}
