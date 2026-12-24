import React from "react";
import { ServiceManagerClient } from "./ServiceManagerClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getClinicServices } from "@/lib/healthcare/server-loaders";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AdminServicesPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "health-services");

  const initialServices = await getClinicServices(company.id).catch(() => []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-50 to-purple-50 dark:from-gray-900 dark:to-gray-800 p-8 font-inter">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-5xl font-extrabold text-gray-900 dark:text-white mb-6 drop-shadow-lg">
          Service Management
        </h1>
        <p className="text-xl text-gray-700 dark:text-gray-300 mb-12">
          Manage the medical services offered by your clinic.
        </p>

        <ServiceManagerClient initialServices={initialServices} companyId={company.id} currency={company.currency || "KES"} />
      </div>
    </div>
  );
}
