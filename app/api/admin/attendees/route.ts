// =========================================================
// app/api/admin/attendees/route.ts
// =========================================================

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function updateAttendeeStatus(request: Request) {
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

  const isCheckedIn = checkInStatus === "CHECKED_IN";

  const updated = await prisma.eventTicketAttendee.update({
    where: { id: targetId },
    data: {
      checkInStatus: checkInStatus || (isCheckedIn ? "CHECKED_IN" : "PENDING"),
      checkedInAt: isCheckedIn ? new Date() : null,
    },
    include: {
      event: true,
      ticket: true,
    },
  });

  return formatResponse(true, updated, "Attendee check-in status updated", 200);
}

export const PATCH = withApiHandler(updateAttendeeStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true });
export const PUT = withApiHandler(updateAttendeeStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true });
