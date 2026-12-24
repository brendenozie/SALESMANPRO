import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveScopedCompanyId } from "@/lib/healthcare/auth";
import { BILLING_READ, BILLING_WRITE, formatInvoice as formatInvoiceData, invoiceAmount, invoiceItems } from "@/lib/healthcare/billing";
import { ensureClinicPatient } from "@/lib/healthcare/patients";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getInvoices(request: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
  if (scoped.error) return scoped.error;
  const companyId = scoped.companyId;
  const searchTerm = searchParams.get("searchTerm") || "";
  const filterStatus = searchParams.get("filterStatus") || "All";

  const whereClause: any = { companyId };
  if (filterStatus && filterStatus !== "All") {
    whereClause.status = filterStatus;
  }

  const cacheKey = buildTenantCacheKey(companyId, "health-billing", {
    searchTerm,
    filterStatus,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  let invoices = await prisma.patientInvoices.findMany({
    take: 500,
    where: whereClause,
    include: {
      patient: { select: { name: true, email: true } },
    },
    orderBy: { invoiceDate: "desc" },
  });

  if (searchTerm) {
    const lowerCaseSearchTerm = searchTerm.toLowerCase();
    invoices = invoices.filter((invoice) => {
      const rawItems = (invoice as any).items;
      const itemsString = Array.isArray(rawItems)
        ? JSON.stringify(rawItems).toLowerCase()
        : String(rawItems ?? "").toLowerCase();

      return (
        invoice.patient?.name?.toLowerCase().includes(lowerCaseSearchTerm) ||
        String(invoice.id ?? "").toLowerCase().includes(lowerCaseSearchTerm) ||
        itemsString.includes(lowerCaseSearchTerm)
      );
    });
  }

  const enrichedInvoices = await Promise.all(
    invoices.map((invoice) => formatInvoiceData(invoice)),
  );

  try {
    await cacheSet(cacheKey, enrichedInvoices, 60);
  } catch (e) {}

  return formatResponse(true, enrichedInvoices, "Invoices list fetched successfully", 200);
}

async function createInvoice(request: Request, context: { companyId?: string }) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    patientId,
    amount,
    invoiceDate,
    dueDate,
    items,
    notes,
    status,
    companyId: bodyCompanyId,
  } = body;

  const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
  if (scoped.error) return scoped.error;
  const companyId = scoped.companyId;

  if (!patientId || amount === undefined || !invoiceDate || !items) {
    return formatResponse(
      false,
      null,
      "Missing required fields: patientId, amount, invoiceDate, items",
      400,
    );
  }

  if (!(await ensureClinicPatient(companyId, { patientUserId: patientId }))) {
    return formatResponse(false, null, "Patient not found in this clinic", 404);
  }
  const total = invoiceAmount(amount);
  const issued = new Date(invoiceDate);
  const due = dueDate ? new Date(dueDate) : undefined;
  if (total === null) return formatResponse(false, null, "Please enter an amount greater than zero", 400);
  if (Number.isNaN(issued.getTime()) || (due && Number.isNaN(due.getTime()))) return formatResponse(false, null, "Invalid date", 400);

  const newInvoice = await prisma.patientInvoices.create({
    data: {
      patientId,
      companyId,
      amount: total,
      invoiceDate: issued,
      dueDate: due,
      appointmentId: body.appointmentId || undefined,
      items: invoiceItems(items) as any,
      notes,
      status: status === "DRAFT" ? "DRAFT" : "PENDING", // Paid only through a recorded payment
    },
    include: {
      patient: { select: { name: true, email: true } },
    },
  });

  const formattedNewInvoice = await formatInvoiceData(newInvoice);

  try {
    await cacheDel(`tenant:${companyId}:health-billing:*`);
    await cacheDel(`admin:health-billing:*`);
  } catch (e) {}

  return formatResponse(true, formattedNewInvoice, "Invoice created successfully", 201);
}

export const GET = withApiHandler(getInvoices, { requiredPermissions: BILLING_READ });
export const POST = withApiHandler(createInvoice, { requiredPermissions: BILLING_WRITE, companyRecords: { appointmentId: "appointment" } });
