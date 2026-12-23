// =========================================================
// app/api/admin/event-attendees/route.ts
// =========================================================

import { checkInProblem } from "@/lib/events/checkIn";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getAttendees(request: Request, context: any) {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const eventId = searchParams.get("eventId");
  const search = searchParams.get("search");
  const status = searchParams.get("status");

  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }

  const whereClause: any = {
    event: { companyId },
  };

  if (eventId) {
    whereClause.eventId = eventId;
  }

  if (status) {
    whereClause.checkInStatus = status;
  }

  if (search && search.trim()) {
    const term = search.trim();
    whereClause.OR = [
      { fullName: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
      { ticketCode: { contains: term, mode: "insensitive" } },
    ];
  }

  const attendees = await prisma.eventTicketAttendee.findMany({
    where: whereClause,
    include: {
      event: {
        select: {
          id: true,
          title: true,
          startDateTime: true,
          location: true,
          companyId: true,
        },
      },
      ticket: {
        select: {
          id: true,
          name: true,
          ticketType: true,
          price: true,
        },
      },
      purchase: {
        select: {
          id: true,
          paymentStatus: true,
          paymentMethod: true,
          totalAmount: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      fullName: "asc",
    },
    take: 500,
  });

  return formatResponse(true, attendees, "Attendees fetched successfully", 200);
}

async function updateAttendeeStatus(request: Request, context: any) {
  const companyId = context.companyId;
  const raw_body = await request.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  const { attendeeId, id, checkInStatus } = body;
  const targetId = attendeeId || id;

  if (!targetId) {
    return formatResponse(false, null, "Attendee ID is required", 400);
  }

  const validStatuses = ["PENDING", "CHECKED_IN", "CANCELLED"];
  if (checkInStatus && !validStatuses.includes(checkInStatus)) {
    return formatResponse(
      false,
      null,
      `Invalid checkInStatus. Allowed: ${validStatuses.join(", ")}`,
      400
    );
  }

  const existing = await prisma.eventTicketAttendee.findFirst({
    where: {
      id: targetId,
      ...(companyId ? { event: { companyId } } : {}),
    },
    select: { id: true, checkInStatus: true, purchase: { select: { paymentStatus: true } } },
  });

  if (!existing) {
    return formatResponse(false, null, "Attendee not found in your store", 404);
  }

  const isCheckedIn = checkInStatus === "CHECKED_IN";

  const problem = isCheckedIn ? checkInProblem(existing) : null;

  if (problem) return formatResponse(false, null, problem, 400);
  const operator = context.user?.name || context.user?.email || "Staff";

  const updated = await prisma.eventTicketAttendee.update({
    where: { id: targetId },
    data: {
      checkInStatus: checkInStatus || (isCheckedIn ? "CHECKED_IN" : "PENDING"),
      checkedInAt: isCheckedIn ? new Date() : null,
      checkedInBy: isCheckedIn ? operator : null,
    },
    include: {
      event: true,
      ticket: true,
    },
  });

  return formatResponse(true, updated, "Attendee check-in status updated", 200);
}

export const GET = withApiHandler(getAttendees, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage", "customers.view"], companyRecords: { eventId: "event", attendeeId: "eventTicketAttendee", id: "eventTicketAttendee" },
});
export const PATCH = withApiHandler(updateAttendeeStatus, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { eventId: "event", attendeeId: "eventTicketAttendee", id: "eventTicketAttendee" },
});
export const PUT = withApiHandler(updateAttendeeStatus, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { eventId: "event", attendeeId: "eventTicketAttendee", id: "eventTicketAttendee" },
});
