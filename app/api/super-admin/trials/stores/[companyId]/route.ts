import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  buildTrialSubscriptionPayload,
  getStoreTrialPolicy,
  invalidateStoreTrialCaches,
  resolveTrialPlan,
} from "@/lib/subscriptions/trial-policy";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

const storeTrialActionSchema = z.object({
  action: z.enum([
    "GRANT_TRIAL",
    "SET_DAYS",
    "ADD_DAYS",
    "REMOVE_DAYS",
    "REMOVE_TRIAL",
  ]),
  days: z.coerce.number().int().min(0).max(365).optional(),
  planId: objectIdSchema.nullable().optional(),
  reason: z.string().trim().max(300).optional(),
});

/**
 * POST /api/super-admin/trials/stores/[companyId]
 * Grants, sets, adds, removes trial days, or removes trial status completely for a store.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const { companyId } = await (context.params instanceof Promise
      ? context.params
      : Promise.resolve(context.params));

    if (!isValidObjectId(companyId)) {
      return formatResponse(false, null, "Invalid store ID format", 400);
    }

    const parsed = await parseJsonBody(req, storeTrialActionSchema);
    if (!parsed.success) return parsed.response;

    const { action, days, planId, reason } = parsed.data;
    const actorEmail = context.user?.email || context.user?.id || "super-admin";

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        slug: true,
        currency: true,
        userId: true,
        subscriptionCompanies: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            plan: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!company) {
      return formatResponse(false, null, "Store not found", 404);
    }

    const now = new Date();
    const latestSub = company.subscriptionCompanies?.[0] || null;
    const latestMeta = ((latestSub?.meta as Record<string, any>) || {});
    const isPaidActive = Boolean(
      latestSub &&
        latestSub.status === "ACTIVE" &&
        latestSub.billingCycle !== "TRIAL" &&
        !latestMeta.isTrial &&
        (latestSub.amountPaid ?? 0) > 0,
    );

    if (isPaidActive && action !== "ADD_DAYS") {
      return formatResponse(
        false,
        null,
        "Store currently has an active paid subscription. Manage it in Subscriptions instead of overriding trial status.",
        400,
      );
    }

    const policy = await getStoreTrialPolicy();
    let resultSub: any = null;
    let message = "Store trial updated";

    if (action === "REMOVE_TRIAL") {
      if (latestSub) {
        resultSub = await prisma.subscriptionCompany.update({
          where: { id: latestSub.id },
          data: {
            status: "INACTIVE",
            trialEndsAt: null,
            renewalDate: null,
            meta: {
              ...latestMeta,
              isTrial: false,
              trialRemovedBySuperAdmin: true,
              trialRemovedAt: now.toISOString(),
              trialRemovedBy: actorEmail,
              ...(reason ? { trialRemovalReason: reason } : {}),
            },
          },
        });
      }
      message = `Trial removed from "${company.name}". Store now has no trial.`;
    } else {
      // Actions that grant or adjust trial days
      const defaultDays = policy.defaultTrialDays > 0 ? policy.defaultTrialDays : 2;
      let targetEnd: Date;
      let targetStatus: "TRIALING" | "EXPIRED" = "TRIALING";
      let computedTrialDays: number;

      if (action === "GRANT_TRIAL") {
        const grantDays = Math.max(1, days ?? defaultDays);
        targetEnd = new Date(now.getTime() + grantDays * DAY_MS);
        computedTrialDays = grantDays;
        message = `Granted ${grantDays}-day trial to "${company.name}".`;
      } else if (action === "SET_DAYS") {
        const exactDays = days ?? defaultDays;
        if (exactDays <= 0) {
          targetEnd = now;
          targetStatus = "EXPIRED";
          computedTrialDays = 0;
          message = `Trial for "${company.name}" set to 0 days (expired).`;
        } else {
          targetEnd = new Date(now.getTime() + exactDays * DAY_MS);
          computedTrialDays = exactDays;
          message = `Trial for "${company.name}" set to ${exactDays} day(s) from now.`;
        }
      } else if (action === "ADD_DAYS") {
        const addDays = Math.max(1, days ?? 1);
        const baseDate =
          latestSub?.trialEndsAt && new Date(latestSub.trialEndsAt) > now
            ? new Date(latestSub.trialEndsAt)
            : now;
        targetEnd = new Date(baseDate.getTime() + addDays * DAY_MS);
        computedTrialDays = Math.max(
          1,
          Math.ceil((targetEnd.getTime() - now.getTime()) / DAY_MS),
        );
        message = `Added ${addDays} trial day(s) to "${company.name}".`;
      } else {
        // REMOVE_DAYS
        const removeDays = Math.max(1, days ?? 1);
        if (!latestSub?.trialEndsAt) {
          return formatResponse(
            false,
            null,
            "Store does not have an active trial end date to subtract days from.",
            400,
          );
        }
        const currentEnd = new Date(latestSub.trialEndsAt);
        targetEnd = new Date(currentEnd.getTime() - removeDays * DAY_MS);
        if (targetEnd <= now) {
          targetEnd = now;
          targetStatus = "EXPIRED";
          computedTrialDays = 0;
          message = `Removed ${removeDays} day(s) from "${company.name}"; trial is now expired.`;
        } else {
          computedTrialDays = Math.max(
            1,
            Math.ceil((targetEnd.getTime() - now.getTime()) / DAY_MS),
          );
          message = `Removed ${removeDays} day(s) from "${company.name}" (${computedTrialDays} day(s) remaining).`;
        }
      }

      const resolvedPlan = await resolveTrialPlan(
        planId || latestSub?.planId || policy.defaultPlanId,
      );
      if (!resolvedPlan) {
        return formatResponse(
          false,
          null,
          "No active Plan found in database to attach to this trial.",
          400,
        );
      }

      if (latestSub && !isPaidActive) {
        resultSub = await prisma.subscriptionCompany.update({
          where: { id: latestSub.id },
          data: {
            planId: resolvedPlan.id,
            status: targetStatus,
            billingCycle: "TRIAL",
            amountPaid: 0,
            trialEndsAt: targetEnd,
            renewalDate: targetEnd,
            meta: {
              ...latestMeta,
              isTrial: true,
              trialRemovedBySuperAdmin: false,
              trialDays: computedTrialDays,
              trialEndsAt: targetEnd.toISOString(),
              planName: resolvedPlan.name,
              lastTrialUpdatedBy: actorEmail,
              lastTrialUpdatedAt: now.toISOString(),
            },
          },
        });
      } else if (!latestSub) {
        if (!company.userId) {
          return formatResponse(
            false,
            null,
            "Store has no owner userId to bind a trial subscription.",
            400,
          );
        }
        const payload = buildTrialSubscriptionPayload({
          userId: company.userId,
          currency: company.currency,
          trialDays: Math.max(1, computedTrialDays),
          planId: resolvedPlan.id,
          planName: resolvedPlan.name,
          now,
          grantedByEmail: actorEmail,
        });
        resultSub = await prisma.subscriptionCompany.create({
          data: {
            companyId: company.id,
            ...payload.data,
            status: targetStatus,
            trialEndsAt: targetEnd,
            renewalDate: targetEnd,
          },
        });
      }
    }

    await invalidateStoreTrialCaches({
      companyId: company.id,
      slug: company.slug,
      userId: company.userId,
    });

    return formatResponse(
      true,
      {
        companyId: company.id,
        subscription: resultSub,
      },
      message,
      200,
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  },
);
