"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GOVERNANCE_POLICY = void 0;
exports.getFinanceGovernanceConfig = getFinanceGovernanceConfig;
exports.checkSegregationAndThreshold = checkSegregationAndThreshold;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
exports.DEFAULT_GOVERNANCE_POLICY = {
    enforceSegregationOfDuties: true,
    expenseApprovalThreshold: 50000,
    contractApprovalThreshold: 100000,
    reminderDaysBefore: "30,14,7,1",
};
async function getFinanceGovernanceConfig(companyId) {
    try {
        const cfg = await prismadb_1.default.financeGovernanceConfig.findUnique({
            where: { companyId },
        });
        if (!cfg)
            return exports.DEFAULT_GOVERNANCE_POLICY;
        return {
            enforceSegregationOfDuties: cfg.enforceSegregationOfDuties,
            expenseApprovalThreshold: cfg.expenseApprovalThreshold,
            contractApprovalThreshold: cfg.contractApprovalThreshold,
            reminderDaysBefore: cfg.reminderDaysBefore || "30,14,7,1",
        };
    }
    catch {
        return exports.DEFAULT_GOVERNANCE_POLICY;
    }
}
async function checkSegregationAndThreshold(params) {
    const policy = await getFinanceGovernanceConfig(params.companyId);
    // 1. Segregation of Duties: creator cannot approve/post their own record
    if (policy.enforceSegregationOfDuties &&
        params.actorUserId &&
        params.createdById &&
        params.actorUserId === params.createdById) {
        return {
            allowed: false,
            status: 403,
            message: "Segregation of Duties: the user who created this record cannot approve or post it. A second reviewer is required (configurable in Finance Settings).",
        };
    }
    // 2. Multi-tier threshold check for high-value approvals
    const amt = Number(params.amount || 0);
    const threshold = params.kind === "EXPENSE"
        ? policy.expenseApprovalThreshold
        : params.kind === "CONTRACT"
            ? policy.contractApprovalThreshold
            : Infinity;
    if (amt >= threshold && params.kind !== "JOURNAL") {
        const roleUpper = String(params.actorRole || "").toUpperCase();
        const isOwnerOrSuper = roleUpper === "SUPER_ADMIN" || roleUpper === "ADMIN" || roleUpper === "OWNER";
        const perms = params.actorPermissions || [];
        const hasApprove = isOwnerOrSuper || perms.includes("finance.approve");
        if (!hasApprove) {
            return {
                allowed: false,
                status: 403,
                message: `Multi-tier approval required: ${params.kind.toLowerCase()}s >= ${threshold.toLocaleString()} require "finance.approve" permission.`,
            };
        }
    }
    return { allowed: true };
}
