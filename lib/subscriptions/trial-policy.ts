import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { AUTHORITATIVE_PLANS } from "@/lib/subscriptions/subscription-plans";

export interface StoreTrialPolicy {
  trialEnabled: boolean;
  defaultTrialDays: number;
  defaultPlanId: string | null;
  updatedById?: string | null;
  updatedByEmail?: string | null;
  updatedAt?: Date | string | null;
}

export const DEFAULT_STORE_TRIAL_POLICY: StoreTrialPolicy = {
  trialEnabled: true,
  defaultTrialDays: 2,
  defaultPlanId: null,
};

/**
 * Fetches the global store-creation trial policy configured by Super Admin.
 * Falls back to the legacy 2-day enabled default if no record exists yet.
 */
export async function getStoreTrialPolicy(): Promise<StoreTrialPolicy> {
  try {
    const config = await prisma.storeTrialPolicyConfig.findUnique({
      where: { key: "default" },
    });

    if (!config) {
      return { ...DEFAULT_STORE_TRIAL_POLICY };
    }

    return {
      trialEnabled: Boolean(config.trialEnabled),
      defaultTrialDays: Math.max(0, Number(config.defaultTrialDays ?? 0)),
      defaultPlanId: config.defaultPlanId ?? null,
      updatedById: config.updatedById ?? null,
      updatedByEmail: config.updatedByEmail ?? null,
      updatedAt: config.updatedAt ?? null,
    };
  } catch (err) {
    console.warn("[TRIAL_POLICY_READ_WARN] Falling back to default trial policy:", err);
    return { ...DEFAULT_STORE_TRIAL_POLICY };
  }
}

/**
 * Upserts the global store-creation trial policy.
 */
export async function upsertStoreTrialPolicy(
  input: {
    trialEnabled: boolean;
    defaultTrialDays: number;
    defaultPlanId?: string | null;
  },
  actor?: { id?: string | null; email?: string | null },
): Promise<StoreTrialPolicy> {
  const sanitizedDays = Math.max(0, Math.min(365, Math.floor(input.defaultTrialDays)));
  const defaultPlanId = input.defaultPlanId || null;

  const saved = await prisma.storeTrialPolicyConfig.upsert({
    where: { key: "default" },
    create: {
      key: "default",
      trialEnabled: input.trialEnabled,
      defaultTrialDays: sanitizedDays,
      defaultPlanId,
      updatedById: actor?.id ?? null,
      updatedByEmail: actor?.email ?? null,
    },
    update: {
      trialEnabled: input.trialEnabled,
      defaultTrialDays: sanitizedDays,
      defaultPlanId,
      updatedById: actor?.id ?? null,
      updatedByEmail: actor?.email ?? null,
    },
  });

  return {
    trialEnabled: saved.trialEnabled,
    defaultTrialDays: saved.defaultTrialDays,
    defaultPlanId: saved.defaultPlanId ?? null,
    updatedById: saved.updatedById ?? null,
    updatedByEmail: saved.updatedByEmail ?? null,
    updatedAt: saved.updatedAt,
  };
}

/**
 * Resolves the active Plan to attach to a trial subscription.
 */
export async function resolveTrialPlan(
  preferredPlanId?: string | null,
): Promise<{ id: string; name: string } | null> {
  try {
    if (preferredPlanId) {
      const preferred = await prisma.plan.findFirst({
        where: { id: preferredPlanId, status: "ACTIVE" },
        select: { id: true, name: true },
      });
      if (preferred) return preferred;
    }

    const matched = await prisma.plan.findFirst({
      where: {
        OR: [
          { name: { contains: "Trial", mode: "insensitive" } },
          { name: { contains: "Free", mode: "insensitive" } },
          { name: "Ghuba Starter" },
          { name: "Ghuba Basic" },
        ],
        status: "ACTIVE",
      },
      orderBy: { priceMonthly: "desc" },
      select: { id: true, name: true },
    });

    if (matched) return matched;

    if (AUTHORITATIVE_PLANS[1]?.id) {
      const fallback = await prisma.plan.findUnique({
        where: { id: AUTHORITATIVE_PLANS[1].id },
        select: { id: true, name: true },
      });
      if (fallback) return fallback;
    }
  } catch (err) {
    console.warn("[TRIAL_PLAN_RESOLVE_WARN]", err);
  }

  return null;
}

/**
 * Builds the nested or standalone SubscriptionCompany payload for a trial.
 */
export function buildTrialSubscriptionPayload(params: {
  userId: string;
  currency?: string | null;
  trialDays: number;
  planId: string;
  planName: string;
  now?: Date;
  grantedByEmail?: string | null;
}) {
  const now = params.now ?? new Date();
  const trialEndsAt = new Date(
    now.getTime() + params.trialDays * 24 * 60 * 60 * 1000,
  );

  return {
    trialEndsAt,
    data: {
      userId: params.userId,
      planId: params.planId,
      status: "TRIALING",
      billingCycle: "TRIAL",
      amountPaid: 0,
      currency: params.currency || "KES",
      startedAt: now,
      renewalDate: trialEndsAt,
      trialEndsAt,
      meta: {
        isTrial: true,
        trialDays: params.trialDays,
        trialEndsAt: trialEndsAt.toISOString(),
        planName: params.planName,
        ...(params.grantedByEmail ? { grantedBySuperAdmin: params.grantedByEmail } : {}),
      },
    },
  };
}

/**
 * Invalidates store and subscription caches after trial changes.
 */
export async function invalidateStoreTrialCaches(params: {
  companyId: string;
  slug?: string | null;
  userId?: string | null;
}) {
  try {
    await cacheDel("platform:all:companies:v2");
    await cacheDel(`company:${params.companyId}:full`);
    await cacheDel(`tenant:${params.companyId}:subscriptions-companies:*`);
    await cacheDel(`tenant:${params.companyId}:subscriptions:*`);
    await cacheDel(`tenant:${params.companyId}:saas-dashboard-v2:*`);
    if (params.userId) {
      await cacheDel(`user:${params.userId}:companies:v2`);
    }
    if (params.slug) {
      await revalidateCompanyCache(params.slug);
    }
  } catch (err) {
    console.warn("[TRIAL_CACHE_INVALIDATE_WARN]", err);
  }
}
