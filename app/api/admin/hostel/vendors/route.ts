import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "vendors", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const vendors = await prisma.hostelVendor.findMany({
        where: { companyId },
        include: {
          _count: { select: { items: true } },
        },
        take: 200,
      });

      try {
        await cacheSet(cacheKey, vendors, 60);
      } catch (e) {}

      return formatResponse(true, vendors, "Vendors fetched successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch vendors", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);
