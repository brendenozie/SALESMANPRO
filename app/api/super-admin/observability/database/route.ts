/**
 * app/api/super-admin/observability/database/route.ts
 *
 * MongoDB & Database Health Telemetry API.
 */

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getDatabaseHealth } from "@/lib/observability/dbMonitor";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async () => {
    try {
      const health = await getDatabaseHealth();

      const recentBackups = await prisma.databaseBackup
        .findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            backupType: true,
            status: true,
            sizeBytes: true,
            createdAt: true,
            completedAt: true,
            verifiedAt: true,
            failureReason: true,
          },
        })
        .catch(() => []);

      return NextResponse.json({
        success: true,
        data: {
          health,
          recentBackups: recentBackups.map((b) => ({
            id: b.id,
            backupType: b.backupType,
            status: b.status,
            sizeBytes: Number(b.sizeBytes || 0),
            backupSizeBytes: Number(b.sizeBytes || 0),
            failureReason: b.failureReason || null,
            createdAt: b.createdAt ? b.createdAt.toISOString() : null,
            completedAt: b.completedAt ? b.completedAt.toISOString() : null,
            verifiedAt: b.verifiedAt ? b.verifiedAt.toISOString() : null,
          })),
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_DATABASE_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch database health" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
