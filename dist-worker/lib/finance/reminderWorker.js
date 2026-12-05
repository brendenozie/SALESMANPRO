"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runFinanceLegalReminderSweep = runFinanceLegalReminderSweep;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const autoPostLedger_1 = require("@/lib/finance/autoPostLedger");
const governance_1 = require("@/lib/finance/governance");
function parseReminderDays(raw) {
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
async function runFinanceLegalReminderSweep() {
    const now = new Date();
    const maxWindow = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);
    const todayKey = now.toISOString().slice(0, 10);
    let alertsEmitted = 0;
    const [contracts, obligations] = await Promise.all([
        prismadb_1.default.legalContract.findMany({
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
        prismadb_1.default.complianceObligation.findMany({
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
    const policyCache = new Map();
    const getDaysForCompany = async (companyId) => {
        if (!policyCache.has(companyId)) {
            const cfg = await (0, governance_1.getFinanceGovernanceConfig)(companyId);
            policyCache.set(companyId, parseReminderDays(cfg.reminderDaysBefore));
        }
        return policyCache.get(companyId);
    };
    for (const c of contracts) {
        if (!c.endDate)
            continue;
        const daysLeft = Math.ceil((new Date(c.endDate).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
        const milestones = await getDaysForCompany(c.companyId);
        const hit = milestones.find((m) => daysLeft <= m);
        if (hit !== undefined) {
            await (0, autoPostLedger_1.emitFinanceLegalNotification)({
                companyId: c.companyId,
                title: `Contract Expiring in ${daysLeft}d: ${c.contractNumber}`,
                message: `"${c.title}" with ${c.counterpartyName} expires on ${new Date(c.endDate).toLocaleDateString()}.`,
                eventType: "CONTRACT_EXPIRING",
                severity: daysLeft <= 7 ? "CRITICAL" : "WARNING",
                resourceType: "contract",
                resourceId: c.id,
                idempotencyKey: `cron-contract-expiring-${c.id}-${hit}d-${todayKey}`,
            }).catch(() => { });
            alertsEmitted++;
        }
    }
    for (const o of obligations) {
        const daysLeft = Math.ceil((new Date(o.dueDate).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
        const milestones = await getDaysForCompany(o.companyId);
        const isOverdue = daysLeft < 0;
        const hit = isOverdue ? -1 : milestones.find((m) => daysLeft <= m);
        if (hit !== undefined) {
            await (0, autoPostLedger_1.emitFinanceLegalNotification)({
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
            }).catch(() => { });
            alertsEmitted++;
        }
    }
    return {
        contractsChecked: contracts.length,
        complianceChecked: obligations.length,
        alertsEmitted,
    };
}
