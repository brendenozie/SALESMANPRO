import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatDistanceToNow } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

  async function getMaintenanceTickets(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {

      const cacheKey = buildTenantCacheKey(companyId, "maintenance", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

              const tickets = await prisma.hostelMaintenanceRequest.findMany({
                where: { room: { block: { companyId } } },
                include: {
                  room: {
                    select: {
                      roomNumber: true,
            block: { select: { name: true } },
                  },
                },
        reporter: {
                  select: { name: true, image: true, role: true },
                },
              },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

      const data = tickets.map((t) => ({
        id: `MNT-${t.id.slice(-5).toUpperCase()}`,
        dbId: t.id,
        room: t.room.roomNumber,
        wing: t.room.block.name,
        issue: t.description,
        priority: t.priority,
        status: t.status,
        reportedBy: {
          name: t.reporter?.name || "Anonymous",
          avatar: t.reporter?.image,
        role: t.reporter?.role,
        },
        createdAt: t.createdAt,
      timeAgo: formatDistanceToNow(new Date(t.createdAt)),
      }));

      try {
      await cacheSet(cacheKey, data, 60);
    } catch (e) { }

    return formatResponse(true, data, "Maintenance tickets fetched successfully", 200);
  } catch (error) {
    return formatResponse(false, null, "Failed to fetch tickets", 500);
  }
}

export const GET = withApiHandler(getMaintenanceTickets, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
});
