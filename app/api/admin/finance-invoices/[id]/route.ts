import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
  user?: any;
};

const getInvoiceLogic = async (_req: Request, context: RouteContext) => {
  const params = await Promise.resolve(context.params);
  const invoiceId = params?.id;

  if (!isValidObjectId(invoiceId)) {
    return formatResponse(false, null, "Invalid invoice ID", 400);
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      items: true,
      client: { include: { user: { select: { name: true, email: true, phone: true } } } },
    },
  });

  if (!invoice) {
    return formatResponse(false, null, "Invoice not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, invoice.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  return formatResponse(true, invoice, "Invoice retrieved successfully", 200);
};

export const GET = withApiHandler(getInvoiceLogic, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["finance.view", "finance.transactions"],
});

const putInvoiceLogic = async (req: Request, context: RouteContext) => {
  const params = await Promise.resolve(context.params);
  const invoiceId = params?.id;

  if (!isValidObjectId(invoiceId)) {
    return formatResponse(false, null, "Invalid invoice ID", 400);
  }

  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    return formatResponse(false, null, "Invoice not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existing.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { clientId, invoiceNumber, amount, issueDate, dueDate, status, notes } = body;

  const data: any = {};
  if (clientId) data.clientId = clientId;
  if (invoiceNumber) data.invoiceNumber = invoiceNumber;
  if (status) data.status = status;
  if (notes !== undefined) data.notes = notes;

  if (amount !== undefined) {
    const parsedAmount = parseFloat(amount);
    if (!isNaN(parsedAmount) && parsedAmount >= 0) {
      data.amount = parsedAmount;
      data.amountDue = Math.max(0, parsedAmount - (existing.amountPaid || 0));
    }
  }
  if (status === "PAID" && existing.amountPaid === 0) {
    data.amountPaid = data.amount ?? existing.amount;
    data.amountDue = 0;
  }
  if (issueDate) data.issueDate = new Date(issueDate);
  if (dueDate) data.dueDate = new Date(dueDate);

  const updatedInvoice = await prisma.invoice.update({
    where: { id: invoiceId },
    data,
    include: {
      items: true,
      client: { include: { user: { select: { name: true, email: true } } } },
    },
  });

  try {
    await cacheDel(`tenant:${existing.companyId}:finance-invoices:*`);
    await cacheDel(`admin:finance-invoices:*`);
  } catch (e) {}

  return formatResponse(true, updatedInvoice, "Invoice updated successfully", 200);
};

export const PUT = withApiHandler(putInvoiceLogic, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["finance.transactions"],
});

const deleteInvoiceLogic = async (_req: Request, context: RouteContext) => {
  const params = await Promise.resolve(context.params);
  const invoiceId = params?.id;

  if (!isValidObjectId(invoiceId)) {
    return formatResponse(false, null, "Invalid invoice ID", 400);
  }

  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    return formatResponse(false, null, "Invoice not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existing.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  if (existing.status === "PAID" || (existing.amountPaid && existing.amountPaid > 0)) {
    return formatResponse(false, null, "Cannot delete an invoice with recorded payments", 400);
  }

  await prisma.invoice.delete({ where: { id: invoiceId } });

  try {
    await cacheDel(`tenant:${existing.companyId}:finance-invoices:*`);
    await cacheDel(`admin:finance-invoices:*`);
  } catch (e) {}

  return formatResponse(true, null, "Invoice deleted successfully", 200);
};

export const DELETE = withApiHandler(deleteInvoiceLogic);
