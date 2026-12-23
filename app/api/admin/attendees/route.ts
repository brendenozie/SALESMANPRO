// =========================================================
// app/api/admin/attendees/route.ts
// =========================================================

import { checkInProblem } from "@/lib/events/checkIn";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";

const attendeeUpdateSchema = z.object({
  attendeeId: z.string().optional(),
  id: z.string().optional(),
  checkInStatus: z.enum(["PENDING", "CHECKED_IN", "CANCELLED"]).optional(),
});

async function updateAttendeeStatus(request: Request, context: any) {
  const raw_body = await request.json().catch(() => ({}));
  const parsed_body = attendeeUpdateSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const { attendeeId, id, checkInStatus } = parsed_body.data;
  const targetId = attendeeId || id;

  if (!targetId || !isValidObjectId(targetId)) {
    return formatResponse(false, null, "Valid Attendee ID is required", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const existing = await prisma.eventTicketAttendee.findFirst({
    where: { id: targetId, event: { companyId } },
    select: { id: true, checkInStatus: true, purchase: { select: { paymentStatus: true } } },
  });
  if (!existing) {
    return formatResponse(false, null, "Attendee not found in your store", 404);
  }

  const isCheckedIn = checkInStatus === "CHECKED_IN";

  const problem = isCheckedIn ? checkInProblem(existing) : null;

  if (problem) return formatResponse(false, null, problem, 400);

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

export const PATCH = withApiHandler(updateAttendeeStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"] });
export const PUT = withApiHandler(updateAttendeeStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"] });
