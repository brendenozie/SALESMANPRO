import IncidentPageClient from "./IncidentPageClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function StoreTransportIncidentsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "store-transport-incidents");

  const companyId = company.id;
  let initialIncidents: any[] = [];

  try {
    const records = await prisma.transportIncident.findMany({
      where: { companyId },
      include: {
        vehicle: { select: { id: true, registration: true } },
        driver: { include: { user: { select: { name: true } } } },
      },
      orderBy: { date: "desc" },
      take: 200,
    });

    initialIncidents = records.map((r: any) => ({
      id: r.id,
      date: r.date.toISOString().split("T")[0],
      bus: r.vehicle?.registration || "Fleet Vehicle",
      type: r.type,
      severity: r.severity,
      status: r.status,
      driver: r.driver?.user?.name || "Assigned Driver",
      notes: r.notes || "",
      description: r.notes || "",
      createdAt: r.date.toISOString(),
      vehicle: r.vehicle ? { id: r.vehicle.id, plateNumber: r.vehicle.registration } : null,
    }));
  } catch (err) {
    console.error("[StoreTransportIncidentsPage] Failed to load incidents", err);
  }

  return <IncidentPageClient initialIncidents={initialIncidents} companyId={companyId} />;
}
