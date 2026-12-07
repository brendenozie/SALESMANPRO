import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";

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

    const subscriptionId = searchParams.get("subscriptionId");
    const status = searchParams.get("status");
    const type = searchParams.get("type");
    const gateway = searchParams.get("gateway");

    const where: any = {};
    if (effectiveCompanyId) {
      where.subscription = {
        is: {
          OR: [
            { companyId: effectiveCompanyId },
            { plan: { is: { companyId: effectiveCompanyId } } },
          ],
        },
      };
    }
    if (subscriptionId) where.subscriptionId = subscriptionId;
    if (status) where.status = status;
    if (type) where.type = type;
    if (gateway) where.gateway = gateway;

    const cacheKey = buildTenantCacheKey(effectiveCompanyId || "all", "payments-companies", {
      page,
      perPage,
      subscriptionId,
      status,
      type,
      gateway,
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const [totalItems, payments] = await Promise.all([
      prisma.subscriptionPayment.count({ where }),
      prisma.subscriptionPayment.findMany({
        skip,
        take: perPage,
        where,
        include: {
          subscription: {
            select: {
              id: true,
              userId: true,
              planId: true,
              companyId: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const totalPages = Math.ceil(totalItems / perPage) || 1;
    const payload = {
      payments,
      totalItems,
      totalPages,
      currentPage: page,
      perPage,
    };

    try {
      await cacheSet(cacheKey, payload, 60);
    } catch {}

    return formatResponse(true, payload, "Subscription payments fetched", 200);
  } catch (error: any) {
    console.error("[GET /api/admin/payments-companies] Error:", error);
    return formatResponse(false, null, "Failed to fetch company payments", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER"],
});
