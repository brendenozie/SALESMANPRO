import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_BILLING_ROLES } from "@/lib/healthcare/auth";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function formatInvoiceData(invoice: any) {
  const patientName = invoice.patient?.name || "N/A";
  const itemsArray =
    typeof invoice.items === "string"
      ? JSON.parse(invoice.items)
      : Array.isArray(invoice.items)
        ? invoice.items
        : [];

  return {
    id: invoice.id,
    patientId: invoice.patientId,
    patientName,
    amount: invoice.amount,
    date: invoice.invoiceDate
      ? new Date(invoice.invoiceDate).toISOString().split("T")[0]
      : "N/A",
    dueDate: invoice.dueDate
      ? new Date(invoice.dueDate).toISOString().split("T")[0]
      : "N/A",
    status: invoice.status,
    items: itemsArray,
    notes: invoice.notes || "N/A",
    createdAt: invoice.createdAt
      ? new Date(invoice.createdAt).toLocaleDateString()
      : "N/A",
  };
}

async function getInvoice(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";
  const tenantId = companyId || "global";

  const cacheKey = buildTenantCacheKey(tenantId, "health-billing", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const invoice = await prisma.patientInvoices.findUnique({
    where: { id },
    include: {
      patient: { select: { name: true } },
    },
  });

  if (!invoice) {
    return formatResponse(false, null, "Invoice not found.", 404);
  }
  if (!isSuperAdmin && companyId && invoice.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const formattedInvoice = await formatInvoiceData(invoice);

  try {
    await cacheSet(cacheKey, formattedInvoice, 60);
  } catch (e) {}

  return formatResponse(true, formattedInvoice, "Invoice retrieved successfully.", 200);
}

async function updateInvoice(
  request: Request,
  context: any,
) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;
  const user = context.user;
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

  const existing = await prisma.patientInvoices.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Invoice not found.", 404);
  }
  if (!isSuperAdmin && companyId && existing.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { patientId, amount, amountDue, invoiceDate, dueDate, items, notes, status } = body;
  const resolvedAmount = amount !== undefined ? amount : amountDue;

  const normalizedItems =
    items === undefined
      ? undefined
      : Array.isArray(items)
        ? items
        : typeof items === "string"
          ? (() => {
              try {
                return JSON.parse(items);
              } catch {
                return [items];
              }
            })()
          : [items];

  const updateData: any = {
    patientId,
    amount: resolvedAmount !== undefined ? parseFloat(resolvedAmount) : undefined,
    invoiceDate: invoiceDate ? new Date(invoiceDate) : undefined,
    dueDate: dueDate ? new Date(dueDate) : undefined,
    items: normalizedItems,
    notes,
    status,
  };

  const updatedInvoice = await prisma.patientInvoices.update({
    where: { id },
    data: updateData,
    include: {
      patient: { select: { name: true } },
    },
  });

  const formattedUpdatedInvoice = await formatInvoiceData(updatedInvoice);

  try {
    const tenantId = existing.companyId || companyId || id;
    await cacheDel(`tenant:${tenantId}:health-billing:*`);
    await cacheDel(`admin:health-billing:*`);
  } catch (e) {}

  return formatResponse(true, formattedUpdatedInvoice, "Invoice updated successfully.", 200);
}

async function deleteInvoice(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN";

  const existingInvoice = await prisma.patientInvoices.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });
  if (!existingInvoice) {
    return formatResponse(false, null, "Invoice not found.", 404);
  }
  if (!isSuperAdmin && companyId && existingInvoice.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  await prisma.patientInvoices.delete({ where: { id } });

  try {
    const tenantId = existingInvoice.companyId || companyId || id;
    await cacheDel(`tenant:${tenantId}:health-billing:*`);
    await cacheDel(`admin:health-billing:*`);
  } catch (e) {}

  return formatResponse(
    true,
    { message: "Invoice deleted successfully" },
    "Invoice deleted successfully.",
    200,
  );
}

export const GET = withApiHandler(getInvoice, { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { id: "patientInvoices", patientId: "user" } });
export const PUT = withApiHandler(updateInvoice, { requiredPermissions: ["healthcare.manage", "pos.create_sale"], companyRecords: { id: "patientInvoices", patientId: "user" } });
export const DELETE = withApiHandler(deleteInvoice, { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "patientInvoices", patientId: "user" } });
