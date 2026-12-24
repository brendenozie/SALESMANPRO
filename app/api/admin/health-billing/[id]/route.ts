import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { BILLING_READ, BILLING_WRITE, formatInvoice as formatInvoiceData, invoiceAmount, invoiceItems, paidOn } from "@/lib/healthcare/billing";
import { ensureClinicPatient } from "@/lib/healthcare/patients";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getInvoice(
  _request: Request,
  { params, companyId, user }: { params: { id: string }; companyId?: string; user?: any },
) {
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const tenantId = companyId || "global";

  const cacheKey = buildTenantCacheKey(tenantId, "health-billing", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const invoice = await prisma.patientInvoices.findUnique({
    where: { id },
    include: {
      patient: { select: { name: true, email: true } },
    },
  });

  if (!invoice) {
    return formatResponse(false, null, "Invoice not found.", 404);
  }
  if (!companyId || invoice.companyId !== companyId) {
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

  const existing = await prisma.patientInvoices.findUnique({
    where: { id },
  });

  if (!existing) {
    return formatResponse(false, null, "Invoice not found.", 404);
  }
  if (!companyId || existing.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { patientId, amount, amountDue, invoiceDate, issuedDate, dueDate, items, notes, status } = body;

  if (["PAID", "CANCELED", "CANCELLED"].includes(existing.status)) {
    return formatResponse(false, null, `This invoice is ${existing.status.toLowerCase()} and can no longer be changed`, 409);
  }
  if (status !== undefined && status !== existing.status && !["DRAFT", "PENDING", "SENT", "OVERDUE", "CANCELED"].includes(status)) {
    return formatResponse(false, null, status === "PAID" ? "Record the payment to mark this invoice paid" : "Invalid invoice status", 400);
  }
  const paid = paidOn(existing);
  if (status === "CANCELED" && paid > 0) {
    return formatResponse(false, null, "This invoice has payments, so it cannot be cancelled", 409);
  }
  if (patientId && patientId !== existing.patientId) {
    if (paid > 0) return formatResponse(false, null, "This invoice has payments, so its patient cannot change", 409);
    if (!(await ensureClinicPatient(existing.companyId, { patientUserId: patientId }))) {
      return formatResponse(false, null, "Patient not found in this clinic", 404);
    }
  }
  const requested = amount !== undefined ? amount : amountDue;
  const total = requested === undefined ? undefined : invoiceAmount(requested);
  if (total === null) return formatResponse(false, null, "Please enter an amount greater than zero", 400);
  if (total !== undefined && total < paid) return formatResponse(false, null, "The amount cannot be less than what has been paid", 400);
  const issued = invoiceDate || issuedDate;
  const due = dueDate && dueDate !== "N/A" ? new Date(dueDate) : undefined;
  if ((issued && Number.isNaN(new Date(issued).getTime())) || (due && Number.isNaN(due.getTime()))) {
    return formatResponse(false, null, "Invalid date", 400);
  }

  const updateData: any = {
    patientId: patientId || undefined,
    amount: total,
    invoiceDate: issued ? new Date(issued) : undefined,
    dueDate: due,
    items: items === undefined ? undefined : invoiceItems(items),
    notes,
    status,
    ...(total !== undefined && paid > 0 && total === paid ? { status: "PAID", paidAt: new Date() } : {}),
  };

  const updatedInvoice = await prisma.patientInvoices.update({
    where: { id },
    data: updateData,
    include: {
      patient: { select: { name: true, email: true } },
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

  const existingInvoice = await prisma.patientInvoices.findUnique({
    where: { id },
  });
  if (!existingInvoice) {
    return formatResponse(false, null, "Invoice not found.", 404);
  }
  if (!companyId || existingInvoice.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403);
  }

  if (paidOn(existingInvoice) > 0) {
    return formatResponse(false, null, "This invoice has payments, so it cannot be deleted", 409);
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

export const GET = withApiHandler(getInvoice, { requiredPermissions: BILLING_READ, companyRecords: { id: "patientInvoices", patientId: "user" } });
export const PUT = withApiHandler(updateInvoice, { requiredPermissions: BILLING_WRITE, companyRecords: { id: "patientInvoices", patientId: "user" } });
export const DELETE = withApiHandler(deleteInvoice, { requiredPermissions: ["healthcare.manage"], companyRecords: { id: "patientInvoices", patientId: "user" } });
