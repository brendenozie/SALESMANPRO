import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { RiderVerificationStatus } from "@prisma/client";
import { NotificationService } from "@/lib/notifications/notificationService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const reviewRiderSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "SUSPEND", "REQUEST_INFO"]),
  notes: z.string().trim().optional().nullable(),
  reason: z.string().trim().optional().nullable(),
});

// POST /api/super-admin/riders/[id]/review: Approve, reject, suspend, or request info
    export const POST = withApiHandler(
      async (req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const { id: riderProfileId } = await routeContext.params;
          if (!isValidObjectId(riderProfileId)) {
            return json({ success: false, message: "Invalid rider profile ID" }, 400);
          }

          const parsed = await parseJsonBody(req, reviewRiderSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { action, notes, reason } = parsed.data;

          let nextStatus: RiderVerificationStatus;
          if (action === "APPROVE") nextStatus = RiderVerificationStatus.APPROVED;
          else if (action === "REJECT") nextStatus = RiderVerificationStatus.REJECTED;
          else if (action === "SUSPEND") nextStatus = RiderVerificationStatus.SUSPENDED;
          else nextStatus = RiderVerificationStatus.NEEDS_INFO;

          const rider = await prisma.riderProfile.findUnique({
            where: { id: riderProfileId },
            include: { user: true },
          });

          if (!rider) {
            return json({ success: false, message: "Rider profile not found" }, 404);
          }

          const updated = await prisma.riderProfile.update({
            where: { id: riderProfileId },
            data: {
              verificationStatus: nextStatus,
              reviewerNotes: notes || null,
              rejectionReason: reason || null,
              reviewedAt: new Date(),
              reviewedById: context.user!.id,
              isOnline: nextStatus === RiderVerificationStatus.APPROVED ? rider.isOnline : false,
            },
          });

          // Notify the rider
          await NotificationService.publishEvent({
            scope: "GHUBA",
            eventType: "RIDER_VERIFICATION_UPDATE",
            title:
              action === "APPROVE"
                ? "🎉 Rider Account Approved!"
                : action === "REJECT"
                  ? "❌ Application Unsuccessful"
                  : action === "SUSPEND"
                    ? "⚠️ Account Suspended"
                    : "ℹ️ Additional Information Required",
            message:
              action === "APPROVE"
                ? "Congratulations! Your independent delivery provider account has been approved. You can now toggle online and accept jobs!"
                : notes || reason || `Your rider verification status is now: ${nextStatus}.`,
            severity: action === "APPROVE" ? "INFO" : "WARNING",
            channels: ["IN_APP", "PUSH", "EMAIL"],
            actionUrl: "/ghuba/rider/dashboard",
          }).catch((err) => console.error("[NOTIF_ERROR] Failed to notify rider of review:", err));

      return json({
        success: true,
        message: `Rider ${rider.fullName} status updated to ${nextStatus}.`,
        rider: updated,
      });
  } catch (error: any) {
    console.error("[SUPER_ADMIN_RIDER_REVIEW_ERROR]", error);
    return json({ success: false, message: "Failed to review rider" }, 500);
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
