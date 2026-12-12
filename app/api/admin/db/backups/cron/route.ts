/**
 * app/api/admin/db/backups/cron/route.ts
 *
 * Dedicated Cron Endpoint for automated scheduled backups.
 * Can be invoked by external cron (e.g., cron-job.org, GitHub Actions, Vercel Cron)
 * or server crontab via GET / POST with ?key=CRON_SECRET or Super Admin session.
 */

import { NextRequest, NextResponse } from "next/server";
import { backupService } from "@/lib/backup/backupService";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // Allow sufficient duration for backup

export const GET = withApiHandler(
  async (req: NextRequest) => handleCron(req),
  { requireAuth: false, requireTenant: false, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (req: NextRequest) => handleCron(req),
  { requireAuth: false, requireTenant: false, requireRateLimit: true }
);

async function handleCron(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const cronKey = searchParams.get("key");
  const authHeader = req.headers.get("authorization");

  const validSecret =
    process.env.CRON_SECRET ||
    process.env.BACKUP_CRON_SECRET ||
    process.env.NEXTAUTH_SECRET;

  const hasValidSecret =
    (validSecret && cronKey === validSecret) ||
    (validSecret && authHeader === `Bearer ${validSecret}`);

  let isSuperAdminSession = false;
  if (!hasValidSecret) {
    const session = await getAuthSession();
    const role = ((session?.user as any)?.role || "").toUpperCase();
    isSuperAdminSession = Boolean((session?.user as any)?.id && role === "SUPER_ADMIN");
  }

  if (!hasValidSecret && !isSuperAdminSession) {
    return NextResponse.json({ error: "Unauthorized cron execution" }, { status: 401 });
  }

  try {
    const config = await prisma.backupSystemConfig.findFirst();
    if (config && config.enabled === false) {
      return NextResponse.json({
        success: true,
        message: "Backups are currently disabled in backupSystemConfig",
      });
    }
    if (config?.dailyEnabled === false) {
      return NextResponse.json({
        success: true,
        message: "Daily backups are disabled in backupSystemConfig",
      });
    }

    const type = (searchParams.get("type") || "DAILY") as any;
    const backupRecord = await backupService.triggerBackup(
      type,
      "SYSTEM_AUTOMATED_SCHEDULER",
    );

    return NextResponse.json({
      success: true,
      message: `Automated backup (${type}) enqueued/started successfully`,
      backupId: backupRecord.id,
      startedAt: backupRecord.startedAt,
    });
  } catch (error: any) {
    console.error("[BackupCron] Execution error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to trigger automated backup",
      },
      { status: 500 }
    );
  }
}
