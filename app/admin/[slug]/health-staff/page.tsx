import React from "react";
import { StaffManagerClient } from "./StaffManagerClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getClinicStaff } from "@/lib/healthcare/server-loaders";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AdminStaffPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "health-staff");

  const initialStaff = await getClinicStaff(company.id).catch(() => []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-red-50 dark:from-gray-900 dark:to-gray-800 p-8 font-inter">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-5xl font-extrabold text-gray-900 dark:text-white mb-6 drop-shadow-lg">
          Staff Management
        </h1>
        <p className="text-xl text-gray-700 dark:text-gray-300 mb-12">
          Manage all non-critical staff within the organisation.
        </p>

        <StaffManagerClient initialStaff={initialStaff} companyId={company.id} />
      </div>
    </div>
  );
}
