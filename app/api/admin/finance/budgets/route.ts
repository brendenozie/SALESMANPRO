import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { roundMoney } from "@/lib/finance/accountingEngine";

const createBudgetSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
  category: z.string().trim().min(1, "category is required"),
  department: z.string().trim().optional(),
  period: z.string().trim().min(1, "period is required"),
  startDate: z.string().min(1, "startDate is required"),
  endDate: z.string().min(1, "endDate is required"),
  allocatedAmount: z.union([z.number(), z.string()]),
  alertThresholdPct: z.union([z.number(), z.string()]).optional(),
  notes: z.string().trim().optional().nullable(),
});

const patchBudgetSchema = z.object({
  id: objectIdSchema,
  allocatedAmount: z.union([z.number(), z.string()]).optional(),
  status: z.string().trim().optional(),
  alertThresholdPct: z.union([z.number(), z.string()]).optional(),
  notes: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const [budgets, expenses] = await Promise.all([
        prisma.budget.findMany({
          where: { companyId },
          orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
          take: 200,
        }),
        prisma.expense.findMany({
          where: {
            companyId,
            status: { in: ["Approved", "Paid", "Reconciled"] },
          },
          select: { category: true, costCenter: true, amount: true, date: true },
          take: 2000,
        }),
      ]);

      const enriched = budgets.map((b) => {
        const actualSpent = roundMoney(
          expenses
            .filter((e) => {
              const d = new Date(e.date);
              const inRange = d >= new Date(b.startDate) && d <= new Date(b.endDate);
              const matchesCat =
                b.category.toLowerCase() === "all" ||
                e.category.toLowerCase() === b.category.toLowerCase();
              return inRange && matchesCat;
            })
            .reduce((s, e) => s + Number(e.amount || 0), 0)
        );

        const allocated = roundMoney(Number(b.allocatedAmount || 0));
        const remaining = roundMoney(allocated - actualSpent);
        const utilizationPct = allocated > 0 ? roundMoney((actualSpent / allocated) * 100) : 0;
        const alertState =
          utilizationPct >= 100
            ? "OVER_BUDGET"
            : utilizationPct >= Number(b.alertThresholdPct || 80)
              ? "APPROACHING_LIMIT"
              : "ON_TRACK";

        return {
          ...b,
          actualSpent,
          remaining,
          utilizationPct,
          alertState,
        };
      });

      return formatResponse(true, { budgets: enriched }, "Budgets retrieved", 200);
    } catch (error) {
      console.error("Budgets GET error:", error);
      return formatResponse(false, null, "Failed to load budgets", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { budgetId: "budget" } }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, createBudgetSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { name, category, department, period, startDate, endDate, allocatedAmount, alertThresholdPct, notes } =
        parsed.data;

      const parsedAmount = roundMoney(parseFloat(String(allocatedAmount)));
      if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
        return formatResponse(false, null, "allocatedAmount must be greater than zero", 400);
      }

      const budget = await prisma.budget.create({
        data: {
          companyId,
          name,
          category,
          department: department || "General",
          period,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          allocatedAmount: parsedAmount,
          alertThresholdPct: alertThresholdPct !== undefined ? Number(alertThresholdPct) : 80,
          status: "ACTIVE",
          notes: notes ?? null,
        },
      });

      try {
        await prisma.auditLog.create({
          data: {
            action: "BUDGET_CREATED",
            userId: context.user?.id,
            details: JSON.stringify({ companyId, budgetId: budget.id, name: budget.name, allocatedAmount: parsedAmount }),
          },
        });
      } catch {}

      return formatResponse(true, { budget }, "Budget created", 201);
    } catch (error) {
      console.error("Budgets POST error:", error);
      return formatResponse(false, null, "Failed to create budget", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { budgetId: "budget" } }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, patchBudgetSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { id, allocatedAmount, status, alertThresholdPct, notes } = parsed.data;

      const existing = await prisma.budget.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Budget not found", 404);
      }

      const updated = await prisma.budget.update({
        where: { id },
        data: {
          ...(allocatedAmount !== undefined && { allocatedAmount: roundMoney(parseFloat(String(allocatedAmount))) }),
          ...(status && { status }),
          ...(alertThresholdPct !== undefined && { alertThresholdPct: Number(alertThresholdPct) }),
          ...(notes !== undefined && { notes }),
        },
      });

      return formatResponse(true, { budget: updated }, "Budget updated", 200);
    } catch (error) {
      console.error("Budgets PATCH error:", error);
      return formatResponse(false, null, "Failed to update budget", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { budgetId: "budget" } }
);
