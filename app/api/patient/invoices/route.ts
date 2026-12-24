// app/api/patient/invoices/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { cacheGet, cacheSet } from "@/lib/cache";
import { authenticatePatientRequest } from "@/lib/healthcare/auth";
import { balanceOf } from "@/lib/healthcare/billing";

async function getHandler(request: Request) {
  const authCtx = await authenticatePatientRequest(request);
  if (authCtx.error) return authCtx.error;
  const patientId = authCtx.patientUserId;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "All"; // 'PAID', 'PENDING', 'OVERDUE', 'CANCELED', 'All'
  const searchTerm = searchParams.get("searchTerm") || "";

  const cacheKey = `patient:invoices:${patientId}:${status}:${searchTerm}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  try {
    const whereClause: any = {
      patientId: patientId,
    };

    if (status && status !== "All") {
      whereClause.status = status;
    }

    let invoices = await prisma.patientInvoices.findMany({
      where: whereClause,
      take: 100,
      include: {
        patient: { select: { name: true } },
        company: { select: { name: true, currency: true } },
      },
      orderBy: { invoiceDate: "desc" },
    });

    // Client-side filtering for search term
    if (searchTerm) {
      const lowerCaseSearchTerm = searchTerm.toLowerCase();
      invoices = invoices.filter((invoice) => {
        const itemsString = Array.isArray(invoice.items)
          ? JSON.stringify(invoice.items).toLowerCase()
          : typeof invoice.items === "string"
            ? (invoice.items as string).toLowerCase()
            : "";
        return (
          invoice.id.toLowerCase().includes(lowerCaseSearchTerm) ||
          itemsString.includes(lowerCaseSearchTerm)
        );
      });
    }

    const formattedInvoices = invoices.map((invoice) => ({
      id: invoice.id,
      patientId: invoice.patientId,
      patientName: invoice.patient?.name || "N/A",
      amount: invoice.amount,
      balance: balanceOf(invoice),
      currency: invoice.company?.currency || "KES",
      clinicName: invoice.company?.name || "",
      date: invoice.invoiceDate
        ? new Date(invoice.invoiceDate).toISOString().split("T")[0]
        : "N/A",
      dueDate: invoice.dueDate
        ? new Date(invoice.dueDate).toISOString().split("T")[0]
        : "N/A",
      status: invoice.status,
      items: Array.isArray(invoice.items)
        ? invoice.items
        : typeof invoice.items === "string"
          ? JSON.parse(invoice.items)
          : [],
      notes: invoice.notes || "N/A",
      createdAt: invoice.createdAt
        ? new Date(invoice.createdAt).toLocaleDateString()
        : "N/A",
    }));

    try {
      await cacheSet(cacheKey, formattedInvoices, 60);
    } catch (e) {
      console.error("Failed to cache patient invoices data:", e);
    }
    return formatResponse(true, formattedInvoices);
  } catch (err: any) {
    console.error("GET /api/patient/invoices error:", err);
    return formatResponse(
      false,
      null,
      "Failed to fetch invoices",
      500
    );
  }
}

export const GET = withApiHandler(getHandler);
