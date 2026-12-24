import TransportRoutesClient from "./TransportRoutesClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export default async function TransportRoutesPage({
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
  await requireAdminPage(company, "store-transport-routes");

  const companyId = company.id;
  let initialRoutes: any[] = [];

  try {
    const routes = await prisma.transportRoute.findMany({
      where: { companyId },
      include: {
        vehicle: { select: { id: true, registration: true, make: true, model: true } },
        _count: { select: { assignments: true, deliveries: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 250,
    });
    initialRoutes = routes.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  } catch (err) {
    console.error("[TransportRoutesPage] Failed to load routes", err);
  }

  return <TransportRoutesClient initialRoutes={initialRoutes} schoolId={companyId} />;
}
