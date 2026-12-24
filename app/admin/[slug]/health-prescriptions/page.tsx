import React from "react";
import { PrescriptionManager } from "./PrescriptionManager";
import { getAuthSession } from "@/lib/auth";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import {
  getClinicDoctors,
  getClinicPatients,
  getClinicPrescriptions,
} from "@/lib/healthcare/server-loaders";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AdminPrescriptionsPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "health-prescriptions");

  const companyId = company.id;
  const access = await resolveAuthorizationContext(session?.user as any, companyId);
  const canPrescribe = hasAnyPermission(access, ["healthcare.manage"]);

  const [initialPrescriptions, initialPatients, initialDoctors] = await Promise.all([
    getClinicPrescriptions(companyId).catch(() => []),
    getClinicPatients(companyId).catch(() => []),
    getClinicDoctors(companyId).catch(() => []),
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 p-8 font-inter">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-5xl font-extrabold text-gray-900 dark:text-white mb-6 drop-shadow-lg">
          Prescription Management
        </h1>
        <p className="text-xl text-gray-700 dark:text-gray-300 mb-12">
          Manage patient prescriptions, dosages, and dispensing status.
        </p>

        <PrescriptionManager
          initialPrescriptions={initialPrescriptions}
          initialPatients={initialPatients}
          initialDoctors={initialDoctors}
          companyId={companyId}
          canPrescribe={canPrescribe}
        />
      </div>
    </div>
  );
}
