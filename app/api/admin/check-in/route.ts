import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { answerCheckIn } from "@/lib/events/checkInRoute";

/** Same as /api/admin/check-in/[registrationId], with the id in the body. */
export const PUT = withApiHandler(
  async (req, context) => {
    const body = await req.json().catch(() => ({}));
    if (!isValidObjectId(body?.registrationId)) return formatResponse(false, null, "Attendee registration ID is required", 400);
    return answerCheckIn(context, body.registrationId, body.status === "ATTENDED" || body.status === "CHECKED_IN");
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["services.view", "services.manage"], companyRecords: { registrationId: "eventTicketAttendee" },
  },
);

export const PATCH = PUT;
