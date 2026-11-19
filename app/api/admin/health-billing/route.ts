import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_BILLING_ROLES, resolveScopedCompanyId } from "@/lib/healthcare/auth";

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
      patient: { select: { name: true } },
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

  const patientUser = await prisma.user.findUnique({
    where: { id: patientId },
    select: { id: true, companyId: true },
  });
  if (!patientUser || (patientUser.companyId && patientUser.companyId !== companyId)) {
    return formatResponse(
      false,
      null,
      "Forbidden: Patient does not belong to this clinic",
      403,
    );
  }

  const newInvoice = await prisma.patientInvoices.create({
    data: {
      patientId,
      companyId,
      amount: parseFloat(amount),
      invoiceDate: new Date(invoiceDate),
      dueDate: dueDate ? new Date(dueDate) : undefined,
      items: (() => {
        if (Array.isArray(items)) return items;
        if (typeof items === "string") {
          try {
            return JSON.parse(items);
          } catch {
            return [items];
          }
        }
        return items ? [items] : [];
      })() as any,
      notes,
      status: status || "PENDING",
    },
    include: {
      patient: { select: { name: true } },
    },
  });

  const formattedNewInvoice = await formatInvoiceData(newInvoice);

  try {
    await cacheDel(`tenant:${companyId}:health-billing:*`);
    await cacheDel(`admin:health-billing:*`);
  } catch (e) {}

  return formatResponse(true, formattedNewInvoice, "Invoice created successfully", 201);
}

export const GET = withApiHandler(getInvoices, { allowedRoles: HEALTHCARE_BILLING_ROLES });
export const POST = withApiHandler(createInvoice, { allowedRoles: HEALTHCARE_BILLING_ROLES });
