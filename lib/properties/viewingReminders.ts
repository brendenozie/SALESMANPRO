/**
 * lib/properties/viewingReminders.ts
 *
 * Reminds customers and agents of confirmed viewings and test drives in the next day. Run by workers/cron-worker.ts.
 */
import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { findCustomerContact, formatViewingTime, leadKind, LEAD_COMPANY, LEAD_WORDS, notifyTeam, tellCustomer, type LeadCompany } from "./leads";

const AHEAD_MS = 24 * 60 * 60 * 1000;
const NOTICE_MS = 60 * 60 * 1000;

export async function sendViewingReminders(): Promise<{ sent: number; failed: number }> {
  const now = Date.now();
  const report = { sent: 0, failed: 0 };
  const due = await prisma.showing.findMany({
    where: {
      status: "Scheduled",
      dateTime: { gt: new Date(now + NOTICE_MS), lte: new Date(now + AHEAD_MS) },
      AND: isUnset("reminderSentAt"),
    },
    include: { company: { select: LEAD_COMPANY } },
    orderBy: { dateTime: "asc" },
    take: 200,
  });
  for (const viewing of due) {
    const company = viewing.company as LeadCompany | null;
    const kind = company && leadKind(company);
    if (!company || !kind) continue;
    const words = LEAD_WORDS[kind];
    // Claim it first, so a second worker or a slow gateway cannot send it twice.
    await prisma.showing.update({ where: { id: viewing.id }, data: { reminderSentAt: new Date() } });
    const when = formatViewingTime(viewing.dateTime);
    notifyTeam({
      company, model: "showing", id: viewing.id, key: `reminder-${viewing.dateTime.getTime()}`, agentId: viewing.agentId, onlyAgent: true,
      title: `${words.Visit} coming up`, message: `${viewing.propertyName}, ${when}, with ${viewing.clientName}`,
    });
    try {
      const contact = viewing.clientEmail || viewing.clientPhone
        ? { email: viewing.clientEmail, phone: viewing.clientPhone }
        : await findCustomerContact(company.id, viewing.clientId);
      if (!contact.email && !contact.phone) continue;
      const result = await tellCustomer({
        company, model: "showing", id: viewing.id, key: `reminder-${viewing.dateTime.getTime()}`, name: viewing.clientName, ...contact,
        subject: `Reminder: ${words.visitOf} ${viewing.propertyName}`,
        text: `A reminder of your ${words.visitOf} ${viewing.propertyName} on ${when}. Contact us if you need another time.`,
      });
      if (result.status === "SENT") report.sent++;
      else report.failed++;
    } catch (error: any) {
      report.failed++;
      console.warn("[VIEWING_REMINDER]", error?.message || error);
    }
  }
  return report;
}
