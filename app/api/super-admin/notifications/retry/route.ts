import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { EmailChannelAdapter } from "@/lib/notifications/channels/emailChannel";
import { PushChannelAdapter } from "@/lib/notifications/channels/pushChannel";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const retrySchema = z.object({
  attemptId: objectIdSchema,
});

/**
 * Super Admin Delivery Attempt Retry API
 */
    export const POST = withApiHandler(
      async (req: NextRequest) => {
        try {
          const parsed = await parseJsonBody(req, retrySchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { attemptId } = parsed.data;

          const attempt = await (prisma as any).notificationDeliveryAttempt.findUnique({
            where: { id: attemptId },
            include: {
              notification: true,
            },
          });

          if (!attempt) {
            return NextResponse.json({ success: false, message: "Delivery attempt not found" }, { status: 404 });
          }

          const { channel, destination, notification } = attempt;

          let resendResult: { success: boolean; error?: string } = { success: false };

          if (channel === "EMAIL" && destination) {
            resendResult = await EmailChannelAdapter.sendEmailNotification({
              destinationEmail: destination,
              notification: {
                id: notification.id,
                title: notification.title,
                message: notification.message,
                severity: notification.severity,
                actionUrl: notification.actionUrl,
              },
            });
          } else if ((channel === "PUSH_ANDROID" || channel === "PUSH_DESKTOP") && destination) {
            resendResult = await PushChannelAdapter.sendPushNotification({
              pushToken: destination,
              platform: channel === "PUSH_ANDROID" ? "ANDROID" : "WINDOWS_DESKTOP",
              notification: {
                id: notification.id,
                title: notification.title,
                message: notification.message,
                severity: notification.severity,
                actionUrl: notification.actionUrl,
              },
            });
          } else {
            resendResult = { success: true };
          }

                // Update attempt record
                await(prisma as any).notificationDeliveryAttempt.update({
                  where: { id: attemptId },
                  data: {
                    status: resendResult.success ? "DELIVERED" : "FAILED",
                    error: resendResult.error || null,
                    attempts: { increment: 1 },
                    sentAt: resendResult.success ? new Date() : undefined,
                  },
                });

                return NextResponse.json({
                  success: resendResult.success,
                  status: resendResult.success ? "DELIVERED" : "FAILED",
                  error: resendResult.error,
                });
              } catch (error: any) {
                console.error("[SUPER_ADMIN_RETRY_ERROR]", error);
                return NextResponse.json(
                  { success: false, message: "Failed to retry delivery" },
                  { status: 500 }
                );
              }
        },
        { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
