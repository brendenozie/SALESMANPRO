// =========================================================
// app/api/admin/attendees/route.ts
// =========================================================

import { operatorName, setAttendeeStatus } from "@/lib/events/checkIn";
import { hasAnyPermission } from "@/lib/rbac";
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

  const result = await setAttendeeStatus({
    attendeeId: targetId,
    companyId,
    status: checkInStatus || "PENDING",
    operator: operatorName(context.user),
    mayManage: hasAnyPermission(context.authContext, ["services.manage"]),
  });
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  return formatResponse(true, result.attendee, "Attendee check-in status updated", 200);
}

export const PATCH = withApiHandler(updateAttendeeStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"] });
export const PUT = withApiHandler(updateAttendeeStatus, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"] });
