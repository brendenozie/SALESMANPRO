import { CONSUMER_CONTACT, flattenConsumer } from "@/lib/properties/tenants";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function dispatchReminders(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const raw_body = await req.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  const type = body.type || "ALL"; // ALL | LEASE_EXPIRATION | RENT_ARREARS

  const summary = {
    leaseAlertsSent: 0,
    rentRemindersSent: 0,
    notDelivered: 0,
  };

  if (type === "ALL" || type === "LEASE_EXPIRATION") {
    const now = new Date();
    const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const expiringLeases = await prisma.propertyLease.findMany({
      where: {
        companyId,
        status: "ACTIVE",
        endDate: { gte: now, lte: thirtyDaysOut },
      },
      take: 50,
    });

    const memberIds = Array.from(new Set(expiringLeases.map((l) => l.hostelMemberId).filter(Boolean)));
    const members = memberIds.length
      ? await prisma.hostelMember.findMany({
          where: { companyId, id: { in: memberIds } },
          include: { consumer: CONSUMER_CONTACT },
        })
      : [];
    const memberMap = new Map(members.map((m) => [m.id, { ...m, consumer: flattenConsumer(m.consumer) }]));

    for (const lease of expiringLeases) {
      const member = memberMap.get(lease.hostelMemberId);
      if (member?.consumer) {
        const result = await dispatchPropertyNotification({
          companyId,
          recipientEmail: member.consumer.email,
          recipientPhone: member.consumer.phone,
          recipientName: member.consumer.name,
          subject: `Lease ${lease.leaseNumber} Expiring Soon`,
          message: `Your lease ${lease.leaseNumber} expires on ${lease.endDate.toLocaleDateString()}. Please contact property management for renewal or notice.`,
        });
        if (result.sent) summary.leaseAlertsSent++;
        else summary.notDelivered++;
      }
    }
  }

  if (type === "ALL" || type === "RENT_ARREARS") {
    const unpaidFees = await prisma.hostelFee.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "OVERDUE", "PARTIAL"] },
      },
      include: {
        hostelMember: {
          include: { consumer: CONSUMER_CONTACT },
        },
      },
      take: 50,
    });

    for (const fee of unpaidFees) {
      const consumer = flattenConsumer(fee.hostelMember?.consumer);
      const balance = Math.max(0, fee.totalAmount - fee.amountPaid);
      if (consumer && balance > 0) {
        const result = await dispatchPropertyNotification({
          companyId,
          recipientEmail: consumer.email,
          recipientPhone: consumer.phone,
          recipientName: consumer.name,
          subject: `Rent Reminder: Invoice ${fee.invoiceNumber}`,
          message: `Reminder: Invoice ${fee.invoiceNumber} has an outstanding balance of ${balance.toLocaleString()} due on ${fee.dueDate.toLocaleDateString()}.`,
        });
        if (result.sent) summary.rentRemindersSent++;
        else summary.notDelivered++;
      }
    }
  }

  return formatResponse(true, summary, "Property reminders dispatched", 200);
}

export const POST = withApiHandler(dispatchReminders, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage", "finance.transactions"],
});
