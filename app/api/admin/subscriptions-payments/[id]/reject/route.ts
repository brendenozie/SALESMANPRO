import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { mayDecideSubscription, PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";

const rejectSchema = z.object({
  reason: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const role = (context.user?.role || "").toUpperCase();
      const resolvedParams = await context.params;
      const subscriptionId = resolvedParams?.id;

      if (!subscriptionId || !isValidObjectId(subscriptionId)) {
        return NextResponse.json({ success: false, error: "Valid subscription ID is required" }, { status: 400 });
      }

      const parsed = await parseJsonBody(request, rejectSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { reason } = parsed.data;

      const result = await prisma.$transaction(async (tx) => {
        const sub = await tx.subscriptionCompany.findUnique({
          where: { id: subscriptionId },
          include: { plan: { select: { name: true, companyId: true } }, payments: { where: { status: "PENDING" } } },
        });

        if (!sub) throw new Error("NOT_FOUND");
        if (!mayDecideSubscription({ role, companyId: context.companyId }, sub.plan)) {
          throw new Error("FORBIDDEN");
        }

        const updatedSub = await tx.subscriptionCompany.update({
          where: { id: subscriptionId },
          data: {
            status: "CANCELLED",
            meta: {
              ...((sub.meta as object) || {}),
              rejectionReason: reason || "Invalid transaction reference",
              rejectedBy: context.user?.id,
              rejectedAt: new Date(),
            },
          },
        });

        if (sub.payments.length > 0) {
          await tx.subscriptionPayment.update({
            where: { id: sub.payments[0].id },
            data: {
              status: "FAILED",
              gatewayMessage: reason || "Reference verification failed",
            },
          });
        }

        return updatedSub;
      });

      try {
        await cacheDel(`tenant:${result.companyId}:subscriptions:*`);
        await cacheDel(`admin:subscriptions:*`);
      } catch { }

      return NextResponse.json({ success: true, data: result });
    } catch (error: any) {
      if (error?.message === "NOT_FOUND") {
        return NextResponse.json({ success: false, error: "Subscription not found" }, { status: 404 });
      }
      if (error?.message === "FORBIDDEN") {
        return NextResponse.json({ success: false, error: PLATFORM_APPROVAL_ONLY }, { status: 403 });
      }
      console.error("[SUBSCRIPTION_REJECT_ERROR]", error);
      return NextResponse.json({ success: false, error: "Failed to reject subscription" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
