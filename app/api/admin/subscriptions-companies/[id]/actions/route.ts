import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { mayDecideSubscription, PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";

const actionSchema = z.object({
  action: z.enum([
    "EXTEND_TRIAL",
    "UPGRADE_DOWNGRADE",
    "PAUSE",
    "RESUME",
    "CANCEL",
    "REACTIVATE",
    "SEND_DUNNING_REMINDER",
  ]),
  days: z.coerce.number().int().min(1).max(90).optional().default(7),
  targetPlanId: objectIdSchema.optional(),
  billingCycle: z.enum(["MONTHLY", "ANNUALLY"]).optional(),
  reason: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (request, context) => {
    const { id } = await (context.params instanceof Promise
      ? context.params
      : Promise.resolve(context.params));

    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid subscription ID format", 400);
    }

    const parsed = await parseJsonBody(request, actionSchema);
    if (!parsed.success) return parsed.response;

    const { action, days, targetPlanId, billingCycle, reason } = parsed.data;
    const role = String(context.user?.role || "").toUpperCase();
    const isSuperAdmin = role === "SUPER_ADMIN";

    const sub = await prisma.subscriptionCompany.findUnique({
      where: { id },
      include: { plan: true },
    });

    if (!sub) {
      return formatResponse(false, null, "Subscription not found", 404);
    }

    if (
      !isSuperAdmin &&
      sub.companyId !== context.companyId &&
      sub.plan?.companyId !== context.companyId
    ) {
      return formatResponse(false, null, "Forbidden: Tenant access denied", 403);
    }

    // A store may pause or cancel its own platform subscription. Everything that restores or extends it is decided by the platform.
    const who = { role, companyId: context.companyId };
    if (!["PAUSE", "CANCEL"].includes(action) && !mayDecideSubscription(who, sub.plan)) {
      return formatResponse(false, null, PLATFORM_APPROVAL_ONLY, 403);
    }

    const now = new Date();
    const meta = { ...((sub.meta as Record<string, any>) || {}) };
    let updateData: any = {};
    let message = "Action completed";

    switch (action) {
      case "EXTEND_TRIAL": {
        const extendDays = days ?? 7;
        const baseDate = sub.trialEndsAt && sub.trialEndsAt > now ? sub.trialEndsAt : now;
        const nextTrialEnd = new Date(baseDate.getTime() + extendDays * 24 * 60 * 60 * 1000);
        updateData = {
          status: "TRIALING",
          trialEndsAt: nextTrialEnd,
          renewalDate: nextTrialEnd,
        };
        message = `Trial extended by ${extendDays} days`;
        break;
      }

      case "UPGRADE_DOWNGRADE": {
        if (!targetPlanId) {
          return formatResponse(false, null, "targetPlanId is required", 400);
        }
        const targetPlan = await prisma.plan.findUnique({ where: { id: targetPlanId } });
        if (!targetPlan) {
          return formatResponse(false, null, "Target plan not found", 404);
        }
        if (!mayDecideSubscription(who, targetPlan)) {
          return formatResponse(false, null, PLATFORM_APPROVAL_ONLY, 403);
        }

        const nextCycle = billingCycle || (sub.billingCycle as "MONTHLY" | "ANNUALLY") || "MONTHLY";
        const currentPrice =
          sub.amountPaid ??
          (sub.billingCycle === "ANNUALLY" ? sub.plan?.priceAnnually : sub.plan?.priceMonthly) ??
          0;
        const targetPrice =
          nextCycle === "ANNUALLY"
            ? targetPlan.priceAnnually ?? (targetPlan.priceMonthly ?? 0) * 12
            : targetPlan.priceMonthly ?? targetPlan.price ?? 0;

        // Simple remaining-cycle proration delta
        let prorationRatio = 1;
        if (sub.renewalDate && sub.renewalDate > now) {
          const cycleDays = nextCycle === "ANNUALLY" ? 365 : 30;
          const remainingDays = Math.min(
            cycleDays,
            Math.max(1, Math.ceil((sub.renewalDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))),
          );
          prorationRatio = remainingDays / cycleDays;
        }

        const delta = Math.round((targetPrice - currentPrice) * prorationRatio * 100) / 100;
        const paymentType = delta >= 0 ? "UPGRADE" : "DOWNGRADE";

        updateData = {
          planId: targetPlan.id,
          billingCycle: nextCycle,
          amountPaid: targetPrice,
          status: "ACTIVE",
        };

        await prisma.subscriptionPayment.create({
          data: {
            subscriptionId: sub.id,
            amount: Math.abs(delta),
            currency: sub.currency || targetPlan.currency || "KES",
            status: delta > 0 ? "PENDING" : "SUCCESS",
            type: paymentType,
            gateway: sub.gateway || "MANUAL",
            gatewayMessage: `Prorated ${paymentType.toLowerCase()} from ${sub.plan?.name || "Previous"} to ${targetPlan.name}`,
            paidAt: delta <= 0 ? now : null,
          },
        });

        message = `Plan changed to ${targetPlan.name} (prorated delta: ${sub.currency || "KES"} ${delta})`;
        break;
      }

      case "PAUSE": {
        updateData = {
          status: "INACTIVE",
          meta: { ...meta, pausedAt: now.toISOString(), pauseReason: reason || "Admin paused" },
        };
        message = "Subscription paused";
        break;
      }

      case "RESUME":
      case "REACTIVATE": {
        const nextRenewal = new Date(now);
        nextRenewal.setMonth(nextRenewal.getMonth() + (sub.billingCycle === "ANNUALLY" ? 12 : 1));
        updateData = {
          status: "ACTIVE",
          endedAt: null,
          cancelAtPeriodEnd: false,
          renewalDate: sub.renewalDate && sub.renewalDate > now ? sub.renewalDate : nextRenewal,
        };
        message = "Subscription reactivated";
        break;
      }

      case "CANCEL": {
        updateData = {
          status: "CANCELLED",
          endedAt: now,
          cancelAtPeriodEnd: true,
          meta: { ...meta, cancelledAt: now.toISOString(), cancelReason: reason || "Admin cancelled" },
        };
        message = "Subscription cancelled";
        break;
      }

      case "SEND_DUNNING_REMINDER": {
        const dunningHistory = Array.isArray(meta.dunningHistory) ? [...meta.dunningHistory] : [];
        const attempt = dunningHistory.length + 1;
        const graceEnd = sub.gracePeriodEndsAt || new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        dunningHistory.push({
          attempt,
          sentAt: now.toISOString(),
          channel: "WHATSAPP_EMAIL",
          sentBy: context.user?.email || context.user?.id,
          note: reason || `Automated dunning reminder #${attempt}`,
        });
        updateData = {
          status: sub.status === "ACTIVE" ? "PAST_DUE" : sub.status,
          gracePeriodEndsAt: graceEnd,
          meta: { ...meta, dunningHistory },
        };
        message = `Dunning reminder #${attempt} logged (grace period ends ${graceEnd.toLocaleDateString()})`;
        break;
      }
    }

    const updated = await prisma.subscriptionCompany.update({
      where: { id },
      data: updateData,
    });

    try {
      const ownerId = sub.plan?.companyId || sub.companyId;
      await cacheDel(`tenant:${ownerId}:subscriptions-companies:*`);
      await cacheDel(`tenant:${ownerId}:subscriptions:*`);
      await cacheDel(`tenant:${ownerId}:saas-dashboard-v2:*`);
    } catch {}

    return formatResponse(true, updated, message, 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER"],
  },
);
