import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { dispatchExpiringMembershipReminders } from "@/server/services/fitnessService";

export const POST = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

    const body = await request.json().catch(() => ({}));
    const daysAhead = body.daysAhead ? parseInt(body.daysAhead, 10) : 7;

    const result = await dispatchExpiringMembershipReminders(companyId, daysAhead);
    return formatResponse(true, result, `Sent ${result.sentCount} expiry reminder(s)`, 200);
  },
  { requireAuth: true, requireTenant: true }
);
