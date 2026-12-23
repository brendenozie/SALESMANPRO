import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { dispatchExpiringMembershipReminders } from "@/server/services/fitnessService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized tenant companyId is required", 403);
    }

    const raw_body = await request.json().catch(() => ({}));
    const parsed_body = portalPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    const daysAhead = body.daysAhead ? parseInt(body.daysAhead, 10) : 7;

    const result = await dispatchExpiringMembershipReminders(companyId, daysAhead);
    return formatResponse(true, result, `Sent ${result.sentCount} expiry reminder(s)`, 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
