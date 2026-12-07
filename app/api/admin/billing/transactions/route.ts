import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { TransactionStatus, TransactionType, Prisma } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";

const getTransactions = async (request: Request, context: any) => {
  const role = String(context.user?.role || "").toUpperCase();
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const companyId =
    role === "SUPER_ADMIN" ? requestedCompanyId || context.companyId : context.companyId;

  if (!companyId) {
    return formatResponse(false, null, "Company scope is required", 400);
  }

  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = clampLimit(searchParams.get("limit"), 10, 100);
  const rawStatus = searchParams.get("status")?.toUpperCase();
  const rawType = searchParams.get("type")?.toUpperCase();

  // Map UI-friendly labels to Prisma enums
  const statusMap: Record<string, TransactionStatus> = {
    COMPLETED: TransactionStatus.SUCCESS,
    SUCCESS: TransactionStatus.SUCCESS,
    PENDING: TransactionStatus.PENDING,
    FAILED: TransactionStatus.FAILED,
    REFUNDED: TransactionStatus.REFUNDED,
  };
  const typeMap: Record<string, TransactionType> = {
    SUBSCRIPTION: TransactionType.SUBSCRIPTION,
    REFUND: TransactionType.REFUND,
    "ADD-ON PURCHASE": TransactionType.ADD_ON_PURCHASE,
    ADDON_PURCHASE: TransactionType.ADD_ON_PURCHASE,
    ADD_ON_PURCHASE: TransactionType.ADD_ON_PURCHASE,
  };

  const status = rawStatus ? statusMap[rawStatus] : undefined;
  const type = rawType ? typeMap[rawType] : undefined;

  const isPrivileged = ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER"].includes(role);
  const whereClause: Prisma.BillingTransactionWhereInput = {
    companyId,
    ...(status && { status }),
    ...(type && { type }),
    ...(!isPrivileged && context.user?.id ? { userId: context.user.id } : {}),
  };

  const cacheKey = buildTenantCacheKey(companyId, "billing-transactions", {
    limit,
    page,
    status: status || "all",
    type: type || "all",
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch {}

  const [totalItems, transactions] = await Promise.all([
    prisma.billingTransaction.count({ where: whereClause }),
    prisma.billingTransaction.findMany({
      where: whereClause,
      take: limit,
      skip: (page - 1) * limit,
      orderBy: { transactionDate: "desc" },
      select: {
        id: true,
        userId: true,
        amount: true,
        currency: true,
        type: true,
        status: true,
        paymentMethod: true,
        transactionDate: true,
        invoiceId: true,
        description: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ]);

  const transactionsData = transactions.map((t) => ({
    id: t.id,
    userId: t.userId,
    userName: t.user?.name ?? "Customer",
    userEmail: t.user?.email ?? "N/A",
    amount: t.amount,
    currency: t.currency || "KES",
    type:
      t.type === "ADD_ON_PURCHASE"
        ? "Add-on Purchase"
        : t.type.charAt(0) + t.type.slice(1).toLowerCase(),
    status:
      t.status === "SUCCESS"
        ? "Completed"
        : t.status.charAt(0) + t.status.slice(1).toLowerCase(),
    paymentMethod: t.paymentMethod,
    transactionDate: t.transactionDate.toISOString(),
    invoiceId: t.invoiceId || null,
    description: t.description,
  }));

  const payload = {
    transactionsData,
    totalTransactionItems: totalItems,
    totalTransactionPages: Math.ceil(totalItems / limit) || 1,
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch {}

  return formatResponse(true, payload, "Transactions fetched successfully", 200);
};

export const GET = withApiHandler(getTransactions, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER", "STAFF"],
});
