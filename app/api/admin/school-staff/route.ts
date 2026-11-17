import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

  export const GET = withApiHandler(
    async (_request: NextRequest, context) => {
      const companyId = context.companyId!;
      const cacheKey = buildTenantCacheKey(companyId, "school-staff", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      try {
        const staffMembers = await prisma.user.findMany({
          where: {
            companyId,
            staffProfile: { isNot: null },
          },
          include: {
            staffProfile: true,
          },
          orderBy: { createdAt: "desc" },
          take: 200,
        });

        try {
          if (staffMembers) {
            await cacheSet(cacheKey, staffMembers, 60);
          }
        } catch (e) { }

              return formatResponse(true, staffMembers, "Staff fetched successfully", 200);
            } catch (error) {
              return formatResponse(false, null, "Failed to fetch staff", 500);
            }
  },
    { requireAuth: true, requireTenant: true, requireRateLimit: true }
  );
