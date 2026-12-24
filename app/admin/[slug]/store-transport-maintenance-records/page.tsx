import MaintenanceRecordsClient from "./MaintenanceRecordsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export default async function MaintenancePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "store-transport-maintenance-records");

  const companyId = company.id;
  const initialData: { records: any[]; vehicles: any[] } = { records: [], vehicles: [] };

  try {
    const [records, vehicles] = await Promise.all([
      prisma.transportMaintenance.findMany({
        where: { vehicle: { companyId } },
        include: { vehicle: { select: { id: true, registration: true, make: true, model: true } } },
        orderBy: { scheduledDate: "desc" },
        take: 250,
      }),
      prisma.transportVehicle.findMany({
        where: { companyId },
        select: { id: true, registration: true, make: true, model: true, status: true },
        take: 250,
      }),
    ]);

    initialData.records = records.map((r) => ({
      ...r,
      scheduledDate: r.scheduledDate.toISOString(),
      completedDate: r.completedDate ? r.completedDate.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
    initialData.vehicles = vehicles;
  } catch (err) {
    console.error("[MaintenancePage] Failed to load maintenance data", err);
  }

  return <MaintenanceRecordsClient initialData={initialData} schoolId={companyId} />;
}
