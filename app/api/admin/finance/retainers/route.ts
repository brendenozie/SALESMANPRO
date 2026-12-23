import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { roundMoney } from "@/lib/finance/accountingEngine";
import { postRetainerToLedger } from "@/lib/finance/autoPostLedger";
import { isValidObjectId } from "@/lib/auth/tenantScope";

const retainerActionSchema = z.object({
  clientId: objectIdSchema,
  action: z.enum(["DEPOSIT", "DRAW_DOWN", "REFUND"]),
  amount: z.union([z.number(), z.string()]),
  reference: z.string().trim().optional().nullable(),
  invoiceId: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId!;
    const [company, retainers, transactions, clients] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }),
      prisma.clientRetainer.findMany({
        where: { companyId },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
      prisma.retainerTransaction.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.client.findMany({
        where: { companyId },
        include: { user: { select: { name: true, email: true } } },
        take: 200,
      }),
    ]);

    const clientMap = new Map(
      clients.map((c) => [
        c.id,
        { name: c.user?.name || "Client", email: c.user?.email || null },
      ])
    );

    const enrichedRetainers = retainers.map((r) => ({
      ...r,
      clientName: clientMap.get(r.clientId)?.name || "Client",
      clientEmail: clientMap.get(r.clientId)?.email || null,
    }));

    const totalTrustLiability = roundMoney(
      retainers.reduce((sum, r) => sum + Number(r.balance || 0), 0)
    );

    return formatResponse(
      true,
      {
        currency: company?.currency || "KES",
        totalTrustLiability,
        retainers: enrichedRetainers,
        transactions: transactions.map((t) => ({
          ...t,
          clientName: clientMap.get(t.clientId)?.name || "Client",
        })),
        clients: clients.map((c) => ({
          id: c.id,
          name: c.user?.name || "Client",
          email: c.user?.email || null,
        })),
      },
      "Client retainers & trust balances retrieved",
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { clientId: "client", invoiceId: "invoice", retainerId: "clientRetainer" },
  }
);

export const POST = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, retainerActionSchema);
    if (!parsed.success) return parsed.response;
    const { clientId, action, amount, reference, invoiceId, description } = parsed.data;

    const amt = roundMoney(Number(amount));
    if (amt <= 0) {
      return formatResponse(false, null, "Amount must be greater than zero", 400);
    }

    const [client, company] = await Promise.all([
      prisma.client.findFirst({
        where: { id: clientId, companyId },
        include: { user: { select: { name: true } } },
      }),
      prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }),
    ]);

    if (!client) {
      return formatResponse(false, null, "Client not found in this organization", 404);
    }

    let retainer = await prisma.clientRetainer.findUnique({
      where: { companyId_clientId: { companyId, clientId } },
    });

    if (!retainer) {
      retainer = await prisma.clientRetainer.create({
        data: {
          companyId,
          clientId,
          currency: company?.currency || "KES",
          balance: 0,
          totalDeposited: 0,
          totalDrawn: 0,
          status: "ACTIVE",
        },
      });
    }

    if ((action === "DRAW_DOWN" || action === "REFUND") && retainer.balance < amt) {
      return formatResponse(
        false,
        null,
        `Insufficient trust retainer balance (${retainer.currency} ${retainer.balance.toLocaleString()})`,
        400
      );
    }

    if (action === "DRAW_DOWN" && invoiceId) {
      if (!isValidObjectId(invoiceId)) {
        return formatResponse(false, null, "Invalid invoiceId", 400);
      }
      const inv = await prisma.invoice.findFirst({ where: { id: invoiceId, companyId } });
      if (!inv) {
        return formatResponse(false, null, "Invoice not found in this organization", 404);
      }
      const newPaid = roundMoney(Number(inv.amountPaid || 0) + amt);
      const newDue = Math.max(0, roundMoney(Number(inv.amount || 0) - newPaid));
      await prisma.invoice.update({
        where: { id: inv.id },
        data: {
          amountPaid: newPaid,
          amountDue: newDue,
          status: newDue === 0 ? "PAID" : "PARTIALLY_PAID",
        },
      });
    }

    const updatedRetainer = await prisma.clientRetainer.update({
      where: { id: retainer.id },
      data: {
        balance:
          action === "DEPOSIT"
            ? roundMoney(retainer.balance + amt)
            : roundMoney(retainer.balance - amt),
        ...(action === "DEPOSIT" && {
          totalDeposited: roundMoney(retainer.totalDeposited + amt),
        }),
        ...(action === "DRAW_DOWN" && {
          totalDrawn: roundMoney(retainer.totalDrawn + amt),
        }),
      },
    });

    const tx = await prisma.retainerTransaction.create({
      data: {
        retainerId: retainer.id,
        companyId,
        clientId,
        type: action,
        amount: amt,
        reference: reference || null,
        invoiceId: invoiceId && isValidObjectId(invoiceId) ? invoiceId : null,
        description:
          description ||
          `${action.replace("_", " ")} for ${client.user?.name || "Client"}`,
        createdById: context.user?.id || null,
      },
    });

    await postRetainerToLedger({
      companyId,
      userId: context.user?.id,
      amount: amt,
      type: action,
      sourceId: tx.id,
      description: `Trust Retainer ${action.replace("_", " ")}: ${client.user?.name || "Client"}`,
      reference: reference || undefined,
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: `RETAINER_${action}`,
          userId: context.user?.id,
          details: JSON.stringify({
            companyId,
            clientId,
            retainerId: retainer.id,
            amount: amt,
            newBalance: updatedRetainer.balance,
          }),
        },
      });
    } catch {}

    return formatResponse(true, { retainer: updatedRetainer, transaction: tx }, "Retainer transaction recorded", 201);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["finance.transactions"], companyRecords: { clientId: "client", invoiceId: "invoice", retainerId: "clientRetainer" },
  }
);
