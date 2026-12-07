import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { clampLimit } from "@/lib/api/pagination";

// GET /api/admin/subscriptions - List subscriptions with pagination, filters, and tenant isolation
async function handleGET(request: Request, context: any) {
  try {
    const { searchParams } = new URL(request.url);
    const role = String(context.user?.role || "").toUpperCase();

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = clampLimit(searchParams.get("perPage"), 10, 100);
    const skip = (page - 1) * perPage;

    const requestedCompanyId = searchParams.get("companyId");
    const effectiveCompanyId =
      role === "SUPER_ADMIN" ? requestedCompanyId || undefined : context.companyId;

    if (role !== "SUPER_ADMIN" && !effectiveCompanyId) {
      return formatResponse(false, null, "Company scope is required", 400);
    }

    const planId = searchParams.get("planId");
    const status = searchParams.get("status");

    const where: any = {};
    if (effectiveCompanyId) {
      where.OR = [
        { companyId: effectiveCompanyId },
        { plan: { is: { companyId: effectiveCompanyId } } },
      ];
    }
    if (planId) where.planId = planId;
    if (status) where.status = status;

    const cacheKey = buildTenantCacheKey(effectiveCompanyId || "all", "subscriptions", {
      page,
      perPage,
      status,
      planId,
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const [totalItems, companySubs] = await Promise.all([
      prisma.subscriptionCompany.count({ where }),
      prisma.subscriptionCompany.findMany({
        skip,
        take: perPage,
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true, slug: true } },
          plan: { select: { id: true, name: true, priceMonthly: true, priceAnnually: true } },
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
      amount: s.amountPaid || s.plan?.priceMonthly || 0,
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
    } catch {}

    return formatResponse(true, responsePayload, "Subscriptions fetched successfully", 200);
  } catch (error: any) {
    console.error("Error fetching subscriptions:", error);
    return formatResponse(false, null, "Failed to fetch subscriptions", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER"],
});
