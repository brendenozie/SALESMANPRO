import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

interface RouteParams {
  params: Promise<{ id?: string; eventId?: string }>;
}

    export const GET = withApiHandler(
      async (req: NextRequest, context, routeContext: RouteParams) => {
        try {
          const resolvedParams = await routeContext.params;
          const eventId = resolvedParams.id || resolvedParams.eventId;

          if (!eventId || !isValidObjectId(eventId)) {
            return NextResponse.json({ message: "Valid Event ID is required" }, { status: 400 });
          }

          const event = await prisma.event.findFirst({
            where: { id: eventId, companyId: context.companyId! },
            select: { id: true },
          });
          if (!event) {
            return NextResponse.json({ message: "Event not found" }, { status: 404 });
          }

          const { searchParams } = new URL(req.url);
          const search = searchParams.get("search")?.trim().toLowerCase() || "";

          const whereClause: any = {
            eventId,
          };

                  if(search) {
                    whereClause.OR = [
                      { fullName: { contains: search, mode: "insensitive" } },
                      { email: { contains: search, mode: "insensitive" } },
                      { ticketCode: { contains: search, mode: "insensitive" } },
                    ];
                  }

      const registrations = await prisma.eventTicketAttendee.findMany({
                    where: whereClause,
                    include: {
                      ticket: {
                        select: {
                          name: true,
                        },
                      },
                    },
          orderBy: { fullName: "asc" },
          take: 1000,
      });

    const formattedAttendees = registrations.map((reg) => ({
      id: reg.id,
      name: reg.fullName,
      email: reg.email,
      ticketCode: reg.ticketCode,
      ticketType: reg.ticket?.name || "General Admission",
      checkedIn: reg.checkInStatus === "CHECKED_IN",
      checkedInAt: reg.checkedInAt?.toISOString() || null,
      checkedInBy: reg.checkedInBy || null,
    }));

return NextResponse.json(formattedAttendees, { status: 200 });
    } catch (error: any) {
  console.error("[ATTENDEES_FETCH_ERR]:", error);
  return NextResponse.json(
    {
      message: "Internal infrastructure processing failure compiling registrations.",
    },
    { status: 500 }
  );
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "event", eventId: "event" } }
);
