/**
 * lib/properties/rentAutomationWorker.ts
 *
 * Rent invoices and reminders, run by workers/cron-worker.ts. Safe to run at any time and more than once: an invoice
 * number names its lease and period, and a reminder is claimed on the invoice before it is sent.
 */
import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { cacheDel } from "@/lib/cache";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";
import { propertyPageUrl } from "@/lib/properties/links";
import { LIVE_LEASE } from "@/lib/properties/units";

const DAY = 86_400_000;
/** Told once shortly before the due date, then weekly while it is overdue. */
const REMIND_BEFORE_DAYS = 3;
const REMIND_AGAIN_DAYS = 7;

export interface RentAutomationReport {
  leasesScanned: number;
  invoicesGenerated: number;
  leasesFlaggedExpiring: number;
  invoicesMarkedOverdue: number;
  remindersSent: number;
  errors: string[];
}

export function getBillingPeriodKey(now: Date, frequency: string): string {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (frequency === "QUARTERLY") return `${year}-Q${Math.ceil(month / 3)}`;
  if (frequency === "ANNUALLY") return `${year}`;
  return `${year}-${String(month).padStart(2, "0")}`;
}

const COMPANY = { id: true, slug: true, name: true, currency: true, category: true, variant: true, domain: true } as const;
const MEMBER = {
  include: {
    consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
    student: { select: { firstName: true, lastName: true, phone: true, user: { select: { email: true } } } },
  },
} as const;
const personOf = (member: any) => ({
  name: member?.student ? `${member.student.firstName} ${member.student.lastName}`.trim() : member?.consumer?.user?.name || "Tenant",
  email: member?.student?.user?.email || member?.consumer?.user?.email || null,
  phone: member?.student?.phone || member?.consumer?.user?.phone || null,
});
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Which of a lease and its renewal bills a month they share: the one whose term the due date falls in. */
export function billsOn(lease: { status: string; startDate: Date; endDate: Date; previousLeaseId?: string | null }, dueDate: Date) {
  if (lease.status === "RENEWED" && dueDate >= lease.endDate) return false;
  if (lease.previousLeaseId && dueDate < lease.startDate) return false;
  return true;
}

