import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// app/api/admin/library/issuance/return-scan/route.ts

  export const GET = withApiHandler(
    async (_request: Request, context) => {
      const companyId = context.companyId!;
      const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const cacheKey = buildTenantCacheKey(companyId, "return-scan", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

    const history = await prisma.libraryIssuance.findMany({
              where: {
                companyId,
                status: "RETURNED",
                returnDate: { gte: last24Hours },
              },
              include: {
                book: true,
                libraryMember: {
                  include: {
                    student: true,
                    educator: { include: { user: true } },
                  },
                },
              },
              orderBy: { returnDate: "desc" },
              take: 200,
            });

            try {
              if(history) {
                await cacheSet(cacheKey, history, 60);
              }
    } catch (e) { }

  const formatted = history.map((h) => ({
    book: h.book.title,
    user: h.libraryMember?.student
      ? `${h.libraryMember.student.firstName} ${h.libraryMember.student.lastName}`
      : h.libraryMember?.educator?.user?.name || "Member",
    time: h.returnDate,
    status: "Restored",
  }));

  return formatResponse(true, formatted, "History retrieved", 200);
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] }
);

  const returnScanLogic = async (request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const parsedBody = await parseJsonBody(request, portalPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { searchParams } = new URL(request.url);
    const returnDate = new Date();
    const isDamaged = searchParams.get("isDamaged") === "true";
    const { identifier } = parsedBody.data as any;

      if (!identifier) {
        return formatResponse(false, null, "Missing required identifier parameter", 400);
      }

      const cacheKey = buildTenantCacheKey(companyId, "issuance", {});

      const activeIssuance = await prisma.libraryIssuance.findFirst({
        where: {
          companyId,
          status: "ACTIVE",
          OR: [
        { book: { isbn: identifier } },
        { libraryMember: { memberId: identifier } },
      ],
    },
include: {
  book: true,
    libraryMember: {
    include: {
      student: true,
educator: { include: { user: true } },
        },
      },
    },
  });

if (!activeIssuance) {
  return formatResponse(false, null, "No active issuance found for this ID", 404);
}

const updatedData = await prisma.$transaction(async (tx) => {
  const issuance = await tx.libraryIssuance.update({
    where: { id: activeIssuance.id },
      data: {
      status: "RETURNED",
      returnDate,
    },
  });

  await tx.libraryBook.update({
    where: { id: activeIssuance.bookId },
      data: {
      status: isDamaged ? "DAMAGED" : "AVAILABLE",
    },
  });

  if (isDamaged) {
    await tx.libraryFine.create({
      data: {
        issuanceId: activeIssuance.id,
        amount: 25.0,
        reason: "Physical damage reported during return",
          status: "PENDING",
    },
      });
    }

return issuance;
  });

try {
  await cacheDel(cacheKey);
} catch (e) { }

const memberName = activeIssuance.libraryMember?.student
  ? `${activeIssuance.libraryMember.student.firstName} ${activeIssuance.libraryMember.student.lastName}`
  : activeIssuance.libraryMember?.educator?.user?.name || "Member";

return formatResponse(
  true,
  {
    bookTitle: activeIssuance.book.title,
    memberName,
    returnId: updatedData.id,
  },
  "Volume successfully restored",
  200
);
};

export const POST = withApiHandler(returnScanLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"] });
