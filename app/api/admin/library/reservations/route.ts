import { ownsRecords } from "@/lib/auth/tenantRecords";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const getReservationsLogic = async (_request: Request, context: { companyId?: string }) => {
  const companyId = context.companyId!;
  const cacheKey = `admin:libraryReservations:${companyId}:*`;

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Reservations retrieved (Cached)", 200);
    } catch (e) { }

    const reservations = await prisma.libraryReservation.findMany({
      where: {
      book: { companyId },
      },
      include: {
        book: { select: { title: true, isbn: true, status: true } },
        libraryMember: {
          include: {
            student: { select: { firstName: true, lastName: true } },
          educator: { include: { user: { select: { name: true } } } },
      },
    },
    },
  orderBy: { createdAt: "asc" },
  take: 200,
  });

try {
  await cacheSet(cacheKey, reservations, 300);
} catch (e) { }

return formatResponse(true, reservations, "Reservation queue retrieved", 200);
};

  const postReservationLogic = async (request: Request, context: { companyId?: string }) => {
    const companyId = context.companyId!;
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { libraryMemberId, bookId, expiryDate } = body;

    if (!bookId || !isValidObjectId(bookId) || !libraryMemberId || !isValidObjectId(libraryMemberId)) {
      return formatResponse(false, null, "Valid bookId and libraryMemberId are required", 400);
    }

    const book = await prisma.libraryBook.findFirst({ where: { id: bookId, companyId } });
    if (!book) return formatResponse(false, null, "Book not found", 404);
    if (!(await ownsRecords(companyId, "libraryMember", libraryMemberId))) {
      return formatResponse(false, null, "Library member not found", 404);
    }

    const reservation = await prisma.$transaction(async (tx) => {
      const res = await tx.libraryReservation.create({
        data: {
          libraryMemberId,
          bookId,
          expiryDate: new Date(expiryDate),
        status: "PENDING",
      },
    });

    if (book.status === "AVAILABLE") {
      await tx.libraryBook.update({
        where: { id: bookId },
        data: { status: "RESERVED" },
      });
    }

    return res;
  });

  try {
    await cacheDel(`tenant:${companyId}:libraryReservations:*`);
    await cacheDel(`admin:libraryReservations:*`);
  } catch (e) { }

  return formatResponse(true, reservation, "Hold placed on volume", 201);
};

export const GET = withApiHandler(getReservationsLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage", "inventory.view"] });
export const POST = withApiHandler(postReservationLogic, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"] });
