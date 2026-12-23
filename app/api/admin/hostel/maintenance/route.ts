import { findForeignLink } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatDistanceToNow } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createMaintenanceSchema = z.object({
  roomId: objectIdSchema,
  category: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  description: z.string().trim().min(1).optional(),
  reportedBy: objectIdSchema.optional(),
});

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "maintenance", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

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
            select: {
              name: true,
              image: true,
              role: true,
            },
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
        category: t.category,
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
      } catch (e) {
        console.error("Error caching maintenance data:", e);
      }

      return formatResponse(true, data, "Maintenance tickets fetched successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch tickets", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

      const parsed = await parseJsonBody(req, createMaintenanceSchema);
      if (!parsed.success) return parsed.response;

      const { roomId, category, priority, description, reportedBy: bodyReporter } = parsed.data;
      const foreign = await findForeignLink(companyId, { user: bodyReporter });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);
      const reportedBy = bodyReporter || context.user?.id;

      if (!reportedBy) {
        return formatResponse(false, null, "Missing reporter user", 400);
      }

      const room = await prisma.hostelRoom.findFirst({
        where: { id: roomId, block: { companyId } },
        select: { id: true },
      });
      if (!room) {
        return formatResponse(false, null, "Room not found in this company", 404);
      }

      const newTicket = await prisma.hostelMaintenanceRequest.create({
        data: {
          roomId,
          category: (category || "GENERAL") as any,
          priority: (priority || "MEDIUM") as any,
          description: description || "Maintenance requested",
          reportedBy,
          status: "PENDING",
        },
        include: {
          room: {
            select: {
              roomNumber: true,
              block: { select: { name: true } },
            },
          },
          reporter: { select: { name: true, image: true, role: true } },
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:maintenance:*`),
          cacheDel(`admin:maintenance:*`),
        ]);
      } catch (e) {}

      const formatted = {
        id: `MNT-${newTicket.id.slice(-5).toUpperCase()}`,
        dbId: newTicket.id,
        room: newTicket.room.roomNumber,
        wing: newTicket.room.block?.name || "",
        issue: newTicket.description,
        priority: newTicket.priority,
        status: newTicket.status,
        category: newTicket.category,
        reportedBy: { name: newTicket.reporter?.name || "Staff" },
        createdAt: newTicket.createdAt,
        timeAgo: "just now",
      };

      return formatResponse(true, formatted, "Ticket created successfully", 201);
    } catch (error: any) {
      console.error("[MAINTENANCE_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to create maintenance ticket", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] },
);
