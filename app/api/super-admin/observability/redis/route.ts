/**
 * app/api/super-admin/observability/redis/route.ts
 *
 * Redis Memory, Cache & Broker Telemetry API.
 */

import { NextResponse } from "next/server";
import { getRedisHealth } from "@/lib/observability/redisMonitor";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async () => {
    try {
      const health = await getRedisHealth();
      return NextResponse.json({ success: true, data: health });
    } catch (err) {
      console.error("[OBSERVABILITY_REDIS_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch Redis health" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