export async function runPropertyRentAutomationSweep(now = new Date()): Promise<RentAutomationReport> {
  const report: RentAutomationReport = { leasesScanned: 0, invoicesGenerated: 0, leasesFlaggedExpiring: 0, invoicesMarkedOverdue: 0, remindersSent: 0, errors: [] };
  const companies = new Map<string, any>();
  const companyOf = async (id: string) => {
    if (!companies.has(id)) companies.set(id, await prisma.company.findUnique({ where: { id }, select: COMPANY }).catch(() => null));
    return companies.get(id);
  };
  const failed = (what: string) => (err: any) => {
    report.errors.push(`${what}: ${err?.message || err}`);
    return [];
  };

  // A lease renewed early still runs to its end, so it is billed until then.
  const leases = await prisma.propertyLease
    .findMany({ where: { status: { in: [...LIVE_LEASE, "RENEWED"] }, startDate: { lte: now }, endDate: { gte: now } }, take: 1000 })
    .catch(failed("LeaseQuery")) as any[];
  report.leasesScanned = leases.length;

  for (const lease of leases) {
    try {
      if (lease.status === "ACTIVE" && lease.endDate <= new Date(now.getTime() + 30 * DAY)) {
        await prisma.propertyLease.update({ where: { id: lease.id }, data: { status: "EXPIRING_SOON" } });
        report.leasesFlaggedExpiring += 1;
      }
      const dueDay = Math.min(Math.max(lease.dueDay || 5, 1), 28);
      if (now.getDate() < dueDay - 3) continue;
      const dueDate = new Date(now.getFullYear(), now.getMonth(), dueDay);
      if (!billsOn(lease, dueDate)) continue;
      const invoiceNumber = `RENT-${lease.leaseNumber}-${getBillingPeriodKey(now, lease.paymentFrequency || "MONTHLY")}`;
      if (await prisma.hostelFee.findUnique({ where: { invoiceNumber }, select: { id: true } })) continue;
      const company = await companyOf(lease.companyId);
      const fee = await prisma.hostelFee.create({
        data: {
          companyId: lease.companyId, invoiceNumber, hostelMemberId: lease.hostelMemberId, roomId: lease.roomId,
          rentAmount: lease.rentAmount, messAmount: 0, totalAmount: lease.rentAmount, dueDate, status: "PENDING", reminderSentAt: now,
        },
      });
      report.invoicesGenerated += 1;
      await cacheDel(`tenant:${lease.companyId}:fees:*`).catch(() => {});
      const person = personOf(await prisma.hostelMember.findUnique({ where: { id: lease.hostelMemberId }, ...MEMBER }));
      if (!company || (!person.email && !person.phone)) continue;
      const result = await dispatchPropertyNotification({
        companyId: lease.companyId, recipientEmail: person.email, recipientPhone: person.phone, recipientName: person.name, key: `rent-invoice:${fee.id}`,
        subject: `Rent invoice ${invoiceNumber}`,
        message: `Hello ${person.name}, your rent of ${lease.currency || company.currency || "KES"} ${lease.rentAmount.toLocaleString("en-US")} (invoice ${invoiceNumber}) is due on ${day(dueDate)}. Pay online: ${propertyPageUrl(company, `checkout?feeId=${fee.id}`)}\n\n${company.name}`,
      });
      if (result.sent) report.remindersSent += 1;
    } catch (err: any) {
      // P2002: another run made the same invoice first.
      if (err?.code !== "P2002") report.errors.push(`Lease ${lease.leaseNumber}: ${err?.message || err}`);
    }
  }

  const open = await prisma.hostelFee
    .findMany({
      where: { status: { in: ["PENDING", "PARTIAL", "OVERDUE"] }, dueDate: { lte: new Date(now.getTime() + REMIND_BEFORE_DAYS * DAY) } },
      include: { hostelMember: MEMBER }, orderBy: { dueDate: "asc" }, take: 1000,
    })
    .catch(failed("FeeQuery")) as any[];

  for (const fee of open) {
    try {
      const balance = Math.max(0, (fee.totalAmount || 0) - (fee.amountPaid || 0));
      if (balance <= 0) continue;
      const lease = await prisma.propertyLease.findFirst({ where: { companyId: fee.companyId, roomId: fee.roomId, hostelMemberId: fee.hostelMemberId }, orderBy: { startDate: "desc" }, select: { gracePeriodDays: true } });
      const late = now.getTime() > fee.dueDate.getTime() + (lease?.gracePeriodDays || 0) * DAY;
      if (late && fee.status !== "OVERDUE") {
        await prisma.hostelFee.update({ where: { id: fee.id }, data: { status: "OVERDUE" } });
        report.invoicesMarkedOverdue += 1;
        await cacheDel(`tenant:${fee.companyId}:fees:*`).catch(() => {});
      }
      const last: Date | null = fee.reminderSentAt || null;
      const becameLate = late && last && last.getTime() <= fee.dueDate.getTime() + (lease?.gracePeriodDays || 0) * DAY;
      if (last && !becameLate && now.getTime() - last.getTime() < REMIND_AGAIN_DAYS * DAY) continue;
      if (last && !late) continue;
      const person = personOf(fee.hostelMember);
      if (!person.email && !person.phone) continue;
      const company = await companyOf(fee.companyId);
      if (!company) continue;
      // Claimed first, so a second worker or a slow gateway cannot send it twice.
      const claimed = await prisma.hostelFee.updateMany({ where: { id: fee.id, ...(last ? { reminderSentAt: last } : isUnset("reminderSentAt")) }, data: { reminderSentAt: now } });
      if (!claimed.count) continue;
      const amount = `${company.currency || "KES"} ${balance.toLocaleString("en-US")}`;
      const result = await dispatchPropertyNotification({
        companyId: fee.companyId, recipientEmail: person.email, recipientPhone: person.phone, recipientName: person.name, key: `rent-reminder:${fee.id}:${now.toISOString().slice(0, 10)}`,
        subject: late ? `Rent overdue: ${fee.invoiceNumber}` : `Rent due soon: ${fee.invoiceNumber}`,
        message: `Hello ${person.name}, ${late ? `your rent invoice ${fee.invoiceNumber} is overdue. ${amount} was due on ${day(fee.dueDate)}` : `a reminder that ${amount} for rent invoice ${fee.invoiceNumber} is due on ${day(fee.dueDate)}`}. Pay online: ${propertyPageUrl(company, `checkout?feeId=${fee.id}`)}\n\n${company.name}`,
      });
      if (result.sent) report.remindersSent += 1;
    } catch (err: any) {
      report.errors.push(`Fee ${fee.invoiceNumber}: ${err?.message || err}`);
    }
  }
  return report;
}
