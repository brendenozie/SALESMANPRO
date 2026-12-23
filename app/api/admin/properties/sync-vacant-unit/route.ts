import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const syncSchema = z.object({
  roomId: z.string().min(1),
});

async function syncVacantUnitToListing(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed = await parseJsonBody(req, syncSchema);
  if (!parsed.success) return parsed.response;
  const { roomId } = parsed.data;

  if (!isValidObjectId(roomId)) {
    return formatResponse(false, null, "Invalid roomId", 400);
  }

  const room = await prisma.hostelRoom.findFirst({
    where: { id: roomId, block: { companyId } },
    include: {
      block: { select: { id: true, name: true, type: true, propertyId: true } },
    },
  });

  if (!room) {
    return formatResponse(false, null, "Unit not found", 404);
  }

  if (!room.isAvailable) {
    return formatResponse(false, null, "Only vacant units can be syndicated to listings", 400);
  }

  const title = `${room.block.name} · Unit ${room.roomNumber}`;
  const existing = await prisma.marketplaceListings.findFirst({
    where: { companyId, name: title },
  });

  if (existing) {
    const updated = await prisma.marketplaceListings.update({
      where: { id: existing.id },
      data: {
        sellingPrice: room.rentPerMonth || existing.sellingPrice,
        finalPrice: room.rentPerMonth || existing.finalPrice,
        type: "For Rent",
        status: "AVAILABLE",
      },
    });
    return formatResponse(true, updated, "Vacant unit listing synced", 200);
  }

  const created = await prisma.marketplaceListings.create({
    data: {
      companyId,
      name: title,
      description: `${room.type} rental unit in ${room.block.name} (Floor ${room.floor ?? 1}, Capacity ${room.capacity}).`,
      sellingPrice: room.rentPerMonth || 0,
      finalPrice: room.rentPerMonth || 0,
      type: "For Rent",
      status: "AVAILABLE",
      isPublic: true,
    },
  });

  if (!room.block.propertyId) {
    await prisma.hostelBlock.update({
      where: { id: room.block.id },
      data: { propertyId: created.id },
    });
  }

  return formatResponse(true, created, "Vacant unit published to storefront listings", 201);
}

export const POST = withApiHandler(syncVacantUnitToListing, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage"],
});
