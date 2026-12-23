import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const showcasePostSchema = z.object({
  companyId: objectIdSchema,
  showOnGhuba: z.boolean(),
});

// GET /api/super-admin/stores/showcase
// Retrieves all registered companies with their Ghuba showcase approval status and counts
    export const GET = withApiHandler(
      async (req: NextRequest) => {
        try {

          const { searchParams } = new URL(req.url);
          const filter = searchParams.get("filter") || "all"; // all | approved | pending
          const search = (searchParams.get("search") || "").trim();

          const whereClause: any = {
            slug: { notIn: ["ghuba", "admin", "www", "auth"] },
            category: { notIn: ["portal", "ghuba"] },
          };

          if (filter === "approved") {
            whereClause.showOnGhuba = true;
          } else if (filter === "pending") {
            whereClause.OR = [
              { showOnGhuba: false },
              { showOnGhuba: { isSet: false } },
              { showOnGhuba: null },
            ];
          }

          if (search) {
            const searchCondition = [
              { name: { contains: search, mode: "insensitive" } },
              { slug: { contains: search, mode: "insensitive" } },
              { domain: { contains: search, mode: "insensitive" } },
              { category: { contains: search, mode: "insensitive" } },
              { contactEmail: { contains: search, mode: "insensitive" } },
            ];

            if (whereClause.OR) {
              whereClause.AND = [
                { OR: whereClause.OR },
                { OR: searchCondition },
              ];
              delete whereClause.OR;
            } else {
              whereClause.OR = searchCondition;
            }
          }

          const [stores, totalCount, approvedCount] = await Promise.all([
            prisma.company.findMany({
              where: whereClause,
              select: {
                id: true,
                name: true,
                slug: true,
                domain: true,
                category: true,
                variant: true,
                tagline: true,
                description: true,
                address: true,
                contactEmail: true,
                contactPhone: true,
                showOnGhuba: true,
                logoUrl: true,
                bannerUrl: true,
                createdAt: true,
                updatedAt: true,
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
                _count: {
                  select: {
                    marketplaceListings: {
                      where: {
                        status: "ACTIVE",
                        isAvailable: true,
                      },
                    },
                    Product: true,
                  },
                },
              },
              orderBy: [{ updatedAt: "desc" }],
              take: 200,
            }),
            prisma.company.count({
              where: {
                slug: { notIn: ["ghuba", "admin", "www", "auth"] },
                category: { notIn: ["portal", "ghuba"] },
              },
            }),
            prisma.company.count({
              where: {
                slug: { notIn: ["ghuba", "admin", "www", "auth"] },
                category: { notIn: ["portal", "ghuba"] },
                showOnGhuba: true,
              },
            }),
          ]);

          const pendingCount = totalCount - approvedCount;

          return json({
            success: true,
            stores,
            counts: {
              total: totalCount,
              approved: approvedCount,
              pending: pendingCount,
            },
          });
    } catch (error: any) {
    console.error("[SUPER_ADMIN_STORES_SHOWCASE_GET_ERROR]", error);
    return json({ success: false, message: "Failed to load stores" }, 500);
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);

// POST /api/super-admin/stores/showcase
// Approve or revoke showcasing of a merchant store to Ghuba
    export const POST = withApiHandler(
      async (req: NextRequest, context: any) => {
        const companyId = context.companyId || context.user?.companyId;
        try {
          const parsed = await parseJsonBody(req, showcasePostSchema);
          if (!parsed.success) {
      return parsed.response;
    }

          const { companyId, showOnGhuba } = parsed.data;

          const existingCompany = await prisma.company.findUnique({
            where: { id: companyId },
            select: { id: true, name: true, slug: true, showOnGhuba: true },
          });

          if (!existingCompany) {
            return json({ success: false, message: "Store company not found." }, 404);
          }

          const updated = await prisma.company.update({
            where: { id: companyId },
            data: { showOnGhuba },
            select: {
              id: true,
              name: true,
              slug: true,
              showOnGhuba: true,
              updatedAt: true,
            },
          });

          // Invalidate cached data for the store
          try {
            if (updated.slug) {
              await revalidateCompanyCache(updated.slug);
            }
            await cacheDel(`company:${companyId}:full`);
            await cacheDel(`ghuba:stores:directory`);
          } catch (cacheErr) {
            console.warn("[SHOWCASE_CACHE_CLEAR_WARN]", cacheErr);
          }

          return json({
            success: true,
            message: `Store "${updated.name}" is now ${showOnGhuba ? "approved and showcased on Ghuba" : "hidden from Ghuba showcase"}.`,
            store: updated,
          });
    } catch (error: any) {
    console.error("[SUPER_ADMIN_STORES_SHOWCASE_POST_ERROR]", error);
    return json({ success: false, message: "Failed to update showcase status" }, 500);
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
