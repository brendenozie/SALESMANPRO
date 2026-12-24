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
  status: "Paid" | "Pending" | "Overdue" | "Disputed";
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
  if (status === "CANCELLED" || status === "CANCELED") return "Disputed";
  if (new Date() > new Date(dueDate)) return "Overdue";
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
    const [invoices, deliveries, fuelAgg, maintenanceAgg] = await Promise.all([
      prisma.invoice.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 250,
      }),
      prisma.delivery.findMany({
        where: { companyId },
        select: { id: true, totalAmount: true, deliveryFee: true, status: true },
        take: 1000,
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
      tax: inv.taxAmount || Math.round(inv.amount * 0.16),
    }));

    const deliveryRevenue = deliveries
      .filter((d) => ["DELIVERED", "COMPLETED"].includes(d.status))
      .reduce((acc, curr) => acc + (curr.totalAmount || curr.deliveryFee || 0), 0);
    const paidInvoiceRevenue = invoices
      .filter((i) => i.status === "PAID")
      .reduce((acc, curr) => acc + curr.amount, 0);

    summary = {
      totalRevenue: deliveryRevenue + paidInvoiceRevenue,
      pendingReceivables: invoices
        .filter((i) => i.status !== "PAID" && i.status !== "CANCELLED")
        .reduce((acc, curr) => acc + curr.amount, 0),
      totalFuelCost: fuelAgg._sum.cost || 0,
      totalMaintenanceCost: maintenanceAgg._sum.cost || 0,
    };
  } catch (err) {
    console.error("[BillingPage] Error loading billing data:", err);
  }

  return <BillingClient params={{ companyId, billingData, summary }} />;
}