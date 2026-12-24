import AdminAppointmentsClient from "./AdminAppointmentsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import {
  getClinicAppointments,
  getClinicDoctors,
  getClinicPatients,
} from "@/lib/healthcare/server-loaders";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AdminAppointmentsPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "health-appointments");

  const companyId = company.id;

  const [appointments, patients, doctors] = await Promise.all([
    getClinicAppointments(companyId).catch(() => []),
    getClinicPatients(companyId).catch(() => []),
    getClinicDoctors(companyId).catch(() => []),
  ]);

  return (
    <AdminAppointmentsClient
      companyId={companyId}
      initialAppointments={appointments}
      initialPatients={patients}
      initialDoctors={doctors}
    />
  );
}
