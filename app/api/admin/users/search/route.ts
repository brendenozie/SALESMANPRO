import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

  export const GET = withApiHandler(
    async (req: NextRequest, context) => {
      const companyId = context.companyId!;
      const { searchParams } = new URL(req.url);
      const query = searchParams.get("q") || "";

      try {
        const cacheKey = buildTenantCacheKey(companyId, "search", { query });

          try {
            const cached = await cacheGet(cacheKey);
            if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
          } catch (e) { }

          const users = await prisma.user.findMany({
            where: {
              companyId,
              staffProfile: { is: null }, // Only users who AREN'T staff yet
              OR: [
                { email: { contains: query, mode: "insensitive" } },
                { name: { contains: query, mode: "insensitive" } },
              ],
            },
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
            },
            take: 5,
          });

              try {
                await cacheSet(cacheKey, users, 60);
              } catch (e) {
                console.error("Error caching search results:", e);
              }
              return formatResponse(true, users);
            } catch (error) {
              return formatResponse(false, null, "Search failed", 500);
            }
  },
    { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.create"] }
  );
