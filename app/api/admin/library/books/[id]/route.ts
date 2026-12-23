import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface RouteParams {
  params: Promise<{ id: string }>;
}

// PUT /api/admin/library/books/[id]
const updateBookLogic = async (request: Request, context: any) => {
  const { id } = await (context.params || context);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryBook.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Book not found in this company.", 404);
  }

  if (!(await ownsRecords(companyId, "libraryCategory", body.categoryId))) {
    return formatResponse(false, null, "Category not found", 404);
  }

  const updatedBook = await prisma.libraryBook.update({
    where: { id },
    data: {
      title: body.title,
      author: body.author,
      isbn: body.isbn,
      publisher: body.publisher,
      status: body.status,
      location: body.location,
      ...(body.categoryId ? { categoryId: body.categoryId } : {}),
      ...(body.shelfLocation ? { shelfLocation: body.shelfLocation } : {}),
      ...(body.condition ? { condition: body.condition } : {}),
      ...(body.integrity !== undefined ? { integrity: Number(body.integrity) } : {}),
    },
    include: { category: true },
  });

  try {
    await cacheDel(`tenant:${companyId}:libraryBooks:*`);
    await cacheDel(`admin:libraryBooks:*`);
  } catch (e) {}

  return formatResponse(true, updatedBook, "Archive record updated", 200);
};

export const PUT = withApiHandler(updateBookLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });

// DELETE /api/admin/library/books/[id]
const deleteBookLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryBook.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Book not found in this company.", 404);
  }

  // Clean dependent reservations and issuances safely
  await prisma.libraryReservation.deleteMany({ where: { bookId: id } });
  await prisma.libraryIssuance.deleteMany({ where: { bookId: id } });

  await prisma.libraryBook.delete({
    where: { id },
  });

  try {
    await cacheDel(`tenant:${companyId}:libraryBooks:*`);
    await cacheDel(`admin:libraryBooks:*`);
  } catch (e) {}

  return formatResponse(true, null, "Volume removed from archive", 200);
};

export const DELETE = withApiHandler(deleteBookLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });
