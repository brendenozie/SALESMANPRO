import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 400);
    }

    const { searchParams } = new URL(req.url);
    const blockId = searchParams.get("blockId");
    const roomId = searchParams.get("roomId");

    const whereClause: any = {
      status: "ACTIVE",
      hostelMember: { companyId },
    };

    if (blockId || roomId) {
      whereClause.room = {};
      if (blockId) whereClause.room.blockId = blockId;
      if (roomId) whereClause.room.id = roomId;
    }

    try {
      const cacheKey = buildTenantCacheKey(companyId, "residents", {
        blockId: blockId || "all",
        roomId: roomId || "all",
      });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const residents = await prisma.hostelAllocation.findMany({
        where: whereClause,
        include: {
          hostelMember: {
            include: {
              student: {
                include: { user: { select: { name: true } } },
              },
              educator: {
                include: { user: { select: { name: true } } },
              },
            },
          },
          room: { select: { roomNumber: true } },
        },
        take: 200,
      });

      const data = residents
        .map((res) => {
          const member = res.hostelMember;
          if (!member) return null;

          return {
            id: member.id,
            displayId: member.memberId || member.id.slice(-7).toUpperCase(),
            name: member.student
              ? `${member.student.firstName} ${member.student.lastName}`
              : member.educator?.user?.name || "N/A",
            room: res.room.roomNumber,
            phone: member.student?.phone || member.educator?.phone || "No Contact",
            status: "In-House",
          };
        })
        .filter(Boolean);

      try {
        await cacheSet(cacheKey, data, 60);
      } catch (e) {
        console.error("Error caching formatted residents data:", e);
      }

      return formatResponse(true, data, "Residents fetched successfully", 200);
    } catch (error) {
      console.error("[RESIDENTS_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch residents", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);
