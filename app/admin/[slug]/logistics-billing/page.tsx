import React from "react";
import BillingClient from "./BillingClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export type Invoice = {
  id: string;
  invoiceNumber: string;
  clientName: string;
  amount: number;
  dueDate: string;
  status: "Paid" | "Pending" | "Overdue" | "Cancelled";
  serviceType: "Long Haul" | "Last Mile" | "Warehousing" | "Moving";
  tax: number;
};

export type BillingSummary = {
  totalRevenue: number;
  pendingReceivables: number;
  totalFuelCost: number;
  totalMaintenanceCost: number;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

function mapInvoiceStatus(status: string, dueDate: Date): Invoice["status"] {
  if (status === "PAID") return "Paid";
  if (status === "CANCELLED" || status === "CANCELED") return "Cancelled";
  if (status === "OVERDUE" || new Date() > new Date(dueDate)) return "Overdue";
  return "Pending";
}

export default async function BillingPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "logistics-billing");

  const companyId = company.id;
  let billingData: Invoice[] = [];
  let summary: BillingSummary = {
    totalRevenue: 0,
    pendingReceivables: 0,
    totalFuelCost: 0,
    totalMaintenanceCost: 0,
  };

  try {
    const [invoices, paidAgg, dueAgg, paidWithoutInvoice, fuelAgg, maintenanceAgg] = await Promise.all([
      prisma.invoice.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 250,
      }),
      prisma.invoice.aggregate({ where: { companyId, status: "PAID" }, _sum: { amount: true } }),
      prisma.invoice.aggregate({ where: { companyId, status: { in: ["PENDING", "SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] } }, _sum: { amount: true, amountPaid: true } }),
      // Shipments saved before invoices were issued for every booking.
      prisma.customerOrder.aggregate({
        where: { companyId, delivery: true, paymentStatus: "COMPLETED", deliveryId: { not: null }, invoices: { none: {} } },
        _sum: { deliveryFee: true },
      }),
      prisma.transportFuelLog.aggregate({
        where: { vehicle: { companyId } },
        _sum: { cost: true },
      }),
      prisma.transportMaintenance.aggregate({
        where: { vehicle: { companyId } },
        _sum: { cost: true },
      }),
    ]);

    billingData = invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientName: inv.customerName || "Logistics Client",
      amount: inv.amount,
      dueDate: inv.dueDate.toISOString(),
      status: mapInvoiceStatus(inv.status, inv.dueDate),
      serviceType: inv.notes?.includes("Moving")
        ? "Moving"
        : inv.notes?.includes("Long Haul")
        ? "Long Haul"
        : inv.notes?.includes("Warehousing")
        ? "Warehousing"
        : "Last Mile",
      tax: inv.taxAmount || 0,
    }));

    summary = {
      totalRevenue: Number(paidAgg._sum.amount || 0) + Number(paidWithoutInvoice._sum.deliveryFee || 0),
      pendingReceivables: Math.max(0, Number(dueAgg._sum.amount || 0) - Number(dueAgg._sum.amountPaid || 0)),
      totalFuelCost: fuelAgg._sum.cost || 0,
      totalMaintenanceCost: maintenanceAgg._sum.cost || 0,
    };
  } catch (err) {
    console.error("[BillingPage] Error loading billing data:", err);
  }

  return <BillingClient params={{ companyId, billingData, summary, currency: (company as any).currency || "KES" }} />;
}