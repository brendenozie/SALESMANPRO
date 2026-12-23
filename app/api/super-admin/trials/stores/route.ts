import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isUnset } from "@/lib/isUnset";

export const dynamic = "force-dynamic";

export type StoreTrialState = "TRIALING" | "EXPIRED" | "ACTIVE" | "NO_TRIAL";

function computeStoreTrialView(sub: any, now: Date) {
  if (!sub) {
    return {
      trialState: "NO_TRIAL" as StoreTrialState,
      daysRemaining: 0,
      trialEndsAt: null,
      subscriptionId: null,
      subscriptionStatus: "INACTIVE",
      planId: null,
      planName: null,
      billingCycle: null,
      isPaidActive: false,
    };
  }

  const meta = (sub.meta as Record<string, any>) || {};
  const status = String(sub.status || "INACTIVE").toUpperCase();
  const billingCycle = String(sub.billingCycle || "").toUpperCase();
  const trialEndsAtDate = sub.trialEndsAt
    ? new Date(sub.trialEndsAt)
    : meta.trialEndsAt
      ? new Date(meta.trialEndsAt)
      : null;
  const renewalDate = sub.renewalDate ? new Date(sub.renewalDate) : null;

  const isTrialSub = Boolean(
    status === "TRIALING" || billingCycle === "TRIAL" || meta.isTrial,
  );
  const isPaidActive = Boolean(
    status === "ACTIVE" &&
      !isTrialSub &&
      (!renewalDate || renewalDate > now),
  );

  let trialState: StoreTrialState = "NO_TRIAL";
  let daysRemaining = 0;

  if (isPaidActive) {
    trialState = "ACTIVE";
  } else if (isTrialSub) {
    if (!trialEndsAtDate || trialEndsAtDate > now) {
      trialState = "TRIALING";
      if (trialEndsAtDate) {
        daysRemaining = Math.max(
          1,
          Math.ceil((trialEndsAtDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
        );
      }
    } else {
      trialState = "EXPIRED";
      daysRemaining = 0;
    }
  } else if (status === "EXPIRED" && trialEndsAtDate) {
    trialState = "EXPIRED";
  }

  return {
    trialState,
    daysRemaining,
    trialEndsAt: trialEndsAtDate ? trialEndsAtDate.toISOString() : null,
    subscriptionId: sub.id,
    subscriptionStatus: status,
    planId: sub.plan?.id || sub.planId || null,
    planName: sub.plan?.name || meta.planName || null,
    billingCycle: sub.billingCycle || null,
    isPaidActive,
  };
}

/**
 * GET /api/super-admin/trials/stores
 * Lists all stores with their current trial/subscription state for Super Admin management.
 */
export const GET = withApiHandler(
  async (req: NextRequest) => {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const filter = (searchParams.get("filter") || "all").toLowerCase();

    const companies = await prisma.company.findMany({
      where: {
        AND: isUnset("deletedAt"),
        slug: { notIn: ["ghuba", "admin", "www", "auth"] },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        category: true,
        contactEmail: true,
        currency: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        subscriptionCompanies: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            billingCycle: true,
            amountPaid: true,
            trialEndsAt: true,
            renewalDate: true,
            planId: true,
            meta: true,
            plan: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });

    const now = new Date();
    const allFormatted = companies.map((c) => {
      const sub = c.subscriptionCompanies?.[0] || null;
      const trialView = computeStoreTrialView(sub, now);
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        category: c.category || "",
        contactEmail: c.contactEmail || "",
        currency: c.currency || "KES",
        createdAt: c.createdAt.toISOString(),
        owner: c.user
          ? {
              id: c.user.id,
              name: c.user.name || null,
              email: c.user.email,
            }
          : null,
        ...trialView,
      };
    });

    const counts = {
      total: allFormatted.length,
      trialing: allFormatted.filter((s) => s.trialState === "TRIALING").length,
      expired: allFormatted.filter((s) => s.trialState === "EXPIRED").length,
      noTrial: allFormatted.filter((s) => s.trialState === "NO_TRIAL").length,
      active: allFormatted.filter((s) => s.trialState === "ACTIVE").length,
    };

    const filtered = allFormatted.filter((store) => {
      if (filter === "trialing" && store.trialState !== "TRIALING") return false;
      if (filter === "expired" && store.trialState !== "EXPIRED") return false;
      if (filter === "no_trial" && store.trialState !== "NO_TRIAL") return false;
      if (filter === "active" && store.trialState !== "ACTIVE") return false;

      if (search) {
        const haystack = [
          store.name,
          store.slug,
          store.contactEmail,
          store.owner?.email || "",
          store.owner?.name || "",
          store.planName || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }

      return true;
    });

    return formatResponse(
      true,
      { stores: filtered, counts },
      "Store trial statuses fetched",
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
