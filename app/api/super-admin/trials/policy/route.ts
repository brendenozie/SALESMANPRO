import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import {
  getStoreTrialPolicy,
  upsertStoreTrialPolicy,
} from "@/lib/subscriptions/trial-policy";

export const dynamic = "force-dynamic";

const updatePolicySchema = z.object({
  trialEnabled: z.boolean(),
  defaultTrialDays: z.coerce.number().int().min(0).max(365),
  defaultPlanId: objectIdSchema.nullable().optional(),
});

/**
 * GET /api/super-admin/trials/policy
 * Returns the global store-creation trial policy and available active plans.
 */
export const GET = withApiHandler(
  async () => {
    const [policy, plans] = await Promise.all([
      getStoreTrialPolicy(),
      prisma.plan.findMany({
        where: { status: "ACTIVE" },
        select: {
          id: true,
          name: true,
          priceMonthly: true,
          currency: true,
          category: true,
        },
        orderBy: { priceMonthly: "asc" },
      }),
    ]);

    return formatResponse(
      true,
      { policy, plans },
      "Store trial policy retrieved successfully",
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

/**
 * PUT /api/super-admin/trials/policy
 * Updates the global store-creation trial policy (enable/disable, default days, default plan).
 */
export const PUT = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, updatePolicySchema);
    if (!parsed.success) return parsed.response;

    const { trialEnabled, defaultTrialDays, defaultPlanId } = parsed.data;

    if (defaultPlanId) {
      const planExists = await prisma.plan.findUnique({
        where: { id: defaultPlanId },
        select: { id: true, status: true },
      });
      if (!planExists || planExists.status !== "ACTIVE") {
        return formatResponse(
          false,
          null,
          "Selected default trial plan was not found or is inactive",
          400,
        );
      }
    }

    const updated = await upsertStoreTrialPolicy(
      {
        trialEnabled,
        defaultTrialDays,
        defaultPlanId: defaultPlanId ?? null,
      },
      {
        id: context.user?.id ?? null,
        email: context.user?.email ?? null,
      },
    );

    const statusSummary =
      updated.trialEnabled && updated.defaultTrialDays > 0
        ? `New stores will receive a ${updated.defaultTrialDays}-day free trial.`
        : "Free trials on store creation are now disabled.";

    return formatResponse(true, { policy: updated }, statusSummary, 200);
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  },
);
