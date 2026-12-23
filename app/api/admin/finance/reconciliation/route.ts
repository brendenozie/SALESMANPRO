import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { roundMoney } from "@/lib/finance/accountingEngine";

const importSchema = z.object({
  action: z.enum(["IMPORT", "MATCH", "IGNORE"]),
  channel: z.enum(["BANK", "MPESA", "CASH"]).optional(),
  lines: z
    .array(
      z.object({
        statementDate: z.string().min(1),
        description: z.string().min(1),
        reference: z.string().optional().nullable(),
        amount: z.union([z.number(), z.string()]),
        direction: z.enum(["CREDIT", "DEBIT"]),
      })
    )
    .optional(),
  lineId: objectIdSchema.optional(),
  matchedResourceType: z.enum(["INVOICE", "BILLING_TX", "EXPENSE", "SUPPLIER_PAYMENT"]).optional(),
  matchedResourceId: objectIdSchema.optional(),
});

export const GET = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId!;
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "ALL";

    const [lines, unreconciledCount, invoices, expenses] = await Promise.all([
      prisma.bankStatementLine.findMany({
        where: {
          companyId,
          ...(status !== "ALL" ? { status } : {}),
        },
        orderBy: { statementDate: "desc" },
        take: 200,
      }),
      prisma.bankStatementLine.count({
        where: { companyId, status: "UNRECONCILED" },
      }),
      prisma.invoice.findMany({
        where: { companyId, status: { in: ["PAID", "PARTIALLY_PAID", "PENDING", "OVERDUE"] } },
        orderBy: { issueDate: "desc" },
        take: 50,
        select: { id: true, invoiceNumber: true, customerName: true, amount: true, amountPaid: true, status: true },
      }),
      prisma.expense.findMany({
        where: { companyId, status: { in: ["Paid", "Approved"] } },
        orderBy: { date: "desc" },
        take: 50,
        select: { id: true, expenseId: true, vendor: true, description: true, amount: true, status: true, reference: true },
      }),
    ]);

    return formatResponse(
      true,
      {
        lines,
        unreconciledCount,
        candidates: { invoices, expenses },
      },
      "Bank & M-Pesa reconciliation records retrieved",
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { matchedResourceId: ["expense", "invoice", "payment", "journalEntry", "supplierBill", "customerOrder"], batchId: "bankReconciliationBatch" },
  }
);

