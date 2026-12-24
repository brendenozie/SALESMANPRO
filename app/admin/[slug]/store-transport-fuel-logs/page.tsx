import FuelLogsClient from "./FuelLogsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export default async function FuelLogsPage({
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
  await requireAdminPage(company, "store-transport-fuel-logs");

  const companyId = company.id;
  const initialData: { logs: any[]; vehicles: any[] } = { logs: [], vehicles: [] };

  try {
    const [logs, vehicles] = await Promise.all([
      prisma.transportFuelLog.findMany({
        where: { vehicle: { companyId } },
        include: { vehicle: { select: { id: true, registration: true, make: true, model: true } } },
        orderBy: { date: "desc" },
        take: 250,
      }),
      prisma.transportVehicle.findMany({
        where: { companyId },
        select: { id: true, registration: true, make: true, model: true, status: true },
        take: 250,
      }),
    ]);

    initialData.logs = logs.map((l) => ({
      ...l,
      date: l.date.toISOString(),
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    }));
    initialData.vehicles = vehicles;
  } catch (err) {
    console.error("[FuelLogsPage] Failed to load fuel data", err);
  }

  return <FuelLogsClient initialData={initialData} schoolId={companyId} />;
}
