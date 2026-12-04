import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const getInvoicesLogic = async (req: Request) => {
  const auth = await authorizeFinanceTenant(req);
  if (!auth.authorized) return auth.response;
  const companyId = auth.companyId;

  const cacheKey = buildTenantCacheKey(companyId, "finance-invoices", {});
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const invoices = await prisma.invoice.findMany({
    take: 500,
    where: { companyId },
    include: {
      items: true,
      client: {
        include: { user: { select: { name: true, email: true } } },
      },
    },
    orderBy: { issueDate: "desc" },
  });

  try {
    if (invoices) {
      await cacheSet(cacheKey, invoices, 60);
    }
  } catch (e) {}

  return formatResponse(true, invoices, "Invoices retrieved successfully", 200);
};

export const GET = withApiHandler(getInvoicesLogic, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["finance.view", "finance.transactions"],
});

const postInvoiceLogic = async (req: Request, context: { companyId?: string }) => {
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const auth = await authorizeFinanceTenant(req, body?.companyId || null);
  if (!auth.authorized) return auth.response;
  const companyId = context?.companyId || auth.companyId;

  const { clientId, invoiceNumber, amount, issueDate, dueDate, status, notes, currency, items } = body;

  const parsedAmount = parseFloat(amount);
  if (isNaN(parsedAmount) || parsedAmount < 0) {
    return formatResponse(false, null, "Valid invoice amount is required", 400);
  }

  if (clientId) {
    if (!isValidObjectId(clientId)) {
      return formatResponse(false, null, "Invalid clientId", 400);
    }
    const client = await prisma.client.findFirst({
      where: { id: clientId, companyId },
      select: { id: true },
    });
    if (!client) {
      return formatResponse(false, null, "Client not found in this organization", 404);
    }
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });

  const resolvedNumber =
    invoiceNumber?.trim() || `INV-${Date.now().toString().slice(-8)}`;

  const newInvoice = await prisma.invoice.create({
    data: {
      ...(clientId && { clientId }),
      invoiceNumber: resolvedNumber,
      subtotal: parsedAmount,
      amount: parsedAmount,
      amountPaid: status === "PAID" ? parsedAmount : 0,
      amountDue: status === "PAID" ? 0 : parsedAmount,
      currency: currency || company?.currency || "KES",
      issueDate: issueDate ? new Date(issueDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      status: status || "PENDING",
      notes,
      companyId,
      ...(Array.isArray(items) && items.length > 0
        ? {
            items: {
              create: items.map((it: any) => ({
                description: String(it.description || "Service"),
                quantity: Number(it.quantity || 1),
                unitPrice: Number(it.unitPrice || 0),
                taxRate: Number(it.taxRate || 0),
                discount: Number(it.discount || 0),
                totalPrice: Number(it.totalPrice || Number(it.quantity || 1) * Number(it.unitPrice || 0)),
              })),
            },
          }
        : {}),
    },
    include: {
      items: true,
      client: { include: { user: { select: { name: true, email: true } } } },
    },
  });

  try {
    await prisma.auditLog.create({
      data: {
        action: "INVOICE_CREATED",
        userId: auth.userId,
        details: JSON.stringify({
          companyId,
          invoiceId: newInvoice.id,
          invoiceNumber: newInvoice.invoiceNumber,
          amount: newInvoice.amount,
        }),
      },
    });
  } catch (e) {}

  try {
    await cacheDel(`tenant:${companyId}:finance-invoices:*`);
    await cacheDel(`admin:finance-invoices:*`);
  } catch (e) {}

  return formatResponse(true, newInvoice, "Invoice created successfully", 201);
};

export const POST = withApiHandler(postInvoiceLogic, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["finance.transactions"],
});
