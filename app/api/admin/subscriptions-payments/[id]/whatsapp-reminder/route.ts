import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { sendSubscriptionRenewalReminder } from "@/lib/subscriptions/whatsappBillingNotifier";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const POST = withApiHandler(
  async (_req, context) => {
    try {
      const role = (context.user?.role || "").toUpperCase();
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;

      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ success: false, error: "Valid subscription ID is required" }, { status: 400 });
      }

      if (role !== "SUPER_ADMIN") {
        const sub = await prisma.subscriptionCompany.findFirst({
          where: { id, companyId: context.companyId },
          select: { id: true },
        });
        if (!sub) {
          return NextResponse.json({ success: false, error: "Subscription not found" }, { status: 404 });
        }
      }

      const result = await sendSubscriptionRenewalReminder(id);

      if (result.status === "FAILED") {
        return NextResponse.json({ success: false, error: "Failed to send WhatsApp reminder" }, { status: 500 });
      }

      if (result.status === "SKIPPED_NO_PHONE") {
        return NextResponse.json(
          { success: false, error: "Store has no valid WhatsApp phone number on file" },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message:
          result.status === "SKIPPED_ALREADY_SENT"
            ? "Reminder was already sent in the last 24 hours"
            : `WhatsApp renewal reminder sent to ${result.phone}`,
        result,
      });
    } catch (err) {
      console.error("[WHATSAPP_REMINDER_API_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to send WhatsApp reminder" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
