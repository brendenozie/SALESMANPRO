import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { findCustomerContact, leadEvent } from "@/lib/properties/leads";

/** `Task.kind` of a reminder planned in /api/admin/automotive/service-reminder. */
export const SERVICE_REMINDER = "SERVICE_REMINDER";

export interface ServiceRetentionSweepReport {
  scanned: number;
  sent: number;
  /** Left in the staff member's tasks, to be made by phone. */
  failed: number;
}

/**
 * Sends the service reminders that are due. Each is tried once: a delivered one completes its task, any other stays
 * open for the person it belongs to, with the reason. Run by workers/cron-worker.ts.
 */
export async function scanAndSendDueServiceReminders(batchLimit = 50): Promise<ServiceRetentionSweepReport> {
  const due = await prisma.task.findMany({
    where: {
      status: "PENDING",
      dueDate: { lte: new Date() },
      // The second form is how reminders were saved before they had a kind.
      OR: [{ kind: SERVICE_REMINDER }, { taskName: { contains: "Service Checkup:" }, AND: isUnset("kind") }],
    },
    orderBy: { dueDate: "asc" },
    take: Math.max(1, Math.min(200, batchLimit)),
    select: { id: true, companyId: true, taskName: true, kind: true, description: true, company: { select: { name: true } } },
  });
  const report: ServiceRetentionSweepReport = { scanned: due.length, sent: 0, failed: 0 };
  for (const task of due) {
    try {
      // Claimed first, so a second worker or a slow gateway cannot send it twice.
      await prisma.task.update({ where: { id: task.id }, data: { kind: `${SERVICE_REMINDER}_TRIED` } });
      const dealId = task.description?.match(/Deal ([0-9a-f]{24})/)?.[1];
      const deal = dealId ? await prisma.offerContract.findFirst({ where: { id: dealId, companyId: task.companyId } }) : null;
      const contact = deal
        ? deal.clientEmail || deal.clientPhone ? { email: deal.clientEmail, phone: deal.clientPhone } : await findCustomerContact(task.companyId, deal.clientId)
        : { email: null, phone: null };
      const text = deal ? `Hello ${deal.clientName}, your ${deal.propertyName} is due for a service. Reply to this message to book a time.\n\n${task.company.name}` : "";
      const result = deal && (contact.email || contact.phone)
        ? await deliverToCustomer({ companyId: task.companyId, ...contact, name: deal.clientName, subject: `Time to service your ${deal.propertyName}`, text, idempotencyKey: `service-reminder:${task.id}` })
        : { status: "NO_CHANNEL", channel: undefined };
      const sent = result.status === "SENT";
      await prisma.task.update({
        where: { id: task.id },
        data: sent ? { status: "COMPLETED" } : { description: `${task.description || ""}\nThe message could not be delivered. Please call the customer.`.trim() },
      });
      if (deal) await prisma.offerContract.update({ where: { id: deal.id }, data: { activity: { push: leadEvent("CUSTOMER_UPDATE", "Service reminder", { channel: result.channel, status: result.status }) } } });
      if (sent) report.sent++;
      else report.failed++;
    } catch (error: any) {
      report.failed++;
      console.warn("[SERVICE_REMINDER]", task.id, error?.message || error);
    }
  }
  return report;
}
