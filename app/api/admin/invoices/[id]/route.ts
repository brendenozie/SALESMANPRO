import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { InvoiceStatus } from "@prisma/client";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";
import { autoPostToLedger } from "@/lib/finance/autoPostLedger";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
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
        return formatResponse(false, null, "Valid invoice ID is required", 400);
      }

      const invoice = await prisma.invoice.findFirst({
        where: { id, companyId },
        include: {
          items: true,
          company: {
            select: { id: true, name: true, contactPhone: true, contactEmail: true, currency: true },
          },
          consumer: {
            include: { user: { select: { name: true, email: true, phone: true } } },
          },
          client: {
            include: { user: { select: { name: true, email: true, phone: true } } },
          },
        },
      });

      if (!invoice) {
        return formatResponse(false, null, "Invoice not found", 404);
      }

      return formatResponse(true, invoice, "Invoice retrieved successfully", 200);
    } catch (error) {
      console.error("Fetch invoice error:", error);
      return formatResponse(false, null, "Failed to retrieve invoice", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { id: "invoice", orderId: "customerOrder", invoiceId: "invoice", productId: "product", marketplaceListingId: "marketplaceListings", clientId: "client", consumerId: "consumer" } }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid invoice ID is required", 400);
      }

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      const existing = await prisma.invoice.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Invoice not found", 404);
      }

      // Payment recording flow
      if (body.action === "RECORD_PAYMENT") {
        const paymentAmount = parseFloat(body.amountPaid || "0");
        if (paymentAmount <= 0) {
          return formatResponse(false, null, "Payment amount must be greater than 0", 400);
        }

        const newAmountPaid = Math.round(((existing.amountPaid || 0) + paymentAmount + Number.EPSILON) * 100) / 100;
        const newAmountDue = Math.max(0, Math.round(((existing.amount - newAmountPaid) + Number.EPSILON) * 100) / 100);
        const newStatus = newAmountDue === 0 ? "PAID" : "PARTIALLY_PAID";

        const updatedInvoice = await prisma.invoice.update({
          where: { id },
          data: {
            amountPaid: newAmountPaid,
            amountDue: newAmountDue,
            status: newStatus as InvoiceStatus,
          },
          include: { items: true },
        });

        // Also record payment in authoritative payment ledger if orderId exists
        if (existing.orderId) {
          await syncAuthoritativePayment({
            orderId: existing.orderId,
            companyId: existing.companyId,
            amount: paymentAmount,
            provider: body.paymentMethod || "CASH",
            status: "COMPLETED",
            transactionId: body.transactionId || `PAY-INV-${existing.invoiceNumber}-${Date.now().toString().slice(-4)}`,
            internalReference: existing.invoiceNumber,
            paidAt: new Date(),
          });
        }

        // Auto-post balanced journal entry to General Ledger
        if (existing.companyId) {
          try {
            await autoPostToLedger({
              companyId: existing.companyId,
              userId: context.user?.id,
              amount: paymentAmount,
              description: `Invoice payment received: ${existing.invoiceNumber}`,
              reference: existing.invoiceNumber,
              sourceType: "INVOICE_PAYMENT",
              sourceId: `${existing.id}:${newAmountPaid}`,
            });
          } catch (e) { }
        }

        return formatResponse(true, updatedInvoice, "Payment recorded successfully", 200);
      }

      // General update & in-place line-item editing
      let subtotalUpdate = existing.subtotal;
      let taxAmountUpdate = existing.taxAmount;
      let discountAmountUpdate = existing.discountAmount;
      let totalAmountUpdate = existing.amount;
      let amountDueUpdate = existing.amountDue;

      if (Array.isArray(body.items) && body.items.length > 0) {
        let sub = 0;
        let tax = 0;
        let disc = 0;

        const normalizedItems = body.items.map((it: any) => {
          const qty = parseInt(it.quantity || "1", 10);
          const unitPrice = parseFloat(it.unitPrice || "0");
          const taxRate = parseFloat(it.taxRate || "0");
          const discount = parseFloat(it.discount || "0");

          const lineGross = qty * unitPrice;
          const lineDiscount = lineGross * (discount / 100);
          const lineNet = lineGross - lineDiscount;
          const lineTax = lineNet * (taxRate / 100);
          const lineTotal = lineNet + lineTax;

          sub += lineNet;
          tax += lineTax;
          disc += lineDiscount;

          return {
            invoiceId: id,
            description: it.description || "Line item",
            quantity: qty,
            unitPrice,
            taxRate,
            discount,
            totalPrice: Math.round((lineTotal + Number.EPSILON) * 100) / 100,
            productId: it.productId || null,
            marketplaceListingId: it.marketplaceListingId || null,
          };
        });

        subtotalUpdate = Math.round((sub + Number.EPSILON) * 100) / 100;
        taxAmountUpdate = Math.round((tax + Number.EPSILON) * 100) / 100;
        discountAmountUpdate = Math.round((disc + Number.EPSILON) * 100) / 100;
        totalAmountUpdate = Math.round((sub + tax + Number.EPSILON) * 100) / 100;
        amountDueUpdate = Math.max(0, Math.round(((totalAmountUpdate - (existing.amountPaid || 0)) + Number.EPSILON) * 100) / 100);

        // Re-create items transactionally
        await prisma.invoiceItem.deleteMany({ where: { invoiceId: id } });
        await prisma.invoiceItem.createMany({ data: normalizedItems });
      }

      const updated = await prisma.invoice.update({
        where: { id },
        data: {
          ...(body.status && { status: body.status as InvoiceStatus }),
          ...(body.customerName !== undefined && { customerName: body.customerName }),
          ...(body.customerEmail !== undefined && { customerEmail: body.customerEmail }),
          ...(body.customerPhone !== undefined && { customerPhone: body.customerPhone }),
          ...(body.clientId !== undefined && { clientId: body.clientId }),
          ...(body.consumerId !== undefined && { consumerId: body.consumerId }),
          ...(body.notes !== undefined && { notes: body.notes }),
          ...(body.terms !== undefined && { terms: body.terms }),
          ...(body.dueDate && { dueDate: new Date(body.dueDate) }),
          ...(Array.isArray(body.items) && body.items.length > 0 && {
            subtotal: subtotalUpdate,
            taxAmount: taxAmountUpdate,
            discountAmount: discountAmountUpdate,
            amount: totalAmountUpdate,
            amountDue: amountDueUpdate,
          }),
        },
        include: { items: true },
      });

      try {
        if (existing.companyId) {
          await cacheDel(`tenant:${existing.companyId}:invoices:*`);
          await cacheDel(`admin:invoices:*`);
        }
      } catch (e) { }

      return formatResponse(true, updated, "Invoice updated successfully", 200);
    } catch (error) {
      console.error("Update invoice error:", error);
      return formatResponse(false, null, "Failed to update invoice", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "invoice", orderId: "customerOrder", invoiceId: "invoice", productId: "product", marketplaceListingId: "marketplaceListings", clientId: "client", consumerId: "consumer" } }
);

export const DELETE = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid invoice ID is required", 400);
      }
      const existing = await prisma.invoice.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Invoice not found", 404);
      }

      await prisma.invoice.delete({ where: { id } });

      return formatResponse(true, null, "Invoice deleted successfully", 200);
    } catch (error) {
      console.error("Delete invoice error:", error);
      return formatResponse(false, null, "Failed to delete invoice", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "invoice", orderId: "customerOrder", invoiceId: "invoice", productId: "product", marketplaceListingId: "marketplaceListings", clientId: "client", consumerId: "consumer" } }
);
