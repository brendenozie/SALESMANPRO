import { NextResponse } from "next/server";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { computeRenewalDate } from "@/lib/subscriptions/subscription-plans";
import { applyLicenseStatusSync } from "@/lib/saas/licenseSync";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { mayDecideSubscription, PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";
import { purchasedPlan } from "@/lib/subscriptions/platformPurchase";

export const POST = withApiHandler(
  async (_request, context) => {
    try {
      const role = (context.user?.role || "").toUpperCase();
      const resolvedParams = await context.params;
      const subscriptionId = resolvedParams?.id;

      if (!subscriptionId || !isValidObjectId(subscriptionId)) {
        return NextResponse.json({ success: false, error: "Valid subscription ID is required" }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        const sub = await tx.subscriptionCompany.findUnique({
          where: { id: subscriptionId },
          include: {
            plan: { select: { name: true, companyId: true } },
            payments: {
              where: { status: { in: ["PENDING", "AWAITING_CONFIRMATION"] } },
              orderBy: { createdAt: "desc" },
            },
          },
        });

        if (!sub) throw new Error("NOT_FOUND");
        if (!mayDecideSubscription({ role, companyId: context.companyId }, sub.plan)) {
          throw new Error("FORBIDDEN");
        }
        if (sub.status === "ACTIVE") throw new Error("ALREADY_ACTIVE");

        const now = new Date();
        const purchase = purchasedPlan(sub.payments[0]);
        const renewalDate = computeRenewalDate(purchase.billingCycle || sub.billingCycle, now);

        const updatedSub = await tx.subscriptionCompany.update({
          where: { id: subscriptionId },
          data: {
            ...purchase,
            status: "ACTIVE",
            startedAt: now,
            renewalDate,
            gracePeriodEndsAt: null,
            meta: applyLicenseStatusSync(sub.meta, "RESTORE_ACTIVE"),
          },
        });

        if (sub.payments.length > 0) {
          await tx.subscriptionPayment.update({
            where: { id: sub.payments[0].id },
            data: {
              status: "SUCCESS",
              paidAt: now,
              gatewayMessage: `Approved by Admin ${context.user?.name || context.user?.email || ""}`.trim(),
            },
          });
        }

        return updatedSub;
      });

      try {
        await cacheDel(`tenant:${result.companyId}:subscriptions:*`);
        await cacheDel(`admin:subscriptions:*`);
      } catch {}

      return NextResponse.json({ success: true, data: result });
    } catch (error: any) {
      if (error?.message === "NOT_FOUND") {
        return NextResponse.json({ success: false, error: "Subscription not found" }, { status: 404 });
      }
      if (error?.message === "FORBIDDEN") {
        return NextResponse.json({ success: false, error: PLATFORM_APPROVAL_ONLY }, { status: 403 });
      }
      if (error?.message === "ALREADY_ACTIVE") {
        return NextResponse.json({ success: false, error: "Subscription is already active" }, { status: 400 });
      }
      console.error("[SUBSCRIPTION_APPROVE_ERROR]", error);
      return NextResponse.json({ success: false, error: "Failed to approve subscription" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
