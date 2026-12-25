import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { leadEvent } from "@/lib/properties/leads";
import { TICKET_INCLUDE, TICKET_PRIORITIES, ticketView } from "@/lib/properties/maintenance";
import { clearPropertyCaches } from "@/lib/properties/units";

const schema = z.object({
  roomId: z.string().refine(isValidObjectId), category: z.string().trim().min(1).max(60),
  priority: z.enum(TICKET_PRIORITIES), description: z.string().trim().min(1).max(4000),
}).passthrough();

async function createMaintenanceTicket(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  const userId = context.user?.id;
  if (!userId || !companyId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose the unit, category and priority, and describe the problem" }, { status: 400 });
  const { roomId, category, priority, description } = parsed.data;
  const room = await prisma.hostelRoom.findFirst({ where: { id: roomId, block: { companyId } }, select: { id: true } });
  if (!room) return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  const ticket = await prisma.hostelMaintenanceRequest.create({
    data: { roomId, category, priority, description, reportedBy: userId, status: "PENDING", activity: [leadEvent("STATUS", "Filed by the office", { by: context.user?.name })] as any },
    include: TICKET_INCLUDE,
  });
  await clearPropertyCaches(companyId);
  return NextResponse.json({ success: true, data: ticketView(ticket) }, { status: 201 });
}

export const POST = withApiHandler(createMaintenanceTicket, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] });
