import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { InvoiceStatus } from "@prisma/client";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export const GET = withApiHandler(
  async (req, context) => {
    const role = String(context.user?.role || "").toUpperCase();
    const { searchParams } = new URL(req.url);
    const requestedCompanyId = searchParams.get("companyId");
    const companyId =
      role === "SUPER_ADMIN" ? requestedCompanyId || context.companyId : context.companyId;

    if (!companyId) {
      return formatResponse(false, null, "Missing companyId", 400);
    }

    const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "10", 10), 1), 100);
    const rawStatus = searchParams.get("status")?.toUpperCase();

    const statusMap: Record<string, InvoiceStatus[]> = {
      PAID: [InvoiceStatus.PAID],
      UNPAID: [InvoiceStatus.PENDING, InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIALLY_PAID],
      OVERDUE: [InvoiceStatus.OVERDUE],
    };

    const skip = (page - 1) * limit;
    const whereClause: any = { companyId };
    if (rawStatus && statusMap[rawStatus]) {
      whereClause.status = { in: statusMap[rawStatus] };
    }

    const cacheKey = buildTenantCacheKey(companyId, "saas-invoices", {
      limit,
      page,
      status: rawStatus || "all",
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const [totalInvoiceItems, invoices] = await Promise.all([
      prisma.invoice.count({ where: whereClause }),
      prisma.invoice.findMany({
        where: whereClause,
        take: limit,
        skip,
        orderBy: { issueDate: "desc" },
        include: {
          items: true,
        },
      }),
    ]);

    const now = new Date();
    const invoicesData = invoices.map((inv) => {
      const issued = inv.issueDate || inv.createdAt;
      const isOverdue =
        inv.status === "OVERDUE" ||
        (inv.status !== "PAID" &&
          inv.status !== "CANCELLED" &&
          inv.status !== "CANCELED" &&
          inv.dueDate < now);

      const mappedStatus: "Paid" | "Unpaid" | "Overdue" =
        inv.status === "PAID" ? "Paid" : isOverdue ? "Overdue" : "Unpaid";

      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        userId: inv.clientId || inv.consumerId || inv.id,
        userName: inv.customerName || "Customer",
        userEmail: inv.customerEmail || "N/A",
        notes: inv.notes ?? "",
        amountDue: inv.amountDue > 0 ? inv.amountDue : inv.amount,
        currency: inv.currency || "KES",
        dueDate: inv.dueDate.toISOString(),
        status: mappedStatus,
        downloadUrl: `${apiBaseUrl}/admin/invoices/${inv.id}`,
        periodStart: new Date(issued.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        periodEnd: issued.toISOString(),
        issuedDate: issued.toISOString(),
        lineItems: (inv.items || []).map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.totalPrice,
        })),
      };
    });

    const totalInvoicePages = Math.ceil(totalInvoiceItems / limit) || 1;
    const payload = {
      invoicesData,
      totalInvoiceItems,
      totalInvoicePages,
      page,
      limit,
    };

    try {
      await cacheSet(cacheKey, payload, 60);
    } catch {}

    return formatResponse(true, payload, "Invoices fetched successfully", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER", "STAFF"],
  },
);
