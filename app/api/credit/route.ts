import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { hasAnyPermission } from "@/lib/rbac/authorize";
import { createPOSCustomer } from "@/lib/pos/posCustomerService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
// ─── GET /api/credit?companyId=&consumerId= ──────────────────────────────────
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    const consumerId = req.nextUrl.searchParams.get("consumerId");
    const phone = req.nextUrl.searchParams.get("phone");

    if (!companyId) {
      return NextResponse.json({ error: "companyId required" }, { status: 400 });
    }

    try {
      // Lookup single consumer account
      if (consumerId || phone) {
        let cid = consumerId;
        if (!cid && phone) {
          const consumer = await prisma.consumer.findFirst({
            where: { companyId, user: { phone } },
            select: { id: true },
          });
          cid = consumer?.id ?? null;
        }
        if (!cid) return NextResponse.json({ error: "Consumer not found" }, { status: 404 });

        const account = await prisma.customerCreditAccount.findUnique({
          where: { companyId_consumerId: { companyId, consumerId: cid } },
          include: {
            consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
            transactions: { orderBy: { createdAt: "desc" }, take: 30 },
          },
        });
        return NextResponse.json({ account });
      }

      // List all accounts for company
      const rawPage = parseInt(req.nextUrl.searchParams.get("page") ?? "1", 10);
      const page = Math.max(1, isNaN(rawPage) ? 1 : rawPage);
      const limit = 25;
      const [accounts, total, totalOverdue] = await Promise.all([
        prisma.customerCreditAccount.findMany({
          where: { companyId },
          include: {
            consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
          },
          orderBy: { updatedAt: "desc" },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.customerCreditAccount.count({ where: { companyId } }),
        prisma.customerCreditAccount.aggregate({
          where: { companyId, currentBalance: { lt: 0 } },
          _sum: { currentBalance: true },
        }),
      ]);

      return NextResponse.json({
        accounts,
        total,
        page,
        totalOwed: Math.abs(totalOverdue._sum.currentBalance ?? 0),
      });
    } catch (e: any) {
      console.error("[CREDIT_GET_ERROR]", e);
      return NextResponse.json({ error: "Failed to fetch credit accounts" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "finance.view", "finance.transactions", "pos.access"] },
);

// ─── POST /api/credit ────────────────────────────────────────────────────────
// Create or update a credit account; record transactions (TOP_UP, REPAYMENT, PURCHASE)
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const parsed_body = await parseJsonBody(req, requestPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const companyId = context.companyId;
      const {
        action,
        consumerId,
        newCustomer,
        phone,
        amount,
        orderId,
        reference,
        description,
        creditLimit,
        paymentTermDays,
        notes,
      } = body;

      if (!companyId) return NextResponse.json({ error: "companyId required" }, { status: 400 });

      // Selling on credit and taking a repayment happen at the register. Limits and balances are not set there.
      if (action !== "PURCHASE" && action !== "REPAYMENT" && !hasAnyPermission(context.authContext, ["customers.edit", "finance.transactions"])) {
        return NextResponse.json({ error: "Changing a credit limit or balance needs the customer or finance permission" }, { status: 403 });
      }

      if (action === "OPEN_ACCOUNT" || action === "UPDATE_LIMIT") {
        let targetConsumerId = consumerId;

        // Case A: Create brand new client/consumer from provided information
        if (!targetConsumerId && newCustomer?.name) {
          const created = await createPOSCustomer({
            companyId,
            name: newCustomer.name,
            phone: newCustomer.phone || phone,
            email: newCustomer.email,
            address: newCustomer.address,
            notes: newCustomer.notes || notes,
          });
          targetConsumerId = created.customer.consumerId;
        }

        // Case B: If targetConsumerId is missing but a phone was provided
        if (!targetConsumerId && phone) {
          const found = await prisma.consumer.findFirst({
            where: { companyId, user: { phone } },
            select: { id: true },
          });
          if (found) {
            targetConsumerId = found.id;
          } else {
            const created = await createPOSCustomer({
              companyId,
              name: body.customerName || `Customer ${phone}`,
              phone,
            });
            targetConsumerId = created.customer.consumerId;
          }
        }

        // Case C: If targetConsumerId is not a 24-character hex ObjectId (e.g. phone passed as consumerId)
        if (targetConsumerId && !/^[0-9a-fA-F]{24}$/.test(targetConsumerId)) {
          const phoneCandidate = targetConsumerId;
          const found = await prisma.consumer.findFirst({
            where: { companyId, user: { phone: phoneCandidate } },
            select: { id: true },
          });
          if (found) {
            targetConsumerId = found.id;
          } else {
            const created = await createPOSCustomer({
              companyId,
              name: body.customerName || `Customer ${phoneCandidate}`,
              phone: phoneCandidate,
            });
            targetConsumerId = created.customer.consumerId;
          }
        }

        // Case D: If targetConsumerId is an ObjectId, verify if it's Consumer.id or User.id
        if (targetConsumerId && /^[0-9a-fA-F]{24}$/.test(targetConsumerId)) {
          const isConsumer = await prisma.consumer.findUnique({
            where: { id: targetConsumerId },
            select: { id: true, companyId: true },
          });
          if (!isConsumer || isConsumer.companyId !== companyId) {
            const byUser = await prisma.consumer.findFirst({
              where: { companyId, userId: targetConsumerId },
              select: { id: true },
            });
            if (byUser) {
              targetConsumerId = byUser.id;
            } else if (isConsumer && isConsumer.companyId !== companyId) {
              return NextResponse.json({ error: "Forbidden: Consumer belongs to another tenant" }, { status: 403 });
            }
          }
        }

        if (!targetConsumerId) {
          return NextResponse.json(
            { error: "Could not resolve or create client profile. Please select an existing client or enter client details." },
            { status: 400 },
          );
        }

        const account = await prisma.customerCreditAccount.upsert({
          where: { companyId_consumerId: { companyId, consumerId: targetConsumerId } },
          update: {
            creditLimit: creditLimit != null ? Number(creditLimit) : undefined,
            paymentTermDays: paymentTermDays != null ? Number(paymentTermDays) : undefined,
            notes: notes ?? undefined,
          },
          create: {
            companyId,
            consumerId: targetConsumerId,
            creditLimit: creditLimit != null ? Number(creditLimit) : 0,
            paymentTermDays: paymentTermDays != null ? Number(paymentTermDays) : 30,
            notes,
          },
          include: {
            consumer: {
              include: {
                user: { select: { name: true, email: true, phone: true } },
              },
            },
            transactions: { orderBy: { createdAt: "desc" }, take: 10 },
          },
        });

        return NextResponse.json({ account });
      }

      if (!consumerId) return NextResponse.json({ error: "consumerId required" }, { status: 400 });

      const allowedTxActions = new Set(["PURCHASE", "TOP_UP", "REPAYMENT", "ADJUSTMENT", "REFUND"]);
      const numericAmount = Number(amount);
      if (!action || !allowedTxActions.has(action) || !Number.isFinite(numericAmount) || numericAmount <= 0) {
        return NextResponse.json({ error: "Valid action and positive amount required" }, { status: 400 });
      }

      const account = await prisma.customerCreditAccount.findUnique({
        where: { companyId_consumerId: { companyId, consumerId } },
      });
      if (!account) return NextResponse.json({ error: "No credit account found for this consumer" }, { status: 404 });

      const delta = action === "PURCHASE" ? -Math.abs(numericAmount) : Math.abs(numericAmount);
      const newBalance = account.currentBalance + delta;

      if (action === "PURCHASE") {
        const available = account.creditLimit + account.currentBalance;
        if (Math.abs(delta) > available + 0.001) {
          return NextResponse.json({ error: `Credit limit exceeded. Available: KES ${available.toFixed(2)}` }, { status: 400 });
        }
      }

      const [tx, updated] = await prisma.$transaction([
        prisma.creditTransaction.create({
          data: {
            companyId,
            accountId: account.id,
            consumerId,
            orderId: orderId ?? null,
            txType: action,
            amount: delta,
            balanceBefore: account.currentBalance,
            balanceAfter: newBalance,
            reference: reference ?? null,
            description: description ?? null,
            dueDate:
              action === "PURCHASE" && account.paymentTermDays
                ? new Date(Date.now() + account.paymentTermDays * 86_400_000)
                : null,
          },
        }),
        prisma.customerCreditAccount.update({
          where: { id: account.id },
          data: { currentBalance: newBalance, updatedAt: new Date() },
        }),
      ]);

      return NextResponse.json({ transaction: tx, account: updated });
    } catch (e: any) {
      console.error("[CREDIT_POST_ERROR]", e);
      return NextResponse.json({ error: "Failed to process credit operation" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "finance.transactions", "pos.access", "pos.create_sale", "orders.create"] },
);
