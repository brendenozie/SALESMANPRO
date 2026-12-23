import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const maintenanceNewSchema = z.object({
  roomId: objectIdSchema,
  category: z.string().trim().min(1, "Category is required"),
  priority: z.string().trim().min(1, "Priority is required"),
  description: z.string().trim().min(1, "Description is required"),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const userId = context.user?.id;
      if (!companyId || !userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const parsed = await parseJsonBody(req, maintenanceNewSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { roomId, category, priority, description } = parsed.data;

      const room = await prisma.hostelRoom.findFirst({
        where: { id: roomId, block: { companyId } },
        select: { id: true },
      });
      if (!room) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }

      const newTicket = await prisma.hostelMaintenanceRequest.create({
        data: {
          roomId,
          category: category as any,
          priority: priority as any,
          description,
          reportedBy: userId,
          status: "PENDING",
        },
        include: {
          room: { select: { roomNumber: true } },
          reporter: { select: { name: true } },
        },
      });

      const formatted = {
        id: `TKT-${newTicket.id.slice(-4).toUpperCase()}`,
        dbId: newTicket.id,
        room: newTicket.room.roomNumber,
        category: newTicket.category,
        issue: newTicket.description,
        priority: newTicket.priority,
        status: newTicket.status,
        reportedBy: { name: newTicket.reporter.name },
      };

      return NextResponse.json({ data: formatted });
    } catch (error) {
      console.error("[HOSTEL_MAINTENANCE_NEW_ERROR]", error);
      return NextResponse.json({ error: "Creation failed" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
