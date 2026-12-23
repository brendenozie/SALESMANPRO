import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

  async function getResidents(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const { searchParams } = new URL(req.url);
    const blockId = searchParams.get("blockId");
    const roomId = searchParams.get("roomId");

    if (blockId && !isValidObjectId(blockId)) {
      return formatResponse(false, null, "Invalid blockId", 400);
    }
    if (roomId && !isValidObjectId(roomId)) {
      return formatResponse(false, null, "Invalid roomId", 400);
    }

    const whereClause: any = {
      status: "ACTIVE",
      hostelMember: { companyId },
      room: {
        block: { companyId },
        ...(blockId ? { blockId } : {}),
        ...(roomId ? { id: roomId } : {}),
      },
    };

    try {
      const cacheKey = buildTenantCacheKey(companyId, "residents", {
        blockId: blockId || "",
        roomId: roomId || "",
      });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const residents = await prisma.hostelAllocation.findMany({
        where: whereClause,
        take: 200,
        include: {
          hostelMember: {
            include: {
              student: { include: { user: { select: { name: true } } } },
              educator: { include: { user: { select: { name: true } } } },
              consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
            },
          },
          room: true,
        },
      });

      const data = residents
        .map((res) => {
          const member = res.hostelMember;
          if (!member) return null;

          return {
            id: member.id,
            allocationId: res.id,
            displayId: member.memberId || member.id.slice(-7).toUpperCase(),
            name: member.student
              ? `${member.student.firstName} ${member.student.lastName}`
              : member.educator?.user?.name || member.consumer?.user?.name || "N/A",
            room: res.room.roomNumber,
            phone: member.student?.phone || member.educator?.phone || member.consumer?.user?.phone || "No Contact",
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
  }

  export const GET = withApiHandler(getResidents, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
  });
