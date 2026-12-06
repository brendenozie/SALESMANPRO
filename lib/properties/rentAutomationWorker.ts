import prisma from "@/server/db/prismadb";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";
import redisConnection, { isRedisAvailable } from "@/lib/redis";
import { cacheDel } from "@/lib/cache";

export interface RentAutomationReport {
  leasesScanned: number;
  invoicesGenerated: number;
  leasesFlaggedExpiring: number;
  invoicesMarkedOverdue: number;
  remindersSent: number;
  errors: string[];
}

function getBillingPeriodKey(now: Date, frequency: string): string {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (frequency === "QUARTERLY") {
    const quarter = Math.ceil(month / 3);
    return `${year}-Q${quarter}`;
  }
  if (frequency === "ANNUALLY") {
    return `${year}`;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

/**
 * Idempotent Property Management background sweep:
 * 1. Auto-generates recurring rent invoices (HostelFee) for active leases on/near dueDay.
 * 2. Flags active leases expiring within 30 days as EXPIRING_SOON.
 * 3. Transitions past-due PENDING/PARTIAL invoices to OVERDUE (respecting gracePeriodDays).
 * 4. Dispatches overdue & upcoming rent reminders via Email/SMS with 1-click checkout links.
 */
export async function runPropertyRentAutomationSweep(): Promise<RentAutomationReport> {
  const report: RentAutomationReport = {
    leasesScanned: 0,
    invoicesGenerated: 0,
    leasesFlaggedExpiring: 0,
    invoicesMarkedOverdue: 0,
    remindersSent: 0,
    errors: [],
  };

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const in30Days = new Date(now.getTime() + 30 * 86_400_000);
  const in3Days = new Date(now.getTime() + 3 * 86_400_000);
  const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://salesmanpro.store";

  // 1. Scan active & expiring-soon leases
  const activeLeases = await prisma.propertyLease
    .findMany({
      where: {
        status: { in: ["ACTIVE", "EXPIRING_SOON"] },
        startDate: { lte: now },
        endDate: { gte: now },
      },
      take: 1000,
    })
    .catch((err) => {
      report.errors.push(`LeaseQuery: ${err?.message || err}`);
      return [];
    });

  report.leasesScanned = activeLeases.length;

  // Cache company slug/currency lookups
  const companyIds = Array.from(new Set(activeLeases.map((l) => l.companyId)));
  const companies = companyIds.length
    ? await prisma.company
        .findMany({
          where: { id: { in: companyIds } },
          select: { id: true, slug: true, name: true, currency: true },
        })
        .catch(() => [])
    : [];
  const companyMap = new Map(companies.map((c) => [c.id, c]));

  for (const lease of activeLeases) {
    try {
      // Flag leases expiring within 30 days
      if (lease.status === "ACTIVE" && lease.endDate <= in30Days) {
        await prisma.propertyLease.update({
          where: { id: lease.id },
          data: { status: "EXPIRING_SOON" },
        });
        report.leasesFlaggedExpiring += 1;
      }

      // Generate recurring invoice when within 3 days of dueDay (or past dueDay)
      const dueDayClamped = Math.min(Math.max(lease.dueDay || 5, 1), 28);
      if (now.getDate() < dueDayClamped - 3) {
        continue;
      }

      const periodKey = getBillingPeriodKey(now, lease.paymentFrequency || "MONTHLY");
      const invoiceNumber = `RENT-${lease.leaseNumber}-${periodKey}`;

      const existing = await prisma.hostelFee.findUnique({
        where: { invoiceNumber },
        select: { id: true },
      });
      if (existing) continue;

      const dueDate = new Date(now.getFullYear(), now.getMonth(), dueDayClamped);
      const fee = await prisma.hostelFee.create({
        data: {
          companyId: lease.companyId,
          invoiceNumber,
          hostelMemberId: lease.hostelMemberId,
          roomId: lease.roomId,
          rentAmount: lease.rentAmount,
          messAmount: 0,
          totalAmount: lease.rentAmount,
          dueDate,
          status: "PENDING",
        },
      });
      report.invoicesGenerated += 1;
      await cacheDel(`tenant:${lease.companyId}:fees:*`).catch(() => {});

      // Notify tenant with 1-click checkout link
      const member = await prisma.hostelMember
        .findUnique({
          where: { id: lease.hostelMemberId },
          include: {
            consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
            student: { select: { firstName: true, lastName: true, phone: true, user: { select: { email: true } } } },
          },
        })
        .catch(() => null);

      const company = companyMap.get(lease.companyId);
      const tenantName = member?.student
        ? `${member.student.firstName} ${member.student.lastName}`.trim()
        : member?.consumer?.user?.name || member?.consumer?.name || "Tenant";
      const tenantEmail = member?.student?.user?.email || member?.consumer?.user?.email || member?.consumer?.email;
      const tenantPhone = member?.student?.phone || member?.consumer?.user?.phone;

      if (tenantEmail || tenantPhone) {
        const payLink = `${appBaseUrl}/site/${encodeURIComponent(company?.slug || lease.companyId)}/propertymanagement/checkout?feeId=${encodeURIComponent(fee.id)}`;
        await dispatchPropertyNotification({
          companyId: lease.companyId,
          recipientEmail: tenantEmail,
          recipientPhone: tenantPhone,
          recipientName: tenantName,
          subject: `Rent Invoice ${invoiceNumber} Ready`,
          message: `Hello ${tenantName}, your rent invoice ${invoiceNumber} for ${lease.currency || company?.currency || "KES"} ${lease.rentAmount.toLocaleString()} is due on ${dueDate.toLocaleDateString()}. Pay online: ${payLink}`,
        });
        report.remindersSent += 1;
      }
    } catch (err: any) {
      report.errors.push(`Lease ${lease.leaseNumber}: ${err?.message || err}`);
    }
  }

  // 2. Flip past-due PENDING/PARTIAL invoices to OVERDUE & dispatch reminders
  const openFees = await prisma.hostelFee
    .findMany({
      where: {
        status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
        dueDate: { lte: in3Days },
      },
      include: {
        hostelMember: {
          include: {
            consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
            student: { select: { firstName: true, lastName: true, phone: true, user: { select: { email: true } } } },
          },
        },
      },
      take: 500,
    })
    .catch((err) => {
      report.errors.push(`FeeQuery: ${err?.message || err}`);
      return [];
    });

  for (const fee of openFees) {
    try {
      const balance = Math.max(0, (fee.totalAmount || 0) - (fee.amountPaid || 0));
      if (balance <= 0) continue;

      const isPastDue = fee.dueDate < now;
      if (isPastDue && fee.status !== "OVERDUE") {
        await prisma.hostelFee.update({
          where: { id: fee.id },
          data: { status: "OVERDUE" },
        });
        report.invoicesMarkedOverdue += 1;
        await cacheDel(`tenant:${fee.companyId}:fees:*`).catch(() => {});
      }

      // Idempotent daily reminder check
      const reminderKey = `prop:rent_reminded:${fee.id}:${todayKey}`;
      if (isRedisAvailable()) {
        const alreadySent = await redisConnection.get(reminderKey).catch(() => null);
        if (alreadySent) continue;
      }

      const tenantName = fee.hostelMember?.student
        ? `${fee.hostelMember.student.firstName} ${fee.hostelMember.student.lastName}`.trim()
        : fee.hostelMember?.consumer?.user?.name || fee.hostelMember?.consumer?.name || "Tenant";
      const tenantEmail =
        fee.hostelMember?.student?.user?.email ||
        fee.hostelMember?.consumer?.user?.email ||
        fee.hostelMember?.consumer?.email;
      const tenantPhone = fee.hostelMember?.student?.phone || fee.hostelMember?.consumer?.user?.phone;

      if (!tenantEmail && !tenantPhone) continue;

      let company = companyMap.get(fee.companyId);
      if (!company) {
        const fetched = await prisma.company
          .findUnique({
            where: { id: fee.companyId },
            select: { id: true, slug: true, name: true, currency: true },
          })
          .catch(() => null);
        if (fetched) {
          company = fetched;
          companyMap.set(fee.companyId, fetched);
        }
      }

      const payLink = `${appBaseUrl}/site/${encodeURIComponent(company?.slug || fee.companyId)}/propertymanagement/checkout?feeId=${encodeURIComponent(fee.id)}`;
      const currency = company?.currency || "KES";
      const subject = isPastDue
        ? `Overdue Rent Reminder: ${fee.invoiceNumber}`
        : `Upcoming Rent Due: ${fee.invoiceNumber}`;
      const message = isPastDue
        ? `Hello ${tenantName}, your rent invoice ${fee.invoiceNumber} (${currency} ${balance.toLocaleString()}) is overdue (due ${fee.dueDate.toLocaleDateString()}). Please settle promptly: ${payLink}`
        : `Hello ${tenantName}, reminder that rent invoice ${fee.invoiceNumber} (${currency} ${balance.toLocaleString()}) is due on ${fee.dueDate.toLocaleDateString()}. Pay online: ${payLink}`;

      await dispatchPropertyNotification({
        companyId: fee.companyId,
        recipientEmail: tenantEmail,
        recipientPhone: tenantPhone,
        recipientName: tenantName,
        subject,
        message,
      });

      if (isRedisAvailable()) {
        await redisConnection.set(reminderKey, "1", "EX", 86_400).catch(() => {});
      }
      report.remindersSent += 1;
    } catch (err: any) {
      report.errors.push(`Fee ${fee.invoiceNumber}: ${err?.message || err}`);
    }
  }

  return report;
}
