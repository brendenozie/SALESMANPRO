import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { answerCheckIn } from "@/lib/events/checkInRoute";

/** Body: { status: "ATTENDED" | "CHECKED_IN" } admits. Anything else takes the check-in back. */
export const PUT = withApiHandler(
  async (req, context) => {
    const registrationId = (await context.params)?.registrationId;
    if (!isValidObjectId(registrationId)) return formatResponse(false, null, "Invalid ID format", 400);
    const body = await req.json().catch(() => ({}));
    return answerCheckIn(context, registrationId, body?.status === "ATTENDED" || body?.status === "CHECKED_IN");
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["services.view", "services.manage"], companyRecords: { registrationId: "eventTicketAttendee" },
  },
);

export const PATCH = PUT;
