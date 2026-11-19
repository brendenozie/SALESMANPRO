import { cacheDel } from "@/lib/cache";
import prisma from '@/server/db/prismadb';
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { Prisma } from '@prisma/client';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// --- PUT Handler Core Logic ---

async function handlePutCategory(request: Request, context: { params: { id: string }; companyId?: string; user?: any }) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, 'Unauthorized tenant context', 403);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name, slug, description, image, sortOrder, visible } = body;

  try {
    const existing = await prisma.productCategory.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, 'Product category not found.', 404);
    }

    const updatedCategory = await prisma.productCategory.update({
      where: { id },
      data: {
        name: name || undefined,
        slug: slug || undefined,
        description: description || undefined,
        image: image || undefined,
        sortOrder: typeof sortOrder === 'number' ? sortOrder : undefined,
        visible: typeof visible === 'boolean' ? visible : undefined,
        updatedAt: new Date(),
        updatedBy: context.user?.id || 'admin',
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:menu-categories:*`);
      await cacheDel(`tenant:${updatedCategory.slug || updatedCategory.id}:menu-categories:*`);
      await cacheDel(`admin:menu-categories:*`);
    } catch (e) {}
    return formatResponse(true, updatedCategory, "Product category updated successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002' && error.meta?.target) {
        return formatResponse(false, null, 'A category with this slug already exists.', 409);
      }
      if (error.code === 'P2025') {
        return formatResponse(false, null, 'Product category not found.', 404);
      }
    }
    throw error;
  }
}

// --- DELETE Handler Core Logic ---

async function handleDeleteCategory(request: Request, context: { params: { id: string }; companyId?: string }) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, 'Unauthorized tenant context', 403);
  }

  try {
    const existing = await prisma.productCategory.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, 'Product category not found.', 404);
    }

    await prisma.productCategory.delete({
      where: { id },
    });

    try {
      await cacheDel(`tenant:${companyId}:menu-categories:*`);
      await cacheDel(`tenant:${id}:menu-categories:*`);
      await cacheDel(`admin:menu-categories:*`);
    } catch (e) {}
    return formatResponse(true, null, 'Product category deleted successfully', 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return formatResponse(false, null, 'Product category not found.', 404);
    }
    throw error;
  }
}

export const PUT = withApiHandler(handlePutCategory, { requireAuth: true, requireTenant: true });
export const DELETE = withApiHandler(handleDeleteCategory, { requireAuth: true, requireTenant: true });
