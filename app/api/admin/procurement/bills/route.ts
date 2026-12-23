import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { SupplierBillStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const payBillSchema = z.object({
  billId: objectIdSchema,
  amount: z.coerce.number().positive("Positive payment amount is required"),
  paymentMethod: z.string().trim().optional(),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

export const GET = withApiHandler(
  async (req: Request, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const companyId = context.companyId;
      const status = searchParams.get("status");

      if (!companyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      const where: any = { companyId };
      if (status && status !== "All") {
        where.status = status as SupplierBillStatus;
      }

      const bills = await prisma.supplierBill.findMany({
        where,
        include: {
          supplier: {
            select: { id: true, name: true, phone: true, email: true },
          },
          purchaseOrder: {
            select: { id: true, poNumber: true },
          },
          payments: {
            orderBy: { paidAt: "desc" },
            take: 25,
          },
        },
        orderBy: { dueDate: "asc" },
        take: 200,
      });

      return formatResponse(true, bills, "Supplier bills fetched successfully", 200);
    } catch (error: any) {
      console.error("Fetch bills error:", error);
      return formatResponse(false, null, "Failed to fetch bills", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { billId: "supplierBill", supplierId: "supplier" } },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized companyId is required", 400);
      }

      const parsed = await parseJsonBody(req, payBillSchema);
      if (!parsed.success) return parsed.response;

      const { billId, amount: paymentAmount, paymentMethod = "BANK", reference, notes } = parsed.data;

      const bill = await prisma.supplierBill.findFirst({
        where: { id: billId, companyId },
        include: { supplier: true },
      });

      if (!bill) {
        return formatResponse(false, null, "Supplier bill not found", 404);
      }

      const due = bill.amountDue ?? bill.amount - (bill.amountPaid || 0);
      if (paymentAmount > due + 0.005) {
        return formatResponse(false, null, `This bill has only ${due.toLocaleString()} left to pay`, 400);
      }

      const result = await prisma.$transaction(async (tx) => {
        const payment = await tx.supplierPayment.create({
          data: {
            billId,
            amount: paymentAmount,
            paymentMethod,
            reference: reference || null,
            paidAt: new Date(),
            notes: notes || null,
          },
        });

        const newAmountPaid = Math.round(((bill.amountPaid || 0) + paymentAmount + Number.EPSILON) * 100) / 100;
        const newAmountDue = Math.max(0, Math.round(((bill.amount - newAmountPaid) + Number.EPSILON) * 100) / 100);
        const newStatus = newAmountDue === 0 ? "PAID" : "PARTIALLY_PAID";

        const updatedBill = await tx.supplierBill.update({
          where: { id: billId },
          data: {
            amountPaid: newAmountPaid,
            amountDue: newAmountDue,
            status: newStatus as SupplierBillStatus,
          },
        });

        await tx.supplier.update({
          where: { id: bill.supplierId },
          data: {
            outstandingBalance: {
              decrement: paymentAmount,
            },
          },
        });

        return { payment, updatedBill };
      });

      return formatResponse(true, result, "Supplier payment recorded successfully", 201);
    } catch (error: any) {
      console.error("Record supplier payment error:", error);
      return formatResponse(false, null, "Failed to record payment", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { billId: "supplierBill", supplierId: "supplier" } },
);
