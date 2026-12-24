import AdminPatientsPageClient from "./AdminPatientsPageClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getClinicPatients } from "@/lib/healthcare/server-loaders";

interface AdminPatientsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function AdminPatientsPage({ params }: AdminPatientsPageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "health-patients");

  const patients = await getClinicPatients(company.id).catch(() => []);

  return <AdminPatientsPageClient initialPatients={patients} companyId={company.id} />;
}
