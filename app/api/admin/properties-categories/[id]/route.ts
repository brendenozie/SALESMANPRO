import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateCategorySchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  parentCategoryId: z.string().nullable().optional(),
});

const getCategory = async (_request: Request, context: HandlerContext) => {
  const id = context.params?.id;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const category = await prisma.propertyCategory.findUnique({
    where: { id },
    include: {
      _count: { select: { properties: true } },
      parentCategory: { select: { id: true, name: true } },
    },
  });

  if (!category) {
    return formatResponse(false, null, "Category not found", 404);
  }

  return formatResponse(
    true,
    { ...category, propertyCount: category._count.properties, _count: undefined },
    "Category fetched successfully",
    200
  );
};

const updateCategory = async (request: Request, context: HandlerContext) => {
  const id = context.params?.id;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const parsedBody = await parseJsonBody(request, updateCategorySchema);
  if (!parsedBody.success) return parsedBody.response;
  const { name, description, parentCategoryId } = parsedBody.data;

  if (parentCategoryId && !isValidObjectId(parentCategoryId)) {
    return formatResponse(false, null, "Invalid parentCategoryId", 400);
  }

  const updatedCategory = await prisma.propertyCategory.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(parentCategoryId !== undefined ? { parentCategoryId } : {}),
    },
  });

  return formatResponse(true, updatedCategory, "Category updated successfully", 200);
};

const deleteCategory = async (_request: Request, context: HandlerContext) => {
  const id = context.params?.id;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const propertiesCount = await prisma.property.count({
    where: { categoryId: id },
  });

  if (propertiesCount > 0) {
    return formatResponse(
      false,
      null,
      `Cannot delete category. It is associated with ${propertiesCount} properties.`,
      409
    );
  }

  await prisma.propertyCategory.delete({ where: { id } });
  return formatResponse(true, null, "Category deleted successfully", 200);
};

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getCategory, handlerOptions);
export const PUT = withApiHandler(updateCategory, handlerOptions);
export const DELETE = withApiHandler(deleteCategory, handlerOptions);
