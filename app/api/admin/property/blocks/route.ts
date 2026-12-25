import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { clearPropertyCaches, syncUnit } from "@/lib/properties/units";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getBlocks(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const cacheKey = buildTenantCacheKey(companyId, "blocks", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }


    const blocks = await prisma.hostelBlock.findMany({
      where: { companyId },
      take: 200,
      include: {
        _count: { select: { rooms: true } },
        rooms: {
          select: {
            capacity: true,
          allocations: { where: { status: "ACTIVE" } },
    },
      },
},
  });

  const formattedBlocks = blocks.map((block) => ({
    ...block,
    roomCount: block._count.rooms,
    totalCapacity: block.rooms.reduce((acc, room) => acc + room.capacity, 0),
    totalOccupancy: block.rooms.reduce((acc, room) => acc + room.allocations.length, 0),
  }));

  try {
    await cacheSet(cacheKey, formattedBlocks, 60);
  } catch(e) {
    console.error("Error caching blocks data:", e);
  }

  return formatResponse(true, formattedBlocks, "Blocks fetched successfully", 200);
}

  async function createBlock(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, type, propertyId } = body;

    if (!name || !type) {
      return formatResponse(false, null, "Missing required fields: name, type", 400);
    }

    const block = await prisma.hostelBlock.create({
    data: {
        name,
        type,
        companyId,
        ...(propertyId && isValidObjectId(propertyId) ? { propertyId } : {}),
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:blocks:*`);
      await cacheDel(`admin:blocks:*`);
    } catch (e) { }

    return formatResponse(true, block, "Block created successfully", 201);
  }

  /** Rename a building, or link it to the website listing that advertises its units. */
  async function updateBlock(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
    const id = new URL(req.url).searchParams.get("id");
    if (!isValidObjectId(id) || !(await prisma.hostelBlock.count({ where: { id: id!, companyId } }))) return formatResponse(false, null, "Block not found", 404);
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const { name, type, propertyId } = parsed_body.data as any;
    if (name !== undefined && !String(name).trim()) return formatResponse(false, null, "Enter a name", 400);
    const block = await prisma.hostelBlock.update({
      where: { id: id! },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}), ...(type ? { type } : {}),
        ...(propertyId !== undefined ? { propertyId: isValidObjectId(propertyId) ? propertyId : null } : {}),
      },
    });
    const unit = await prisma.hostelRoom.findFirst({ where: { blockId: block.id }, select: { id: true } });
    if (unit) await syncUnit(companyId, unit.id);
    else await clearPropertyCaches(companyId);
    return formatResponse(true, block, "Block saved", 200);
  }

    async function deleteBlock(req: Request, context: HandlerContext) {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

      const { searchParams } = new URL(req.url);
      const id = searchParams.get("id");

      if (!isValidObjectId(id)) return formatResponse(false, null, "Valid block ID required", 400);

      const existing = await prisma.hostelBlock.findFirst({
        where: { id: id!, companyId },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Block not found", 404);
      }

      // Deleting a building deletes its units with it, so it must have nothing worth keeping.
      const used = await prisma.hostelRoom.count({ where: { blockId: id!, OR: [{ allocations: { some: { status: "ACTIVE" } } }, { hostelFees: { some: {} } }] } });
      const leases = await prisma.propertyLease.count({ where: { companyId, blockId: id! } });
      if (used || leases) return formatResponse(false, null, "This building has tenants, leases or invoices and cannot be deleted", 409);

      try {
        await prisma.hostelBlock.delete({ where: { id: id! } });

        try {
          await cacheDel(`tenant:${companyId}:blocks:*`);
          await cacheDel(`admin:blocks:*`);
        } catch (e) { }

        return formatResponse(true, null, "Block deleted successfully", 200);
      } catch (error) {
        return formatResponse(false, null, "Cannot delete block with active rooms", 400);
      }
    }

    const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const GET = withApiHandler(getBlocks, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"], companyRecords: { propertyId: "marketplaceListings" } });
    export const POST = withApiHandler(createBlock, { ...handlerOptions, requiredPermissions: ["property.manage"], companyRecords: { propertyId: "marketplaceListings" } });
    export const PUT = withApiHandler(updateBlock, { ...handlerOptions, requiredPermissions: ["property.manage"], companyRecords: { propertyId: "marketplaceListings" } });
    export const DELETE = withApiHandler(deleteBlock, { ...handlerOptions, requiredPermissions: ["property.manage"] });
