/**
 * app/api/super-admin/observability/servers/route.ts
 *
 * Infrastructure Server Fleet & Node Resource Telemetry API.
 */

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { collectServerMetrics, syncServerHeartbeat } from "@/lib/observability/serverCollector";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async () => {
    try {
      await syncServerHeartbeat().catch(() => { });

      const servers = await prisma.monitoringServer.findMany({
        orderBy: { serverId: "asc" },
        take: 100,
      });

      let serverList = servers;
      if (serverList.length === 0) {
        const local = await collectServerMetrics();
        serverList = [
          {
            id: "local",
            serverId: local.serverId,
            name: local.name,
            hostname: local.hostname,
            ipAddress: null,
            environment: local.environment,
            region: local.region,
            role: local.role as any,
            status: local.status as any,
            version: "2.5.0",
            uptimeSeconds: local.uptimeSeconds,
            cpuUsagePercent: local.cpuUsagePercent,
            memoryTotalBytes: local.memoryTotalBytes,
            memoryUsedBytes: local.memoryUsedBytes,
            swapTotalBytes: 0,
            swapUsedBytes: 0,
            diskTotalBytes: local.diskTotalBytes,
            diskUsedBytes: local.diskUsedBytes,
            loadAvg1m: local.loadAvg1m,
            loadAvg5m: local.loadAvg5m,
            loadAvg15m: local.loadAvg15m,
            eventLoopLagMs: local.eventLoopLagMs,
            heapUsedBytes: local.heapUsedBytes,
            pm2ProcessCount: local.pm2ProcessCount,
            activeServices: local.activeServices,
            metadata: null,
            lastHeartbeatAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ];
      }

      const localMetrics = await collectServerMetrics().catch(() => null);

      return NextResponse.json({
        success: true,
        data: {
          servers: serverList.map((s) => ({
            ...s,
            lastHeartbeatAt: s.lastHeartbeatAt.toISOString(),
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
          })),
          localDetails: localMetrics,
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_SERVERS_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch server telemetry" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
