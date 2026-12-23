import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const getCategories = async (_request: Request, context: HandlerContext) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required", 403);
  }

    const cacheKey = `tenant:${companyId}:properties-categories`;
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Categories fetched (Cached)", 200);
    } catch (e) { }

    const categories = await prisma.propertyCategory.findMany({
      take: 200,
      include: {
        _count: { select: { properties: true } },
        parentCategory: { select: { id: true, name: true } },
      },
      orderBy: { name: "asc" },
    });

    const formattedCategories = categories.map((cat) => ({
      ...cat,
      propertyCount: cat._count.properties,
      _count: undefined,
    }));

    try {
      await cacheSet(cacheKey, formattedCategories, 60);
    } catch (e) { }

    return formatResponse(true, formattedCategories, "Categories fetched successfully", 200);
  };

    const createCategory = async (request: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const parsedBody = await parseJsonBody(request, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { name, description, parentCategoryId } = parsedBody.data as any;

      if (!name || !String(name).trim()) {
        return formatResponse(false, null, "Category name is required", 400);
      }

      if (parentCategoryId && !isValidObjectId(parentCategoryId)) {
        return formatResponse(false, null, "Invalid parentCategoryId", 400);
      }

      const existing = await prisma.propertyCategory.findUnique({
        where: { name: String(name).trim() },
      });
      if (existing) {
        return formatResponse(false, null, "Category with this name already exists", 409);
      }

      const newCategory = await prisma.propertyCategory.create({
        data: {
          name: String(name).trim(),
          description: description || null,
          parentCategoryId: parentCategoryId || null,
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:properties-categories`);
      } catch (e) { }

      return formatResponse(true, newCategory, "Category created successfully", 201);
    };

    const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const GET = withApiHandler(getCategories, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
    export const POST = withApiHandler(createCategory, { ...handlerOptions, requiredPermissions: ["settings.company"] });
