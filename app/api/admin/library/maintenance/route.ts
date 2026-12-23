import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET: Fetch all books currently in DAMAGED status
const getMaintenanceList = async (request: Request, context: { companyId?: string }) => {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;

  if (!companyId) return formatResponse(false, null, "Company ID required", 400);

  const cacheKey = buildTenantCacheKey(companyId, "maintenance", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const damagedBooks = await prisma.libraryBook.findMany({
    where: { 
      companyId,
      status: "DAMAGED" 
    },
    include: {
      category: true,
      // Optional: Get the last issuance to see who reported the damage
      issuances: {
        take: 1,
        orderBy: { returnDate: 'desc' },
        include: { libraryMember: { include: { student: true, educator: { include: { user: true } } } } }
      }
    },
    orderBy: { updatedAt: 'desc' }
  });

  try {
    if (damagedBooks) {
      await cacheSet(cacheKey, damagedBooks, 60);
    }
  } catch (e) {}

  return formatResponse(true, damagedBooks, "Maintenance list retrieved", 200);
};

// PATCH: Mark a book as repaired
const repairBook = async (request: Request, context: any) => {
  const companyId = context.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { bookId } = body;

  if (!bookId || !(await ownsRecords(companyId, "libraryBook", bookId))) {
    return formatResponse(false, null, "Book not found", 404);
  }

  const updatedBook = await prisma.libraryBook.update({
    where: { id: bookId },
    data: { status: "AVAILABLE" }
  });

  // Invalidate cache for maintenance list
  const cacheKey = buildTenantCacheKey(updatedBook.companyId, "maintenance", {});
  try { await cacheDel(cacheKey); } catch (e) {}

  return formatResponse(true, updatedBook, "Volume restored to circulation", 200);
};

export const GET = withApiHandler(getMaintenanceList, { requireAuth: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });
export const PATCH = withApiHandler(repairBook, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });