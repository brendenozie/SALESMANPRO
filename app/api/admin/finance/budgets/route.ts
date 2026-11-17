import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { roundMoney } from "@/lib/finance/accountingEngine";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const budgets = await prisma.budget.findMany({
      where: { companyId },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    });

    // Compute real actuals from approved/paid expenses in each budget's date range & category
    const expenses = await prisma.expense.findMany({
      where: {
        companyId,
        status: { in: ["Approved", "Paid", "Reconciled"] },
      },
      select: { category: true, costCenter: true, amount: true, date: true },
    });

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
  } catch (error: any) {
    console.error("Budgets GET error:", error);
    return formatResponse(false, null, error?.message || "Failed to load budgets", 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { name, category, department, period, startDate, endDate, allocatedAmount, alertThresholdPct, notes } = body;
    if (!name || !category || !period || !startDate || !endDate || allocatedAmount === undefined) {
      return formatResponse(
        false,
        null,
        "name, category, period, startDate, endDate, and allocatedAmount are required",
        400
      );
    }

    const parsedAmount = roundMoney(parseFloat(allocatedAmount));
    if (parsedAmount <= 0) {
      return formatResponse(false, null, "allocatedAmount must be greater than zero", 400);
    }

    const budget = await prisma.budget.create({
      data: {
        companyId,
        name: String(name).trim(),
        category: String(category).trim(),
        department: department ? String(department).trim() : "General",
        period: String(period).trim(),
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        allocatedAmount: parsedAmount,
        alertThresholdPct: alertThresholdPct !== undefined ? Number(alertThresholdPct) : 80,
        status: "ACTIVE",
        notes: notes ? String(notes).trim() : null,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "BUDGET_CREATED",
          userId: auth.userId,
          details: JSON.stringify({ companyId, budgetId: budget.id, name: budget.name, allocatedAmount: parsedAmount }),
        },
      });
    } catch (e) {}

    return formatResponse(true, { budget }, "Budget created", 201);
  } catch (error: any) {
    console.error("Budgets POST error:", error);
    return formatResponse(false, null, error?.message || "Failed to create budget", 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { id, allocatedAmount, status, alertThresholdPct, notes } = body;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid budget id is required", 400);
    }

    const existing = await prisma.budget.findFirst({ where: { id, companyId } });
    if (!existing) {
      return formatResponse(false, null, "Budget not found", 404);
    }

    const updated = await prisma.budget.update({
      where: { id },
      data: {
        ...(allocatedAmount !== undefined && { allocatedAmount: roundMoney(parseFloat(allocatedAmount)) }),
        ...(status && { status }),
        ...(alertThresholdPct !== undefined && { alertThresholdPct: Number(alertThresholdPct) }),
        ...(notes !== undefined && { notes }),
      },
    });

    return formatResponse(true, { budget: updated }, "Budget updated", 200);
  } catch (error: any) {
    return formatResponse(false, null, error?.message || "Failed to update budget", 500);
  }
}
