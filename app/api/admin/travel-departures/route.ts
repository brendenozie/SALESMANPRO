import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/travel-departures?tourPackageId=...
async function handleGET(request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Company context is required", 400);

  const { searchParams } = new URL(request.url);
  const tourPackageId = searchParams.get("tourPackageId");

  try {
    const departures = await prisma.tourDeparture.findMany({
      take: 200,
      where: {
        companyId,
        ...(tourPackageId && { tourPackageId }),
      },
      include: {
        tourPackage: { select: { id: true, name: true, price: true, currency: true } },
      },
      orderBy: { departureDate: "asc" },
    });

    return formatResponse(true, departures);
  } catch (error: any) {
    console.error("Error fetching travel departures:", error);
    return formatResponse(false, null, "Failed to fetch departures", 500);
  }
}

// POST /api/admin/travel-departures
async function handlePOST(request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Company context is required", 400);

  try {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      tourPackageId,
      departureDate,
      returnDate,
      cutoffDate,
      totalCapacity,
      priceOverride,
      guideId,
      guideName,
      notes,
      status,
    } = body;

    if (!tourPackageId || !departureDate || !totalCapacity) {
      return formatResponse(
        false,
        null,
        "tourPackageId, departureDate, and totalCapacity are required",
        400,
      );
    }

    const pkg = await prisma.tourPackage.findFirst({
      where: { id: tourPackageId, companyId },
      select: { id: true },
    });
    if (!pkg) {
      return formatResponse(false, null, "Tour package not found or unauthorized", 404);
    }

    const capacityNum = parseInt(totalCapacity, 10);
    if (Number.isNaN(capacityNum) || capacityNum <= 0) {
      return formatResponse(false, null, "totalCapacity must be a positive integer", 400);
    }

    const depDate = new Date(departureDate);
    const retDate = returnDate ? new Date(returnDate) : null;
    if (retDate && retDate < depDate) {
      return formatResponse(false, null, "Return date cannot be before departure date", 400);
    }

    const departure = await prisma.tourDeparture.create({
      data: {
        companyId,
        tourPackageId,
        departureDate: depDate,
        returnDate: retDate,
        cutoffDate: cutoffDate ? new Date(cutoffDate) : null,
        totalCapacity: capacityNum,
        bookedSeats: 0,
        priceOverride:
          priceOverride !== undefined && priceOverride !== null && priceOverride !== ""
            ? parseFloat(priceOverride)
            : null,
        status: status || "OPEN",
        guideId: guideId || null,
        guideName: guideName || null,
        notes: notes || null,
      },
      include: {
        tourPackage: { select: { id: true, name: true, price: true, currency: true } },
      },
    });

    return formatResponse(true, departure, "Departure created successfully", 201);
  } catch (error: any) {
    console.error("Error creating departure:", error);
    return formatResponse(false, null, "Failed to create departure", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { tourPackageId: "tourPackage" },
});

export const POST = withApiHandler(handlePOST, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { tourPackageId: "tourPackage" },
});
