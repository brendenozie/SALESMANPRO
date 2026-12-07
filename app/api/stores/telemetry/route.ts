/**
 * app/api/stores/telemetry/route.ts
 *
 * Lightweight onboarding funnel telemetry endpoint.
 * Tracks manual vs AI completion, draft activity, fallback recovery, and preview usage.
 */

import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { z } from "zod";

export const dynamic = "force-dynamic";

const telemetrySchema = z.object({
  event: z.enum([
    "draft_started",
    "step_completed",
    "ai_proposal_accepted",
    "ai_proposal_rejected",
    "ai_fallback_triggered",
    "business_imported",
    "preview_opened",
    "store_created",
    "store_updated",
  ]),
  device: z.enum(["DESKTOP", "MOBILE", "ANDROID"]).optional().default("DESKTOP"),
  meta: z.record(z.union([z.string().max(120), z.number(), z.boolean(), z.null()])).optional(),
  ts: z.string().optional(),
});

async function recordTelemetry(req: Request, context: any) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return formatResponse(false, null, "Invalid JSON", 400);
  }

  const parsed = telemetrySchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(false, null, "Invalid telemetry event", 400);
  }

  console.info(
    JSON.stringify({
      type: "ONBOARDING_TELEMETRY",
      userId: context?.user?.id || "anonymous",
      ...parsed.data,
      receivedAt: new Date().toISOString(),
    })
  );

  return formatResponse(true, { recorded: true }, "Recorded", 202);
}

export const POST = withApiHandler(recordTelemetry, {
  requireAuth: true,
  requireRateLimit: true,
});
