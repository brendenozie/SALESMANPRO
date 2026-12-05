import prisma from "@/server/db/prismadb";
import { emitFinanceLegalNotification } from "@/lib/finance/autoPostLedger";
import { getFinanceGovernanceConfig } from "@/lib/finance/governance";

function parseReminderDays(raw: string): number[] {
  const days = raw
    .split(",")
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365);
  return days.length > 0 ? Array.from(new Set(days)).sort((a, b) => b - a) : [30, 14, 7, 1];
}

/**
 * Proactive daily/periodic sweep for expiring LegalContracts and due/overdue ComplianceObligations.
 * Idempotent per (resourceId, milestoneDay, dateKey).
 */
export async function runFinanceLegalReminderSweep(): Promise<{
  contractsChecked: number;
  complianceChecked: number;
  alertsEmitted: number;
}> {
  const now = new Date();
  const maxWindow = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);
  const todayKey = now.toISOString().slice(0, 10);

  let alertsEmitted = 0;

  const [contracts, obligations] = await Promise.all([
    prisma.legalContract.findMany({
      where: {
        endDate: { gte: now, lte: maxWindow },
        status: { notIn: ["EXPIRED", "TERMINATED", "ARCHIVED"] },
      },
      select: {
        id: true,
        companyId: true,
        contractNumber: true,
        title: true,
        counterpartyName: true,
        endDate: true,
      },
      take: 500,
    }),
    prisma.complianceObligation.findMany({
      where: {
        dueDate: { lte: maxWindow },
        status: { not: "COMPLIANT" },
      },
      select: {
        id: true,
        companyId: true,
        title: true,
        framework: true,
        dueDate: true,
        riskSeverity: true,
      },
      take: 500,
    }),
  ]);

  const policyCache = new Map<string, number[]>();
  const getDaysForCompany = async (companyId: string) => {
    if (!policyCache.has(companyId)) {
      const cfg = await getFinanceGovernanceConfig(companyId);
      policyCache.set(companyId, parseReminderDays(cfg.reminderDaysBefore));
    }
    return policyCache.get(companyId)!;
  };

  for (const c of contracts) {
    if (!c.endDate) continue;
    const daysLeft = Math.ceil((new Date(c.endDate).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
    const milestones = await getDaysForCompany(c.companyId);
    const hit = milestones.find((m) => daysLeft <= m);
    if (hit !== undefined) {
      await emitFinanceLegalNotification({
        companyId: c.companyId,
        title: `Contract Expiring in ${daysLeft}d: ${c.contractNumber}`,
        message: `"${c.title}" with ${c.counterpartyName} expires on ${new Date(c.endDate).toLocaleDateString()}.`,
        eventType: "CONTRACT_EXPIRING",
        severity: daysLeft <= 7 ? "CRITICAL" : "WARNING",
        resourceType: "contract",
        resourceId: c.id,
        idempotencyKey: `cron-contract-expiring-${c.id}-${hit}d-${todayKey}`,
      }).catch(() => {});
      alertsEmitted++;
    }
  }

  for (const o of obligations) {
    const daysLeft = Math.ceil((new Date(o.dueDate).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
    const milestones = await getDaysForCompany(o.companyId);
    const isOverdue = daysLeft < 0;
    const hit = isOverdue ? -1 : milestones.find((m) => daysLeft <= m);
    if (hit !== undefined) {
      await emitFinanceLegalNotification({
        companyId: o.companyId,
        title: isOverdue
          ? `Overdue Compliance: ${o.title}`
          : `Compliance Due in ${daysLeft}d: ${o.title}`,
        message: `${o.framework} obligation due ${new Date(o.dueDate).toLocaleDateString()} (Risk: ${o.riskSeverity}).`,
        eventType: isOverdue ? "COMPLIANCE_OVERDUE" : "COMPLIANCE_DUE_SOON",
        severity: isOverdue || o.riskSeverity === "CRITICAL" ? "CRITICAL" : "WARNING",
        resourceType: "compliance",
        resourceId: o.id,
        idempotencyKey: `cron-compliance-${o.id}-${hit}d-${todayKey}`,
      }).catch(() => {});
      alertsEmitted++;
    }
  }

  return {
    contractsChecked: contracts.length,
    complianceChecked: obligations.length,
    alertsEmitted,
  };
}
