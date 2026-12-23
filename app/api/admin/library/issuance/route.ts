import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

  const createIssuanceSchema = z.object({
    bookId: objectIdSchema,
    memberId: objectIdSchema,
    dueDate: z.string().min(1, "dueDate is required"),
  });

  export const GET = withApiHandler(
    async (_req: NextRequest, context) => {
      const companyId = context.companyId!;
      const cacheKey = buildTenantCacheKey(companyId, "issuance", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

    const records = await prisma.libraryIssuance.findMany({
              where: { companyId },
              include: {
                book: true,
                libraryMember: {
                  include: {
                    student: true,
                    educator: { include: { user: true } },
                  },
                },
              },
              orderBy: { createdAt: "desc" },
              take: 200,
            });

            try {
              if(records) {
                await cacheSet(cacheKey, records, 60);
              }
    } catch (e) { }

  return formatResponse(true, records, "Issuance records retrieved", 200);
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createIssuanceSchema);
      if (!parsed.success) {
      return parsed.response;
    }

          const { bookId, memberId, dueDate } = parsed.data;
          const parsedDueDate = new Date(dueDate);
          if (isNaN(parsedDueDate.getTime())) {
            return formatResponse(false, null, "Invalid dueDate", 400);
          }

            const [book, member] = await Promise.all([
              prisma.libraryBook.findFirst({ where: { id: bookId, companyId }, select: { id: true } }),
              prisma.libraryMember.findFirst({ where: { id: memberId, companyId }, select: { id: true } }),
            ]);

      if(!book || !member) {
              return formatResponse(false, null, "Book or library member not found for this tenant", 404);
            }

            const transaction = await prisma.$transaction(async (tx) => {
              const issuance = await tx.libraryIssuance.create({
                data: {
                  bookId,
                  libraryMemberId: memberId,
                  companyId,
                  dueDate: parsedDueDate,
                  status: "ACTIVE",
                },
                include: { book: true },
              });

              await tx.libraryBook.update({
                where: { id: bookId },
                data: { status: "ISSUED" },
              });

              return issuance;
            });

          try {
            await cacheDel(`tenant:${companyId}:issuance:*`);
            await cacheDel(`admin:issuance:*`);
          } catch (e) { }

      return formatResponse(true, transaction, "Issuance created successfully", 201);
    } catch (error: any) {
      console.error("[LIBRARY_ISSUANCE_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to create issuance", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"] }
);
