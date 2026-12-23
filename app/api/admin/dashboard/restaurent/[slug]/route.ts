import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getRestaurantDashboardData } from "@/lib/multi-vertical-dashboard-service";

/** The same figures as the restaurant dashboard page. The slug must be the signed-in company's. */
export const GET = withApiHandler(
  async (_request, { params, companyId }) => {
    const wanted = String(params?.slug || "");
    const company = await prisma.company.findUnique({ where: { id: companyId! }, select: { slug: true } });
    if (wanted !== companyId && wanted !== company?.slug) return formatResponse(false, null, "Company not found", 404);
    return formatResponse(true, await getRestaurantDashboardData(companyId!), "Dashboard", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["reports.sales", "restaurant.manage"] }
);
