/**
 * app/api/admin/outreach/analytics/route.ts
 *
 * Provides aggregated analytics on delivery, responses, channel performance,
 * provider communication costs, and AI credit consumption.
 */

import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { CommunicationService } from "@/lib/outreach/communicationService";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const analytics = await CommunicationService.getAnalytics(auth.companyId);

    return formatResponse(true, analytics, "Outreach analytics retrieved successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to retrieve analytics", 500);
  }
}

