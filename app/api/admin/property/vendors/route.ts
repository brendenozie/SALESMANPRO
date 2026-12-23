import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

  async function getVendors(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "vendors", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

        const vendors = await prisma.hostelVendor.findMany({
          where: { companyId },
          take: 200,
          include: {
        _count: { select: { items: true } },
        },
    });

          try {
            await cacheSet(cacheKey, vendors, 60);
      } catch (e) { }

      return formatResponse(true, vendors, "Vendors fetched successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch vendors", 500);
    }
  }

  export const GET = withApiHandler(getVendors, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
  });
