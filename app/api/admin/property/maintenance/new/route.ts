import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function createMaintenanceTicket(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    const userId = context.user?.id;

    if (!userId || !companyId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { roomId, category, priority, description } = body;

      if (!roomId || !isValidObjectId(roomId) || !category || !priority || !description) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
      }

        const room = await prisma.hostelRoom.findFirst({
          where: { id: roomId, block: { companyId } },
          select: { id: true },
        });
        if (!room) {
          return NextResponse.json({ error: "Room/unit not found for this tenant" }, { status: 404 });
        }

        const newTicket = await prisma.hostelMaintenanceRequest.create({
          data: {
            roomId,
            category,
            priority,
            description,
            reportedBy: userId,
            status: "PENDING",
          },
          include: {
        room: { select: { roomNumber: true } },
          reporter: { select: { name: true } },
        },
    });

      try {
        await cacheDel(`tenant:${companyId}:maintenance:*`);
        await cacheDel(`admin:maintenance:*`);
      } catch (e) { }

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

      return NextResponse.json({ data: formatted }, { status: 201 });
    } catch (error) {
      return NextResponse.json({ error: "Creation failed" }, { status: 500 });
    }
  }

  export const POST = withApiHandler(createMaintenanceTicket, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.manage"],
  });
