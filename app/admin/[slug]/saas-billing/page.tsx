import React from "react";
import BillingClient from "./BillingClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { InvoiceStatus, TransactionStatus, TransactionType } from "@prisma/client";

export interface TransactionItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  currency: string;
  type: "Subscription" | "Refund" | "Add-on Purchase";
  status: "Completed" | "Pending" | "Failed" | "Refunded";
  paymentMethod: string;
  transactionDate: string;
  invoiceId: string | null;
  description: string;
}

export interface InvoiceItem {
  id: string;
  invoiceNumber?: string;
  userId: string;
  userName: string;
  userEmail: string;
  amountDue: number;
  currency: string;
  dueDate: string;
  status: "Paid" | "Unpaid" | "Overdue";
  downloadUrl: string;
  periodStart: string;
  periodEnd: string;
  issuedDate: string;
  lineItems: { description: string; quantity: number; unitPrice: number; total: number }[];
}

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    page?: string;
    limit?: string;
    transactionStatus?: string;
    transactionType?: string;
    invoiceStatus?: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function BillingPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Company not found</div>;
  }
  await requireAdminPage(company, "saas-billing");

  const companyId = company.id;
  const {
    page = "1",
    limit = "10",
    transactionStatus = "",
    transactionType = "",
    invoiceStatus = "",
  } = await searchParams;

  const pageNumber = Math.max(1, Number.isFinite(Number(page)) ? parseInt(page, 10) : 1);
  const limitNumber = Math.min(100, Math.max(1, Number.isFinite(Number(limit)) ? parseInt(limit, 10) : 10));
  const skip = (pageNumber - 1) * limitNumber;

  let transactionsData: TransactionItem[] = [];
  let totalTransactionItems = 0;
  let totalTransactionPages = 1;
  let invoicesData: InvoiceItem[] = [];
  let totalInvoiceItems = 0;
  let totalInvoicePages = 1;

  try {
    const statusMap: Record<string, TransactionStatus> = {
      COMPLETED: TransactionStatus.SUCCESS,
      SUCCESS: TransactionStatus.SUCCESS,
      PENDING: TransactionStatus.PENDING,
      FAILED: TransactionStatus.FAILED,
      REFUNDED: TransactionStatus.REFUNDED,
    };
    const typeMap: Record<string, TransactionType> = {
      SUBSCRIPTION: TransactionType.SUBSCRIPTION,
      REFUND: TransactionType.REFUND,
      "ADD-ON PURCHASE": TransactionType.ADD_ON_PURCHASE,
      ADDON_PURCHASE: TransactionType.ADD_ON_PURCHASE,
      ADD_ON_PURCHASE: TransactionType.ADD_ON_PURCHASE,
    };

    const txnWhere: any = { companyId };
    if (transactionStatus && statusMap[transactionStatus.toUpperCase()]) {
      txnWhere.status = statusMap[transactionStatus.toUpperCase()];
    }
    if (transactionType && typeMap[transactionType.toUpperCase()]) {
      txnWhere.type = typeMap[transactionType.toUpperCase()];
    }

    const invStatusMap: Record<string, InvoiceStatus[]> = {
      PAID: [InvoiceStatus.PAID],
      UNPAID: [InvoiceStatus.PENDING, InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIALLY_PAID],
      OVERDUE: [InvoiceStatus.OVERDUE],
    };
    const invWhere: any = { companyId };
    if (invoiceStatus && invStatusMap[invoiceStatus.toUpperCase()]) {
      invWhere.status = { in: invStatusMap[invoiceStatus.toUpperCase()] };
    }

    const [txnCount, rawTxns, invCount, rawInvs] = await Promise.all([
      prisma.billingTransaction.count({ where: txnWhere }),
      prisma.billingTransaction.findMany({
        where: txnWhere,
        take: limitNumber,
        skip,
        orderBy: { transactionDate: "desc" },
        include: { user: { select: { name: true, email: true } } },
      }),
      prisma.invoice.count({ where: invWhere }),
      prisma.invoice.findMany({
        where: invWhere,
        take: limitNumber,
        skip,
        orderBy: { issueDate: "desc" },
        include: {
          items: true,
        },
      }),
    ]);

    totalTransactionItems = txnCount;
    totalTransactionPages = Math.ceil(txnCount / limitNumber) || 1;
    transactionsData = rawTxns.map((t) => ({
      id: t.id,
      userId: t.userId,
      userName: t.user?.name ?? "Customer",
      userEmail: t.user?.email ?? "N/A",
      amount: t.amount,
      currency: t.currency || company.currency || "KES",
      type: (t.type === "ADD_ON_PURCHASE"
        ? "Add-on Purchase"
        : t.type.charAt(0) + t.type.slice(1).toLowerCase()) as TransactionItem["type"],
      status: (t.status === "SUCCESS"
        ? "Completed"
        : t.status.charAt(0) + t.status.slice(1).toLowerCase()) as TransactionItem["status"],
      paymentMethod: t.paymentMethod,
      transactionDate: t.transactionDate.toISOString(),
      invoiceId: t.invoiceId || null,
      description: t.description,
    }));

    const now = new Date();
    totalInvoiceItems = invCount;
    totalInvoicePages = Math.ceil(invCount / limitNumber) || 1;
    invoicesData = rawInvs.map((inv) => {
      const issued = inv.issueDate || inv.createdAt;
      const isOverdue =
        inv.status === "OVERDUE" ||
        (inv.status !== "PAID" &&
          inv.status !== "CANCELLED" &&
          inv.status !== "CANCELED" &&
          inv.dueDate < now);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        userId: inv.clientId || inv.consumerId || inv.id,
        userName: inv.customerName || "Customer",
        userEmail: inv.customerEmail || "N/A",
        amountDue: inv.amountDue > 0 ? inv.amountDue : inv.amount,
        currency: inv.currency || company.currency || "KES",
        dueDate: inv.dueDate.toISOString(),
        status: inv.status === "PAID" ? "Paid" : isOverdue ? "Overdue" : "Unpaid",
        downloadUrl: `/api/admin/invoices/${inv.id}`,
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
  } catch (err: any) {
    console.error("[BillingPage] Error fetching data:", err.message);
  }

  return (
    <BillingClient
      companyId={companyId}
      transactions={transactionsData}
      totalTransactionItems={totalTransactionItems}
      totalTransactionPages={totalTransactionPages}
      currentTransactionPage={pageNumber}
      transactionsPerPage={limitNumber}
      invoices={invoicesData}
      totalInvoiceItems={totalInvoiceItems}
      totalInvoicePages={totalInvoicePages}
      currentInvoicePage={pageNumber}
      invoicesPerPage={limitNumber}
    />
  );
}
