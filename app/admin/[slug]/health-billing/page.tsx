import React from "react";
import { BillingManagerClient } from "./BillingManagerClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getClinicInvoices, getClinicPatients } from "@/lib/healthcare/server-loaders";

export interface Invoice {
  amountDue: number;
  currency: string;
  downloadUrl: string;
  notes?: string;
  dueDate: string;
  id: string;
  issuedDate: string;
  lineItems: any;
  periodEnd: string;
  periodStart: string;
  status: "DRAFT" | "PAID" | "UNPAID" | "OVERDUE" | "PENDING" | "PARTIALLY_PAID" | "CANCELED";
  amountPaid: number;
  balance: number;
  userEmail: string;
  userId: string;
  userName: string;
}

export interface PatientOption {
  id: string;
  name: string;
  userId: string;
}

interface AdminBillingPageProps {
  params: Promise<{ slug: string }>;
}

export default async function AdminBillingPage({ params }: AdminBillingPageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "health-billing");

  const companyId = company.id;
  const currency = (company as any)?.currency || "KES";

  const [initialInvoices, initialPatients] = await Promise.all([
    getClinicInvoices(companyId, currency).catch(() => []),
    getClinicPatients(companyId).catch(() => []),
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 to-purple-50 dark:from-gray-900 dark:to-gray-800 p-8 font-inter">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-5xl font-extrabold text-gray-900 dark:text-white mb-6 drop-shadow-lg">
          Billing &amp; Invoices
        </h1>
        <p className="text-xl text-gray-700 dark:text-gray-300 mb-12">
          Manage all financial transactions and invoices.
        </p>

        <BillingManagerClient
          initialInvoices={initialInvoices}
          initialPatients={initialPatients}
          companyId={companyId}
          currency={currency}
        />
      </div>
    </div>
  );
}
