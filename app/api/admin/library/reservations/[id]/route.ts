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

// PUT /api/admin/library/reservations/[id]
const updateResLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const existing = await prisma.libraryReservation.findFirst({
    where: { id, book: { companyId: companyId! } },
  });
  if (!existing) {
    return formatResponse(false, null, "Reservation not found.", 404);
  }

  const updated = await prisma.libraryReservation.update({
    where: { id },
    data: {
      status: body.status || existing.status,
    },
  });

  return formatResponse(true, updated, "Reservation updated", 200);
};

export const PUT = withApiHandler(updateResLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });

// DELETE /api/admin/library/reservations/[id]
const deleteResLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  const existing = await prisma.libraryReservation.findFirst({
    where: { id, book: { companyId: companyId! } },
  });
  if (!existing) {
    return formatResponse(false, null, "Reservation not found.", 404);
  }

  await prisma.libraryReservation.delete({
    where: { id },
  });

  return formatResponse(true, null, "Reservation removed", 200);
};

export const DELETE = withApiHandler(deleteResLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });
