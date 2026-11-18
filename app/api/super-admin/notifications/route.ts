import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { NotificationSeverity, NotificationChannel } from "@/lib/notifications/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const broadcastSchema = z.object({
  title: z.string().trim().min(1, "Title and message are required."),
  message: z.string().trim().min(1, "Title and message are required."),
  severity: z.string().trim().default("INFO"),
  targetScope: z.enum(["ALL", "SUPER_ADMINS", "STORE_ADMINS", "SPECIFIC_COMPANY"]).default("ALL"),
  companyId: objectIdSchema.optional().nullable(),
  actionUrl: z.string().trim().optional().nullable(),
  channels: z.array(z.string()).default(["IN_APP"]),
});

/**
 * Super Admin Notification Operations API
 */
    export const GET = withApiHandler(
      async () => {
        try {

          // 1. Overall stats
          const [
            totalNotifications,
            totalRecipients,
            totalDevices,
            deliveriesByStatus,
            devicesByPlatform,
          ] = await Promise.all([
            (prisma as any).notification.count(),
            (prisma as any).notificationRecipient.count(),
            (prisma as any).notificationDevice.count({ where: { isActive: true } }),
            (prisma as any).notificationDeliveryAttempt.groupBy({
              by: ["status"],
              _count: { status: true },
            }),
            (prisma as any).notificationDevice.groupBy({
              by: ["platform"],
              where: { isActive: true },
              _count: { platform: true },
            }),
          ]);

          // 2. Recent notifications with summary
          const recentNotifications = await (prisma as any).notification.findMany({
            take: 25,
            orderBy: { createdAt: "desc" },
            include: {
              recipients: {
                select: {
                  id: true,
                  userId: true,
                  read: true,
                  readAt: true,
                  acknowledgedAt: true,
                },
              },
              deliveries: {
                select: {
                  id: true,
                  channel: true,
                  status: true,
                  error: true,
                  sentAt: true,
                },
              },
            },
          });

          // 3. Recent failed delivery attempts for incident inspection
          const failedDeliveries = await (prisma as any).notificationDeliveryAttempt.findMany({
            where: { status: "FAILED" },
            take: 15,
            orderBy: { createdAt: "desc" },
            include: {
              notification: {
                select: {
                  id: true,
                  title: true,
                  eventType: true,
                  severity: true,
                },
              },
            },
          });

          // 4. Active devices with safe user lookup
          const rawDevices = await (prisma as any).notificationDevice.findMany({
            take: 20,
            orderBy: { lastSeenAt: "desc" },
          });

          const userIds = Array.from(
            new Set(rawDevices.map((d: any) => d.userId).filter(Boolean))
          ) as string[];

          const users = await prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true, email: true, role: true },
            take: 100,
          });
          const userMap = new Map(users.map((u) => [u.id, u]));

          const recentDevices = rawDevices.map((d: any) => ({
            ...d,
            user: userMap.get(d.userId) || { email: "Terminal Device", name: "Client Terminal" },
          }));

          return NextResponse.json({
            success: true,
            stats: {
              totalNotifications,
              totalRecipients,
              totalDevices,
              deliveriesByStatus: deliveriesByStatus.reduce((acc: any, curr: any) => {
                acc[curr.status] = curr._count.status;
                return acc;
              }, {}),
              devicesByPlatform: devicesByPlatform.reduce((acc: any, curr: any) => {
                acc[curr.platform] = curr._count.platform;
                return acc;
              }, {}),
            },
            recentNotifications,
            failedDeliveries,
            recentDevices,
          });
    } catch (error: any) {
    console.error("[SUPER_ADMIN_NOTIFICATIONS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to load notification telemetry" },
      { status: 500 }
    );
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);

/**
 * Super Admin Broadcast & Manual Notification Publisher
 */
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        const companyId = context.companyId || context.user?.companyId;
        try {
          const parsed = await parseJsonBody(req, broadcastSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const {
            title,
            message,
            severity,
            targetScope,
            companyId,
            actionUrl,
            channels,
          } = parsed.data;

          let recipientPolicy: any = { type: "SUPER_ADMINS" };

          if (targetScope === "SUPER_ADMINS") {
            recipientPolicy = { type: "SUPER_ADMINS" };
          } else if (targetScope === "STORE_ADMINS") {
            recipientPolicy = { type: "STORE_ADMINS" };
          } else if (targetScope === "SPECIFIC_COMPANY" && companyId) {
            recipientPolicy = { type: "COMPANY_ADMINS" };
          } else {
            // Platform-wide announcement: target all active users
            const allUsers = await prisma.user.findMany({
              where: { isActive: true },
              select: { id: true },
              take: 10000,
            });
            recipientPolicy = {
              type: "SPECIFIC_USERS",
              userIds: allUsers.map((u) => u.id),
            };
          }

          const result = await NotificationService.publishEvent({
            title,
            message,
            eventType: targetScope === "ALL" ? "PLATFORM_ANNOUNCEMENT" : "STORE_ANNOUNCEMENT",
            severity: severity as NotificationSeverity,
            companyId: companyId || undefined,
            actionUrl: actionUrl || undefined,
            resourceType: "announcement",
            recipientPolicy,
            channels: channels as NotificationChannel[],
            idempotencyKey: `broadcast_${Date.now()}_${Math.random().toString(36).substring(7)}`,
            metadata: {
              publishedBy: context.user!.email,
              targetScope,
            },
          });

              return NextResponse.json({
                success: result.success,
                notificationId: result.notificationId,
                recipientCount: result.recipientCount,
                error: result.error,
              });
            } catch (error: any) {
              console.error("[SUPER_ADMIN_NOTIFICATIONS_POST_ERROR]", error);
              return NextResponse.json(
                { success: false, message: "Failed to publish broadcast" },
                { status: 500 }
              );
            }
  },
      { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
    );