export const POST = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, importSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    if (body.action === "IMPORT") {
      const rawLines = body.lines || [];
      if (rawLines.length === 0) {
        return formatResponse(false, null, "At least one statement line is required", 400);
      }
      const batchId = `REC-${Date.now().toString().slice(-7)}`;
      const channel = body.channel || "BANK";

      const [invoices, billingTxs, expenses, supplierPayments] = await Promise.all([
        prisma.invoice.findMany({
          where: { companyId },
          select: { id: true, invoiceNumber: true, amount: true, amountPaid: true },
          take: 300,
        }),
        prisma.billingTransaction.findMany({
          where: { companyId, status: "COMPLETED" },
          select: { id: true, description: true, amount: true },
          take: 300,
        }),
        prisma.expense.findMany({
          where: { companyId, status: { in: ["Paid", "Approved"] } },
          select: { id: true, expenseId: true, reference: true, amount: true },
          take: 300,
        }),
        prisma.supplierPayment.findMany({
          where: { bill: { companyId } },
          select: { id: true, reference: true, amount: true },
          take: 300,
        }),
      ]);

      let autoMatched = 0;
      const createdLines = [];

      for (const line of rawLines.slice(0, 200)) {
        const amt = roundMoney(Math.abs(Number(line.amount || 0)));
        if (amt <= 0) continue;
        const refUpper = (line.reference || "").trim().toUpperCase();

        let status: "UNRECONCILED" | "MATCHED" = "UNRECONCILED";
        let matchedResourceType: string | null = null;
        let matchedResourceId: string | null = null;

        if (line.direction === "CREDIT") {
          const invMatch = invoices.find(
            (i) =>
              (refUpper && i.invoiceNumber.toUpperCase() === refUpper) ||
              Math.abs(Number(i.amountPaid || i.amount) - amt) < 0.01
          );
          if (invMatch) {
            status = "MATCHED";
            matchedResourceType = "INVOICE";
            matchedResourceId = invMatch.id;
            autoMatched++;
          } else {
            const txMatch = billingTxs.find(
              (t) =>
                (refUpper && (t.description || "").toUpperCase().includes(refUpper)) ||
                Math.abs(Number(t.amount) - amt) < 0.01
            );
            if (txMatch) {
              status = "MATCHED";
              matchedResourceType = "BILLING_TX";
              matchedResourceId = txMatch.id;
              autoMatched++;
            }
          }
        } else {
          const expMatch = expenses.find(
            (e) =>
              (refUpper &&
                ((e.reference || "").toUpperCase() === refUpper ||
                  e.expenseId.toUpperCase() === refUpper)) ||
              Math.abs(Number(e.amount) - amt) < 0.01
          );
          if (expMatch) {
            status = "MATCHED";
            matchedResourceType = "EXPENSE";
            matchedResourceId = expMatch.id;
            autoMatched++;
            await prisma.expense.update({
              where: { id: expMatch.id },
              data: { status: "Reconciled" },
            });
          } else {
            const spMatch = supplierPayments.find(
              (s) =>
                (refUpper && (s.reference || "").toUpperCase() === refUpper) ||
                Math.abs(Number(s.amount) - amt) < 0.01
            );
            if (spMatch) {
              status = "MATCHED";
              matchedResourceType = "SUPPLIER_PAYMENT";
              matchedResourceId = spMatch.id;
              autoMatched++;
            }
          }
        }

        const created = await prisma.bankStatementLine.create({
          data: {
            companyId,
            batchId,
            statementDate: new Date(line.statementDate),
            description: line.description.trim(),
            reference: line.reference?.trim() || null,
            amount: amt,
            direction: line.direction,
            channel,
            status,
            matchedResourceType,
            matchedResourceId,
            ...(status === "MATCHED" && {
              reconciledById: context.user?.id || null,
              reconciledAt: new Date(),
            }),
          },
        });
        createdLines.push(created);
      }

      return formatResponse(
        true,
        { batchId, importedCount: createdLines.length, autoMatchedCount: autoMatched },
        `Imported ${createdLines.length} statement lines (${autoMatched} auto-matched)`,
        201
      );
    }

    if (body.action === "MATCH") {
      if (!body.lineId || !body.matchedResourceType || !body.matchedResourceId) {
        return formatResponse(false, null, "lineId, matchedResourceType, and matchedResourceId are required", 400);
      }
      const line = await prisma.bankStatementLine.findFirst({ where: { id: body.lineId, companyId } });
      if (!line) return formatResponse(false, null, "Statement line not found", 404);

      if (body.matchedResourceType === "EXPENSE") {
        await prisma.expense.updateMany({
          where: { id: body.matchedResourceId, companyId },
          data: { status: "Reconciled" },
        });
      }

      const updated = await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: {
          status: "MATCHED",
          matchedResourceType: body.matchedResourceType,
          matchedResourceId: body.matchedResourceId,
          reconciledById: context.user?.id || null,
          reconciledAt: new Date(),
        },
      });
      return formatResponse(true, { line: updated }, "Statement line matched", 200);
    }

    if (body.action === "IGNORE") {
      if (!body.lineId) return formatResponse(false, null, "lineId is required", 400);
      const line = await prisma.bankStatementLine.findFirst({ where: { id: body.lineId, companyId } });
      if (!line) return formatResponse(false, null, "Statement line not found", 404);

      const updated = await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: { status: "IGNORED", reconciledById: context.user?.id || null, reconciledAt: new Date() },
      });
      return formatResponse(true, { line: updated }, "Statement line ignored", 200);
    }

    return formatResponse(false, null, "Unsupported action", 400);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["finance.transactions"], companyRecords: { matchedResourceId: ["expense", "invoice", "payment", "journalEntry", "supplierBill", "customerOrder"], batchId: "bankReconciliationBatch" },
  }
);
