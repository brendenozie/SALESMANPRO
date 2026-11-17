import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";
import { autoPostToLedger } from "@/lib/finance/autoPostLedger";
import { NextRequest } from "next/server";

const ALLOWED_EXPENSE_TRANSITIONS: Record<string, string[]> = {
  Draft: ["Pending Approval", "Submitted", "Cancelled"],
  Submitted: ["Pending Approval", "Approved", "Rejected", "Cancelled"],
  "Pending Approval": ["Approved", "Rejected", "Processing", "Cancelled"],
  Processing: ["Approved", "Paid", "Rejected", "Cancelled"],
  Approved: ["Paid", "Reconciled", "Cancelled"],
  Rejected: ["Pending Approval", "Submitted", "Draft", "Cancelled"],
  Paid: ["Reconciled"],
  Reconciled: [],
  Cancelled: [],
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await verifyAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid expense ID", 400);
    }

    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) {
      return formatResponse(false, null, "Expense not found", 404);
    }

    const tenantScope = await resolveAuthorizedCompany(authUser, expense.companyId);
    if (!tenantScope.authorized) {
      return formatResponse(
        false,
        null,
        tenantScope.error || "Forbidden: Tenant isolation check failed",
        tenantScope.status || 403
      );
    }

    return formatResponse(true, expense, "Expense retrieved successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, error?.message || "Failed to fetch expense", 500);
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return PATCH(req, { params });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(req);
    const authUser = authResult.user;
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid expense ID", 400);
    }

    const body = await req.json();
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      return formatResponse(false, null, "Expense not found", 404);
    }

    const tenantScope = await resolveAuthorizedCompany(authResult, existing.companyId);
    if (!tenantScope.authorized || !authUser) {
      return formatResponse(
        false,
        null,
        tenantScope.error || "Forbidden: Tenant isolation check failed",
        tenantScope.status || 403
      );
    }

    // Validate status transition if status is changing
    if (body.status && body.status !== existing.status) {
      const allowedNext = ALLOWED_EXPENSE_TRANSITIONS[existing.status] || [];
      if (!allowedNext.includes(body.status)) {
        return formatResponse(
          false,
          null,
          `Invalid expense status transition from "${existing.status}" to "${body.status}"`,
          400
        );
      }
    }

    const isApprovalAction =
      body.status === "Approved" || body.status === "Rejected" || body.status === "Paid";

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        ...(body.category && { category: body.category }),
        ...(body.description && { description: body.description }),
        ...(body.vendor && { vendor: body.vendor }),
        ...(body.amount !== undefined && { amount: parseFloat(body.amount) }),
        ...(body.taxAmount !== undefined && { taxAmount: parseFloat(body.taxAmount) }),
        ...(body.paymentMethod && { paymentMethod: body.paymentMethod }),
        ...(body.reference !== undefined && { reference: body.reference }),
        ...(body.status && { status: body.status }),
        ...(isApprovalAction
          ? { approvedBy: authUser.name || authUser.email || authUser.id }
          : body.approvedBy !== undefined
            ? { approvedBy: body.approvedBy }
            : {}),
        ...(body.date && { date: new Date(body.date) }),
        ...(body.receiptUrl !== undefined && { receiptUrl: body.receiptUrl }),
        ...(body.notes !== undefined && { notes: body.notes }),
      },
    });

    if (body.status === "Paid" && existing.status !== "Paid") {
      try {
        await autoPostToLedger({
          companyId: existing.companyId,
          userId: authUser.id,
          amount: updated.amount,
          description: `Expense paid (${updated.category}): ${updated.description}`,
          reference: updated.expenseId,
          sourceType: "EXPENSE_PAID",
          sourceId: updated.id,
        });
      } catch (e) {}
    }

    if (body.status && body.status !== existing.status) {
      try {
        await prisma.auditLog.create({
          data: {
            action: `EXPENSE_STATUS_${body.status.toUpperCase().replace(/\s+/g, "_")}`,
            userId: authUser.id,
            details: JSON.stringify({
              companyId: existing.companyId,
              expenseId: existing.expenseId,
              previousStatus: existing.status,
              newStatus: body.status,
              amount: updated.amount,
            }),
          },
        });
      } catch (e) { }
    }

    try {
      await cacheDel(`tenant:${existing.companyId}:expenses:*`);
      await cacheDel(`admin:expenses:*`);
    } catch (e) { }

    return formatResponse(true, updated, "Expense updated successfully", 200);
  } catch (error: any) {
    console.error("Update expense error:", error);
    return formatResponse(false, null, error?.message || "Failed to update expense", 500);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(req);
    const authUser = authResult.user;
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid expense ID", 400);
    }

    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      return formatResponse(false, null, "Expense not found", 404);
    }

    const tenantScope = await resolveAuthorizedCompany(authResult, existing.companyId);
    if (!tenantScope.authorized || !authUser) {
      return formatResponse(
        false,
        null,
        tenantScope.error || "Forbidden: Tenant isolation check failed",
        tenantScope.status || 403
      );
    }

    if (existing.status === "Paid" || existing.status === "Reconciled") {
      return formatResponse(
        false,
        null,
        "Cannot delete a paid or reconciled expense record",
        400
      );
    }

    await prisma.expense.delete({
      where: { id },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "EXPENSE_DELETED",
          userId: authUser.id,
          details: JSON.stringify({
            companyId: existing.companyId,
            expenseId: existing.expenseId,
            amount: existing.amount,
          }),
        },
      });
    } catch (e) { }

    try {
      await cacheDel(`tenant:${existing.companyId}:expenses:*`);
      await cacheDel(`admin:expenses:*`);
    } catch (e) { }

    return formatResponse(true, null, "Expense deleted successfully", 200);
  } catch (error: any) {
    console.error("Delete expense error:", error);
    return formatResponse(false, null, error?.message || "Failed to delete expense", 500);
  }
}
