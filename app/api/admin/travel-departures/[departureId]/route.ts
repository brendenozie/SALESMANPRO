import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// PUT /api/admin/travel-departures/[departureId]
async function handlePUT(request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  const departureId = context.params?.departureId;
    if (!isValidObjectId(departureId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!companyId) return formatResponse(false, null, "Company context is required", 400);
  if (!departureId) return formatResponse(false, null, "Departure ID is required", 400);

  try {
    const existing = await prisma.tourDeparture.findFirst({
      where: { id: departureId, companyId },
    });
    if (!existing) {
      return formatResponse(false, null, "Departure not found or unauthorized", 404);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      departureDate,
      returnDate,
      cutoffDate,
      totalCapacity,
      priceOverride,
      status,
      guideId,
      guideName,
      notes,
    } = body;

    const nextCapacity =
      totalCapacity !== undefined ? parseInt(totalCapacity, 10) : existing.totalCapacity;
    if (nextCapacity < existing.bookedSeats) {
      return formatResponse(
        false,
        null,
        `Capacity (${nextCapacity}) cannot be less than already booked seats (${existing.bookedSeats})`,
        400,
      );
    }

    let nextStatus = status ?? existing.status;
    if (nextStatus === "OPEN" && nextCapacity <= existing.bookedSeats) {
      nextStatus = "FULL";
    } else if (nextStatus === "FULL" && nextCapacity > existing.bookedSeats) {
      nextStatus = "OPEN";
    }

    const updated = await prisma.tourDeparture.update({
      where: { id: departureId },
      data: {
        ...(departureDate !== undefined && { departureDate: new Date(departureDate) }),
        ...(returnDate !== undefined && { returnDate: returnDate ? new Date(returnDate) : null }),
        ...(cutoffDate !== undefined && { cutoffDate: cutoffDate ? new Date(cutoffDate) : null }),
        totalCapacity: nextCapacity,
        ...(priceOverride !== undefined && {
          priceOverride:
            priceOverride === null || priceOverride === "" ? null : parseFloat(priceOverride),
        }),
        status: nextStatus,
        ...(guideId !== undefined && { guideId: guideId || null }),
        ...(guideName !== undefined && { guideName: guideName || null }),
        ...(notes !== undefined && { notes: notes || null }),
      },
      include: {
        tourPackage: { select: { id: true, name: true, price: true, currency: true } },
      },
    });

    return formatResponse(true, updated, "Departure updated successfully");
  } catch (error: any) {
    console.error("Error updating departure:", error);
    return formatResponse(false, null, "Failed to update departure", 500);
  }
}

// DELETE /api/admin/travel-departures/[departureId]
async function handleDELETE(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  const departureId = context.params?.departureId;
    if (!isValidObjectId(departureId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!companyId) return formatResponse(false, null, "Company context is required", 400);
  if (!departureId) return formatResponse(false, null, "Departure ID is required", 400);

  try {
    const existing = await prisma.tourDeparture.findFirst({
      where: { id: departureId, companyId },
      select: { id: true, bookedSeats: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Departure not found or unauthorized", 404);
    }
    if (existing.bookedSeats > 0) {
      return formatResponse(
        false,
        null,
        "Cannot delete a departure with active booked seats. Cancel the departure instead.",
        400,
      );
    }

    await prisma.tourDeparture.delete({ where: { id: departureId } });
    return formatResponse(true, null, "Departure deleted successfully");
  } catch (error: any) {
    console.error("Error deleting departure:", error);
    return formatResponse(false, null, "Failed to delete departure", 500);
  }
}

export const PUT = withApiHandler(handlePUT, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { departureId: "tourDeparture" },
});

export const DELETE = withApiHandler(handleDELETE, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { departureId: "tourDeparture" },
});
