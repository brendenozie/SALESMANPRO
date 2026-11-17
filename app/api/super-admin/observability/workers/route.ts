/**
 * app/api/super-admin/observability/workers/route.ts
 *
 * Background Workers and BullMQ Queue Management API.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAllQueueStatuses, retryFailedQueueJobs } from "@/lib/observability/queueMonitor";
import { getRedisHealth } from "@/lib/observability/redisMonitor";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const workersPostSchema = z.object({
  queueName: z.string().trim().min(1, "queueName is required"),
  action: z.string().trim().optional(),
});

export const GET = withApiHandler(
  async () => {
    try {
      const [queues, redis] = await Promise.all([getAllQueueStatuses(), getRedisHealth()]);
      return NextResponse.json({ success: true, data: { queues, redis } });
    } catch (err) {
      console.error("[OBSERVABILITY_WORKERS_GET]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch queue and Redis telemetry" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const POST = withApiHandler(
  async (req) => {
    try {
      const parsed = await parseJsonBody(req, workersPostSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { queueName, action } = parsed.data;

      if (action === "retry") {
        const result = await retryFailedQueueJobs(queueName);
        return NextResponse.json({
          success: true,
          message: `Successfully triggered retry for ${result.retried} failed jobs on ${queueName}`,
          data: result,
        });
      }

      return NextResponse.json(
        { success: false, error: `Unsupported action: ${action}` },
        { status: 400 }
      );
    } catch (err) {
      console.error("[OBSERVABILITY_WORKERS_POST]", err);
      return NextResponse.json(
        { success: false, error: "Failed to execute queue operation" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
