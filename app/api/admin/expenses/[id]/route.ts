import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { autoPostToLedger } from "@/lib/finance/autoPostLedger";
import { checkSegregationAndThreshold } from "@/lib/finance/governance";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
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

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid expense ID", 400);
      }

      const expense = await prisma.expense.findFirst({ where: { id, companyId } });
      if (!expense) {
        return formatResponse(false, null, "Expense not found", 404);
      }

      return formatResponse(true, expense, "Expense retrieved successfully", 200);
    } catch (error) {
      console.error("Fetch expense error:", error);
      return formatResponse(false, null, "Failed to fetch expense", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "expense" } }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const authUser = context.user;
      if (!companyId || !authUser) {
        return formatResponse(false, null, "Unauthorized", 401);
      }
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid expense ID", 400);
      }

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const existing = await prisma.expense.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Expense not found", 404);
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

    const settled = existing.status === "Approved" || existing.status === "Paid";
    if (settled && body.amount !== undefined && parseFloat(body.amount) !== existing.amount && !context.permissions?.includes("finance.approve")) {
      return formatResponse(false, null, "Only someone who can approve expenses may change the amount of an approved one", 403);
    }

    const isApprovalAction =
      body.status === "Approved" || body.status === "Rejected" || body.status === "Paid";

    if (isApprovalAction) {
      const sod = await checkSegregationAndThreshold({
        companyId,
        actorUserId: authUser.id,
        actorRole: authUser.role,
        actorPermissions: context.permissions,
        createdById: existing.createdById,
        // The larger of the two, so raising the amount while approving is caught.
        amount: Math.max(existing.amount, body.amount !== undefined ? parseFloat(body.amount) || 0 : 0),
        kind: "EXPENSE",
      });
      if (!sod.allowed) {
        return formatResponse(false, null, sod.message, sod.status);
      }
    }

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
          : body.approvedBy !== undefined && context.permissions?.includes("finance.approve")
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
  } catch (error) {
    console.error("Update expense error:", error);
    return formatResponse(false, null, "Failed to update expense", 500);
  }
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "expense" } }
);

export const PUT = PATCH;

export const DELETE = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      const authUser = context.user;
      if (!companyId || !authUser) {
        return formatResponse(false, null, "Unauthorized", 401);
      }
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid expense ID", 400);
      }

      const existing = await prisma.expense.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Expense not found", 404);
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
  } catch (error) {
    console.error("Delete expense error:", error);
    return formatResponse(false, null, "Failed to delete expense", 500);
  }
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "expense" } }
);
