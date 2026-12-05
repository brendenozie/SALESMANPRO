import prisma from "@/server/db/prismadb";
import { roundMoney } from "@/lib/finance/accountingEngine";

interface AutoPostInput {
  companyId: string;
  userId?: string;
  amount: number;
  description: string;
  reference?: string;
  sourceType: "INVOICE_PAYMENT" | "EXPENSE_PAID";
  sourceId: string;
}

async function ensureAccount(
  companyId: string,
  code: string,
  fallbackName: string,
  type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE"
) {
  let account = await prisma.chartOfAccount.findFirst({
    where: { companyId, code },
    select: { id: true },
  });
  if (!account) {
    account = await prisma.chartOfAccount.create({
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
export async function autoPostToLedger(input: AutoPostInput): Promise<void> {
  const amt = roundMoney(input.amount);
  if (amt <= 0) return;

  // Idempotency: do not duplicate auto-posted entry for the same sourceId + sourceType
  const existing = await prisma.journalEntry.findFirst({
    where: {
      companyId: input.companyId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
    },
    select: { id: true },
  });
  if (existing) return;

  const cashAccountId = await ensureAccount(input.companyId, "1000", "Cash & Bank Accounts", "ASSET");
  const targetAccountId =
    input.sourceType === "INVOICE_PAYMENT"
      ? await ensureAccount(input.companyId, "4000", "Legal & Advisory Fee Revenue", "REVENUE")
      : await ensureAccount(input.companyId, "5000", "Operating Expenses", "EXPENSE");

  const debitAccountId = input.sourceType === "INVOICE_PAYMENT" ? cashAccountId : targetAccountId;
  const creditAccountId = input.sourceType === "INVOICE_PAYMENT" ? targetAccountId : cashAccountId;

  const prefix = input.sourceType === "INVOICE_PAYMENT" ? "JE-INV" : "JE-EXP";
  const entryNumber = `${prefix}-${Date.now().toString().slice(-7)}`;

  await prisma.journalEntry.create({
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

export async function postRetainerToLedger(input: {
  companyId: string;
  userId?: string;
  amount: number;
  type: "DEPOSIT" | "DRAW_DOWN" | "REFUND";
  sourceId: string;
  description: string;
  reference?: string;
}): Promise<void> {
  const amt = roundMoney(input.amount);
  if (amt <= 0) return;

  const sourceType = `RETAINER_${input.type}`;
  const existing = await prisma.journalEntry.findFirst({
    where: { companyId: input.companyId, sourceType, sourceId: input.sourceId },
    select: { id: true },
  });
  if (existing) return;

  const trustCashId = await ensureAccount(input.companyId, "1010", "Client Trust / Escrow Bank", "ASSET");
  const trustLiabilityId = await ensureAccount(input.companyId, "2100", "Client Trust Liability (Retainers)", "LIABILITY");
  const revenueId = await ensureAccount(input.companyId, "4000", "Legal & Advisory Fee Revenue", "REVENUE");

  let debitAccountId = trustCashId;
  let creditAccountId = trustLiabilityId;

  if (input.type === "DRAW_DOWN") {
    debitAccountId = trustLiabilityId;
    creditAccountId = revenueId;
  } else if (input.type === "REFUND") {
    debitAccountId = trustLiabilityId;
    creditAccountId = trustCashId;
  }

  const entryNumber = `JE-RET-${Date.now().toString().slice(-7)}`;
  await prisma.journalEntry.create({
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
export async function emitFinanceLegalNotification(params: {
  companyId: string;
  title: string;
  message: string;
  eventType: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  resourceType: string;
  resourceId: string;
  idempotencyKey: string;
  actionUrl?: string;
}): Promise<void> {
  const existing = await prisma.notification.findFirst({
    where: { companyId: params.companyId, idempotencyKey: params.idempotencyKey },
    select: { id: true },
  });
  if (existing) return;

  await prisma.notification.create({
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
