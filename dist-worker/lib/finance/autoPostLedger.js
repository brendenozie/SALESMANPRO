"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.autoPostToLedger = autoPostToLedger;
exports.postRetainerToLedger = postRetainerToLedger;
exports.emitFinanceLegalNotification = emitFinanceLegalNotification;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const accountingEngine_1 = require("@/lib/finance/accountingEngine");
async function ensureAccount(companyId, code, fallbackName, type) {
    let account = await prismadb_1.default.chartOfAccount.findFirst({
        where: { companyId, code },
        select: { id: true },
    });
    if (!account) {
        account = await prismadb_1.default.chartOfAccount.create({
            data: {
                companyId,
                code,
                name: fallbackName,
                type,
                category: type === "ASSET" ? "Current Assets" : type === "REVENUE" ? "Operating Revenue" : "Operating Expenses",
                openingBalance: 0,
                isActive: true,
            },
            select: { id: true },
        });
    }
    return account.id;
}
/**
 * Idempotently posts a balanced double-entry JournalEntry to the General Ledger
 * when an invoice payment is recorded or an expense is marked Paid.
 */
async function autoPostToLedger(input) {
    const amt = (0, accountingEngine_1.roundMoney)(input.amount);
    if (amt <= 0)
        return;
    // Idempotency: do not duplicate auto-posted entry for the same sourceId + sourceType
    const existing = await prismadb_1.default.journalEntry.findFirst({
        where: {
            companyId: input.companyId,
            sourceType: input.sourceType,
            sourceId: input.sourceId,
        },
        select: { id: true },
    });
    if (existing)
        return;
    const cashAccountId = await ensureAccount(input.companyId, "1000", "Cash & Bank Accounts", "ASSET");
    const targetAccountId = input.sourceType === "INVOICE_PAYMENT"
        ? await ensureAccount(input.companyId, "4000", "Legal & Advisory Fee Revenue", "REVENUE")
        : await ensureAccount(input.companyId, "5000", "Operating Expenses", "EXPENSE");
    const debitAccountId = input.sourceType === "INVOICE_PAYMENT" ? cashAccountId : targetAccountId;
    const creditAccountId = input.sourceType === "INVOICE_PAYMENT" ? targetAccountId : cashAccountId;
    const prefix = input.sourceType === "INVOICE_PAYMENT" ? "JE-INV" : "JE-EXP";
    const entryNumber = `${prefix}-${Date.now().toString().slice(-7)}`;
    await prismadb_1.default.journalEntry.create({
        data: {
            companyId: input.companyId,
            entryNumber,
            date: new Date(),
            description: input.description,
            reference: input.reference || null,
            sourceType: input.sourceType,
            sourceId: input.sourceId,
            status: "POSTED",
            createdById: input.userId || null,
            approvedById: input.userId || null,
            postedAt: new Date(),
            lines: {
                create: [
                    {
                        accountId: debitAccountId,
                        description: input.description,
                        debit: amt,
                        credit: 0,
                    },
                    {
                        accountId: creditAccountId,
                        description: input.description,
                        debit: 0,
                        credit: amt,
                    },
                ],
            },
        },
    });
}
async function postRetainerToLedger(input) {
    const amt = (0, accountingEngine_1.roundMoney)(input.amount);
    if (amt <= 0)
        return;
    const sourceType = `RETAINER_${input.type}`;
    const existing = await prismadb_1.default.journalEntry.findFirst({
        where: { companyId: input.companyId, sourceType, sourceId: input.sourceId },
        select: { id: true },
    });
    if (existing)
        return;
    const trustCashId = await ensureAccount(input.companyId, "1010", "Client Trust / Escrow Bank", "ASSET");
    const trustLiabilityId = await ensureAccount(input.companyId, "2100", "Client Trust Liability (Retainers)", "LIABILITY");
    const revenueId = await ensureAccount(input.companyId, "4000", "Legal & Advisory Fee Revenue", "REVENUE");
    let debitAccountId = trustCashId;
    let creditAccountId = trustLiabilityId;
    if (input.type === "DRAW_DOWN") {
        debitAccountId = trustLiabilityId;
        creditAccountId = revenueId;
    }
    else if (input.type === "REFUND") {
        debitAccountId = trustLiabilityId;
        creditAccountId = trustCashId;
    }
    const entryNumber = `JE-RET-${Date.now().toString().slice(-7)}`;
    await prismadb_1.default.journalEntry.create({
        data: {
            companyId: input.companyId,
            entryNumber,
            date: new Date(),
            description: input.description,
            reference: input.reference || null,
            sourceType,
            sourceId: input.sourceId,
            status: "POSTED",
            createdById: input.userId || null,
            approvedById: input.userId || null,
            postedAt: new Date(),
            lines: {
                create: [
                    { accountId: debitAccountId, description: input.description, debit: amt, credit: 0 },
                    { accountId: creditAccountId, description: input.description, debit: 0, credit: amt },
                ],
            },
        },
    });
}
/**
 * Idempotently creates an in-app Notification for expiring contracts or overdue compliance.
 */
async function emitFinanceLegalNotification(params) {
    const existing = await prismadb_1.default.notification.findFirst({
        where: { companyId: params.companyId, idempotencyKey: params.idempotencyKey },
        select: { id: true },
    });
    if (existing)
        return;
    await prismadb_1.default.notification.create({
        data: {
            companyId: params.companyId,
            title: params.title,
            message: params.message,
            eventType: params.eventType,
            severity: params.severity,
            resourceType: params.resourceType,
            resourceId: params.resourceId,
            idempotencyKey: params.idempotencyKey,
            actionUrl: params.actionUrl || null,
        },
    });
}
