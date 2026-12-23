import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/library/categories
  const getCategoriesLogic = async (_request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const cacheKey = buildTenantCacheKey(companyId, "libraryCategories", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const categories = await prisma.libraryCategory.findMany({
      where: { companyId },
      include: {
        _count: {
        select: { libraryBooks: true },
      },
    },
      orderBy: { name: "asc" },
      take: 200,
  });

  try {
    if (categories) {
      await cacheSet(cacheKey, categories, 60);
    }
  } catch (e) { }

  return formatResponse(true, categories, "Categories retrieved successfully", 200);
};

export const GET = withApiHandler(getCategoriesLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });

// POST /api/admin/library/categories
  const postCategoryLogic = async (request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name } = body;

      if (!name) {
        return formatResponse(false, null, "Category name is required.", 400);
      }

      const existingCategory = await prisma.libraryCategory.findFirst({
    where: {
            name: { equals: name, mode: "insensitive" },
            companyId,
          },
        });

      if (existingCategory) {
        return formatResponse(false, null, "A category with this name already exists.", 409);
      }

      const newCategory = await prisma.libraryCategory.create({
        data: {
          name,
          companyId,
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:libraryCategories:*`);
        await cacheDel(`admin:libraryCategories:*`);
      } catch (e) { }

      return formatResponse(true, newCategory, "Category created successfully", 201);
    };

    export const POST = withApiHandler(postCategoryLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] });
