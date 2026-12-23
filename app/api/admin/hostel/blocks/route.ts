import { z } from "zod";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const createBlockSchema = z.object({
  name: z.string().trim().min(1, "Block name is required"),
  type: z.string().trim().min(1, "Block type is required"),
});

const updateBlockSchema = z.object({
  id: objectIdSchema,
  name: z.string().trim().min(1).optional(),
  type: z.string().trim().min(1).optional(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Missing companyId", 400);

    const cacheKey = buildTenantCacheKey(companyId, "blocks", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    try {
      const blocks = await prisma.hostelBlock.findMany({
        where: { companyId },
        include: {
          _count: { select: { rooms: true } },
          rooms: {
            select: {
              capacity: true,
              allocations: { where: { status: "ACTIVE" } },
            },
          },
        },
        take: 200,
      });

      const formattedBlocks = blocks.map((block) => ({
        ...block,
        roomCount: block._count.rooms,
        totalCapacity: block.rooms.reduce((acc, room) => acc + room.capacity, 0),
        totalOccupancy: block.rooms.reduce((acc, room) => acc + room.allocations.length, 0),
      }));

      try {
        if (formattedBlocks) {
          await cacheSet(cacheKey, formattedBlocks, 60);
        }
      } catch (e) {
        console.error("Error caching blocks data:", e);
      }

      return formatResponse(true, formattedBlocks, "Blocks fetched successfully", 200);
    } catch (error) {
      console.error("[BLOCK_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch blocks", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Missing companyId", 400);
      }

      const parsed = await parseJsonBody(req, createBlockSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { name, type } = parsed.data;

      const block = await prisma.hostelBlock.create({
        data: { name, type, companyId },
      });

      try {
        await cacheDel(`tenant:${companyId}:blocks:*`);
        await cacheDel(`admin:blocks:*`);
      } catch {}

      return formatResponse(true, block, "Block created successfully", 201);
    } catch (error) {
      console.error("[BLOCK_CREATE_ERROR]", error);
      return formatResponse(false, null, "Failed to create block", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);

export const PUT = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Missing companyId", 400);
      }

      const parsed = await parseJsonBody(req, updateBlockSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { id, name, type } = parsed.data;

      const existing = await prisma.hostelBlock.findFirst({
        where: { id, companyId },
      });

      if (!existing) {
        return formatResponse(false, null, "Block not found", 404);
      }

      const updated = await prisma.hostelBlock.update({
        where: { id },
        data: {
          name: name || existing.name,
          type: type || existing.type,
        },
      });

      try {
        await cacheDel(`tenant:${existing.companyId}:blocks:*`);
        await cacheDel(`admin:blocks:*`);
      } catch {}

      return formatResponse(true, updated, "Block updated successfully", 200);
    } catch (error) {
      console.error("[BLOCK_UPDATE_ERROR]", error);
      return formatResponse(false, null, "Failed to update block", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);

export const DELETE = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Missing companyId", 400);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid ID required", 400);

    try {
      const block = await prisma.hostelBlock.findFirst({
        where: { id, companyId },
        include: {
          rooms: {
            include: {
              allocations: { where: { status: "ACTIVE" } },
            },
          },
        },
      });

      if (!block) {
        return formatResponse(false, null, "Block not found", 404);
      }

      const hasActiveResidents = block.rooms.some((r) => r.allocations.length > 0);
      if (hasActiveResidents) {
        return formatResponse(false, null, "Cannot delete block with active residents", 400);
      }

      const roomIds = block.rooms.map((r) => r.id);
      if (roomIds.length > 0) {
        await Promise.all([
          prisma.hostelMaintenanceRequest.deleteMany({ where: { roomId: { in: roomIds } } }),
          prisma.hostelAllocation.deleteMany({ where: { roomId: { in: roomIds } } }),
        ]);
      }
      await prisma.hostelRoom.deleteMany({ where: { blockId: id } });
      await prisma.hostelBlock.delete({ where: { id } });

      try {
        await cacheDel(`tenant:${block.companyId}:blocks:*`);
        await cacheDel(`admin:blocks:*`);
      } catch {}

      return formatResponse(true, null, "Block deleted successfully", 200);
    } catch (error) {
      console.error("[BLOCK_DELETE_ERROR]", error);
      return formatResponse(false, null, "Cannot delete block with active rooms", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
