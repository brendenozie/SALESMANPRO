import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/library/books
  const getBooksLogic = async (_request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const cacheKey = buildTenantCacheKey(companyId, "libraryBooks", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const books = await prisma.libraryBook.findMany({
      where: { companyId },
      include: {
        category: {
        select: { name: true, id: true },
      },
    },
      orderBy: { createdAt: "desc" },
      take: 500,
  });

  try {
    if (books) {
      await cacheSet(cacheKey, books, 60);
    }
  } catch (e) { }

  return formatResponse(true, books, "Archive retrieved successfully", 200);
};

export const GET = withApiHandler(getBooksLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });

// POST /api/admin/library/books
  const postBookLogic = async (request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { title, author, isbn, publisher, categoryId, status, location } = body;

      if (!title || !author || !categoryId) {
        return formatResponse(false, null, "Missing required fields.", 400);
      }

      if (!(await ownsRecords(companyId, "libraryCategory", categoryId))) {
        return formatResponse(false, null, "Category not found", 404);
      }

      // ISBN Conflict Check
      if (isbn) {
        const existing = await prisma.libraryBook.findUnique({ where: { isbn } });
        if (existing) return formatResponse(false, null, "ISBN already exists.", 409);
      }

      const newBook = await prisma.libraryBook.create({
        data: {
          title,
          author,
          isbn: isbn || null,
          publisher: publisher || null,
          status: status || "AVAILABLE",
          location: location || null,
          company: {
        connect: { id: companyId },
          },
          category: {
        connect: { id: categoryId },
        },
      },
    include: { category: true },
  });

    try {
      await cacheDel(`tenant:${companyId}:libraryBooks:*`);
      await cacheDel(`admin:libraryBooks:*`);
    } catch (e) { }

    return formatResponse(true, newBook, "Volume acquired successfully", 201);
  };

  export const POST = withApiHandler(postBookLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] });
