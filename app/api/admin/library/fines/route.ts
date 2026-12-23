import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  const getFinesLogic = async (request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status"); // Optional filter: PENDING or PAID

    const cacheKey = buildTenantCacheKey(companyId, "libraryFines", { status });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const fines = await prisma.libraryFine.findMany({
      where: {
        issuance: { companyId },
        status: status ? (status as any) : undefined,
      },
      include: {
        issuance: {
          include: {
            book: { select: { title: true, isbn: true } },
            libraryMember: {
              include: {
                student: { select: { firstName: true, lastName: true } },
              educator: { include: { user: { select: { name: true } } } },
      },
    },
        },
},
    },
orderBy: { createdAt: "desc" },
take: 200,
  });

try {
  if (fines) {
    await cacheSet(cacheKey, fines, 60);
  }
} catch (e) { }

return formatResponse(true, fines, "Fine ledger retrieved", 200);
};

  const patchFineLogic = async (request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { fineId } = body;

      if (!fineId || !isValidObjectId(fineId)) {
        return formatResponse(false, null, "Valid Fine ID is required.", 400);
      }

      const existing = await prisma.libraryFine.findFirst({
        where: { id: fineId, issuance: { companyId } },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Fine not found", 404);
      }

      const updatedFine = await prisma.libraryFine.update({
        where: { id: fineId },
        data: {
          status: "PAID",
          paidDate: new Date(),
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:libraryFines:*`);
        await cacheDel(`admin:libraryFines:*`);
      } catch (e) { }

      return formatResponse(true, updatedFine, "Fine settled successfully", 200);
    };

    export const GET = withApiHandler(getFinesLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });
    export const PATCH = withApiHandler(patchFineLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"] });
