import TransportFleetClient from "./TransportFleetClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function TransportVehiclesPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "store-transport-vehicles");

  const companyId = company.id;
  let initialVehicles: any[] = [];

  try {
    const vehicles = await prisma.transportVehicle.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 250,
    });
    initialVehicles = vehicles.map((v) => ({
      ...v,
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    }));
  } catch (err) {
    console.error("[TransportVehiclesPage] Failed to load vehicles", err);
  }

  return <TransportFleetClient initialVehicles={initialVehicles} schoolId={companyId} />;
}
