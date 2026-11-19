import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { clampLimit } from "@/lib/api/pagination";
// GET /api/admin/subscriptions - List subscriptions with pagination and filters
async function handleGET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    // Pagination
    const page = parseInt(searchParams.get("page") || "1", 10);
    const perPage = clampLimit(searchParams.get("perPage"), 10, 100);
    const skip = (page - 1) * perPage;

    // Filters
    const companyId = searchParams.get("companyId");
    const planId = searchParams.get("planId");
    const status = searchParams.get("status");

    const where: any = {};
    if (planId) where.planId = planId;
    if (status) where.status = status;

    const cacheKey = buildTenantCacheKey(companyId, "subscriptions", { page, status, planId });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    // Query SubscriptionCompany (current authoritative multi-tenant subscription store)
    const [totalItems, companySubs] = await Promise.all([
      prisma.subscriptionCompany.count({ where }),
      prisma.subscriptionCompany.findMany({
        skip,
        take: perPage,
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true, slug: true } },
          plan: { select: { id: true, name: true } },
          payments: { take: 1, orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const subscriptions = companySubs.map((s) => ({
      id: s.id,
      userId: s.userId,
      user: {
        id: s.user?.id || s.userId,
        name: s.user?.name || s.company?.name || "Subscriber",
        email: s.user?.email || "N/A",
      },
      planId: s.planId || "",
      plan: {
        id: s.plan?.id || "",
        name: s.plan?.name || "Standard Plan",
      },
      startDate: s.startedAt?.toISOString() || s.createdAt.toISOString(),
      endDate: s.renewalDate?.toISOString() || s.endedAt?.toISOString() || null,
      status: s.status,
      billingCycle: s.billingCycle || "MONTHLY",
      amount: s.amountPaid || 0,
      paymentMethod: s.gateway || "M-Pesa / Paystack",
      lastPaymentDate: s.payments?.[0]?.createdAt?.toISOString() || s.updatedAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    const totalPages = Math.ceil(totalItems / perPage) || 1;

    const responsePayload = {
      subscriptions,
      totalItems,
      totalPages,
      currentPage: page,
      perPage,
    };

    try {
      await cacheSet(cacheKey, responsePayload, 60);
    } catch (e) {
      console.error("Error caching subscriptions data:", e);
    }

    return formatResponse(true, responsePayload, "Subscriptions fetched successfully", 200);
  } catch (error: any) {
    console.error("Error fetching subscriptions:", error);
    return formatResponse(false, null, "Failed to fetch subscriptions", 500);
  }
}

export const GET = withApiHandler(handleGET);
