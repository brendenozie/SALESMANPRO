import { NextRequest } from "next/server";
import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isRedisAvailable } from "@/lib/redis";
import { emailQueue, emailBroadcastQueue } from "@/lib/email/queue/emailQueue";

const queueActionSchema = z.object({
  queue: z.enum(["delivery", "broadcast"]),
  action: z.enum(["retry_failed"]),
});

export const GET = withApiHandler(
  async () => {
    try {
      if (!isRedisAvailable()) {
        return formatResponse(
          true,
          {
            redisOnline: false,
            delivery: { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 },
            broadcast: { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 },
          },
          "Redis unavailable (inline fallback mode active)",
          200
        );
      }

      const [deliveryCounts, broadcastCounts] = await Promise.all([
        emailQueue.getJobCounts("waiting", "active", "delayed", "failed", "completed"),
        emailBroadcastQueue.getJobCounts("waiting", "active", "delayed", "failed", "completed"),
      ]);

      return formatResponse(
        true,
        {
          redisOnline: true,
          delivery: deliveryCounts,
          broadcast: broadcastCounts,
        },
        "Email queue metrics fetched",
        200
      );
    } catch (err: any) {
      console.error("[SuperAdmin Email Queues API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email queue metrics", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const POST = withApiHandler(
  async (req: NextRequest) => {
    try {
      const parsed = await parseJsonBody(req, queueActionSchema);
      if (!parsed.success) return parsed.response;

      if (!isRedisAvailable()) {
        return formatResponse(false, null, "Redis is currently offline", 503);
      }

      const targetQueue = parsed.data.queue === "delivery" ? emailQueue : emailBroadcastQueue;
      const failedJobs = await targetQueue.getFailed(0, 100);
      let retried = 0;

      for (const job of failedJobs) {
        try {
          await job.retry();
          retried++;
        } catch {
          // ignore individual job retry errors
        }
      }

      return formatResponse(
        true,
        { queue: parsed.data.queue, retried },
        `Re-queued ${retried} failed job(s) in ${parsed.data.queue} queue`,
        200
      );
    } catch (err: any) {
      console.error("[SuperAdmin Email Queues API] POST error:", err);
      return formatResponse(false, null, "Failed to execute queue action", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
