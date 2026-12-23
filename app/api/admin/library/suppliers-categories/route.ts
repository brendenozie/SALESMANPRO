import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
});

// GET: Fetch all categories for a specific company
    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const cacheKey = buildTenantCacheKey(companyId, "suppliers-categories", {});

          try {
            const cached = await cacheGet(cacheKey);
            if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
          } catch (e) { }

          const categories = await prisma.librarySupplierCategory.findMany({
            where: { companyId },
            orderBy: { name: "asc" },
            take: 200,
          });

          try {
            if (categories) {
              await cacheSet(cacheKey, categories, 60);
            }
          } catch (e) { }

              return formatResponse(true, categories, "Categories fetched", 200);
            } catch (error) {
              return formatResponse(false, null, "Failed to fetch categories", 500);
            }
        },
        { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] }
);

// POST: Create a new category
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, createCategorySchema);
          if (!parsed.success) {
      return parsed.response;
    }

          const category = await prisma.librarySupplierCategory.create({
            data: { name: parsed.data.name, companyId },
          });

            try {
              await cacheDel(`tenant:${companyId}:suppliers-categories:*`);
              await cacheDel(`admin:suppliers-categories:*`);
            } catch (e) { }
            return formatResponse(true, category, "Category created", 201);
          } catch (error: any) {
            if (error.code === "P2002") {
              return formatResponse(false, null, "Category name already exists", 409);
            }
            return formatResponse(false, null, "Failed to create category", 500);
          }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] }
);

  // PATCH: Update an existing category
      export const PATCH = withApiHandler(
        async (req: NextRequest, context, routeContext: { params: Promise<{ id?: string[] }> }) => {
          try {
            const params = await routeContext.params;
            const categoryId = params?.id?.[0];
            if (!categoryId || !isValidObjectId(categoryId)) {
              return formatResponse(false, null, "Valid ID required", 400);
            }

            const parsed = await parseJsonBody(req, updateCategorySchema);
            if (!parsed.success) {
      return parsed.response;
    }

            const existing = await prisma.librarySupplierCategory.findFirst({
              where: { id: categoryId, companyId: context.companyId! },
            });
            if (!existing) {
              return formatResponse(false, null, "Category not found", 404);
            }

      const updated = await prisma.librarySupplierCategory.update({
          where: { id: categoryId },
          data: { name: parsed.data.name },
        });

      try {
        await cacheDel(`tenant:${context.companyId!}:suppliers-categories:*`);
        await cacheDel(`admin:suppliers-categories:${categoryId}`);
      } catch (e) { }
      return formatResponse(true, updated, "Category updated", 200);
    } catch (error) {
      return formatResponse(false, null, "Update failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] }
);

  // DELETE: Remove a category
      export const DELETE = withApiHandler(
        async (_req: NextRequest, context, routeContext: { params: Promise<{ id?: string[] }> }) => {
          try {
            const params = await routeContext.params;
            const categoryId = params?.id?.[0];
            if (!categoryId || !isValidObjectId(categoryId)) {
              return formatResponse(false, null, "Valid ID required", 400);
            }

            const existing = await prisma.librarySupplierCategory.findFirst({
              where: { id: categoryId, companyId: context.companyId! },
            });
            if (!existing) {
              return formatResponse(false, null, "Category not found", 404);
            }

            await prisma.librarySupplierCategory.delete({
              where: { id: categoryId },
            });

      try {
        await cacheDel(`tenant:${context.companyId!}:suppliers-categories:*`);
        await cacheDel(`admin:suppliers-categories:${categoryId}`);
      } catch (e) { }
      return formatResponse(true, null, "Category deleted", 200);
    } catch (error) {
      return formatResponse(false, null, "Delete failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] }
);
