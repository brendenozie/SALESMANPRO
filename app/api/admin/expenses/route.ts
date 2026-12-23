import { checkSegregationAndThreshold } from "@/lib/finance/governance";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { appendSyncChange } from "@/lib/sync/changeLogService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }
      const { searchParams } = new URL(req.url);
      const category = searchParams.get("category");
      const status = searchParams.get("status");
      const search = searchParams.get("search");
      const startDate = searchParams.get("startDate");
      const endDate = searchParams.get("endDate");
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

    const where: any = { companyId };

    if (category && category !== "All") {
      where.category = category;
    }

    if (status && status !== "All") {
      where.status = status;
    }

    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        where.date.gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.date.lte = end;
      }
    }

    if (search?.trim()) {
      where.OR = [
        { description: { contains: search.trim(), mode: "insensitive" } },
        { vendor: { contains: search.trim(), mode: "insensitive" } },
        { expenseId: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const [expenses, total] = await Promise.all([
      prisma.expense.findMany({
        where,
        orderBy: { date: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.expense.count({ where }),
    ]);

    const totalAmount = await prisma.expense.aggregate({
      where,
      _sum: { amount: true },
    });

    return formatResponse(
      true,
      {
        expenses,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        totalAmount: totalAmount._sum.amount || 0,
      },
      "Expenses fetched successfully",
      200
    );
  } catch (error) {
    console.error("Fetch expenses error:", error);
    return formatResponse(false, null, "Failed to fetch expenses", 500);
  }
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

    if (!body.category || !body.description || body.amount === undefined) {
      return formatResponse(false, null, "Category, description, and amount are required", 400);
    }

    if (body.expenseId) {
      const taken = await prisma.expense.findUnique({ where: { expenseId: String(body.expenseId) }, select: { companyId: true } });
      if (taken && taken.companyId !== companyId) return formatResponse(false, null, "This expense number is already in use", 409);
    }
    const expenseId = body.expenseId || `EXP-${Date.now().toString().slice(-6)}`;
    const parsedAmount = parseFloat(body.amount);
    const parsedTax = body.taxAmount !== undefined ? parseFloat(body.taxAmount) : 0;

    // Recording an expense as already approved or paid must not skip the approval limit.
    let status = body.status || "Paid";
    if (["Approved", "Processing", "Paid", "Reconciled"].includes(status)) {
      const check = await checkSegregationAndThreshold({
        companyId,
        actorUserId: context.user?.id,
        actorRole: context.user?.role,
        actorPermissions: context.permissions,
        amount: parsedAmount,
        kind: "EXPENSE",
      });
      if (!check.allowed) status = "Pending Approval";
    }

    const expense = await prisma.expense.upsert({
      where: { expenseId },
      update: {},
      create: {
        expenseId,
        category: body.category,
        description: body.description,
        vendor: body.vendor || "N/A",
        amount: parsedAmount,
        taxAmount: parsedTax,
        paymentMethod: body.paymentMethod || "CASH",
        reference: body.reference || null,
        costCenter: body.costCenter || "Operations",
        approvedBy: context.permissions?.includes("finance.approve") ? body.approvedBy || null : null,
        createdById: context.user?.id || null,
        isRecurring: Boolean(body.isRecurring),
        status,
        date: body.date ? new Date(body.date) : new Date(),
        receiptUrl: body.receiptUrl || null,
        notes: body.notes || null,
        companyId,
      },
    });

    await appendSyncChange({
      companyId,
      entityType: "EXPENSE",
      entityId: expense.id,
      changeType: "CREATED",
      payload: expense,
      actorId: context.user?.id || null,
    }).catch(() => null);

    try {
      await cacheDel(`tenant:${companyId}:expenses:*`);
      await cacheDel(`admin:expenses:*`);
    } catch {}

    return formatResponse(true, expense, "Expense recorded successfully", 201);
  } catch (error) {
    console.error("Create expense error:", error);
    return formatResponse(false, null, "Failed to record expense", 500);
  }
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"] }
);