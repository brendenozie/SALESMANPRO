import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const getInventory = async (_request: Request, context: { companyId?: string }) => {
  const companyId = context.companyId!;
  const cacheKey = buildTenantCacheKey(companyId, "inventory", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const books = await prisma.libraryBook.findMany({
      where: { companyId },
      select: {
        id: true,
        title: true,
        category: true,
        shelfLocation: true,
        condition: true,
        integrity: true,
        lastAudit: true,
        status: true,
    },
      take: 500,
  });

  try {
    if (books) {
      await cacheSet(cacheKey, books, 60);
    }
  } catch (e) { }

  return formatResponse(true, books, "Inventory data synced", 200);
};

export const PATCH = withApiHandler(
  async (request: Request, context) => {
    const companyId = context.companyId!;
    const parsedBody = await parseJsonBody(request, portalPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { bookId, integrity, condition } = parsedBody.data as any;

      if (!bookId || !isValidObjectId(bookId)) {
        return formatResponse(false, null, "Valid bookId is required", 400);
      }

          const existing = await prisma.libraryBook.findFirst({
            where: { id: bookId, companyId },
            select: { id: true },
          });
          if(!existing) {
            return formatResponse(false, null, "Book not found", 404);
          }

    const updatedBook = await prisma.libraryBook.update({
      where: { id: bookId },
      data: {
        lastAudit: new Date(),
        integrity: integrity ?? undefined,
        condition: condition ?? undefined,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:inventory:*`);
      await cacheDel(`admin:inventory:*`);
    } catch (e) { }

    return formatResponse(true, updatedBook, "Audit log updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage", "inventory.edit"] }
);

export const GET = withApiHandler(getInventory, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });
