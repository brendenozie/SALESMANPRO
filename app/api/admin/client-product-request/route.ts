import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
// // app/api/requests/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

async function getRequests(req: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(req.url);

  // 1. Unified Filter Construction
  const agentId = searchParams.get("agentId");
  const companyId = context.companyId; // Optional company filter for multi-tenant support
  const limit = Math.min(parseInt(searchParams.get("limit") || "10", 10), 100); // Cap limit at 100
  const offset = Math.max(parseInt(searchParams.get("offset") || "0", 10), 0);

  const whereClause = {
    requestedByType: "CLIENT" as const,
    ...(agentId && { requesterId: agentId }), // Apply agent filter if provided
    ...(companyId && { companyId }), // Apply company filter if provided
  };

  const cacheKey = `admin:client-product-request:${companyId || 'global'}:limit:${limit}:offset:${offset}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  try {
    // 2. Parallelize Data and Count queries
    const [productRequests, totalCount] = await Promise.all([
      prisma.request.findMany({
        where: whereClause,
        take: limit,
        skip: offset,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          productId: true,
          quantity: true,
          status: true,
          createdAt: true,
          product: { select: { name: true } },
          requester: { select: { id: true, name: true } },
        },
      }),
      prisma.request.count({ where: whereClause }),
    ]);

    // 3. Lean Mapping
    const requests = productRequests.map((req) => ({
      requestId: req.id,
      productId: req.productId,
      productName: req.product?.name || "Unknown Product",
      quantityRequested: req.quantity,
      salesAgentId: req.requester?.id || "",
      salesAgentName: req.requester?.name || "Unassigned",
      status: req.status || "Pending",
      requestedAt: req.createdAt,
    }));

    // 4. Cache the result for 1 minute    
    try {
      await cacheSet(cacheKey, {
        requests,
        pagination: {
          total: totalCount,
          limit,
          offset,
        },
        companyId,
      }, 60);
    } catch (e) { }

    return formatResponse(true, {
      requests,
      pagination: {
        total: totalCount,
        limit,
        offset,
      },
      companyId,
    }, "Requests fetched successfully", 200);

  } catch (error: any) {
    console.error("Error fetching product requests:", error);
    return formatResponse(false, null, "Failed to fetch requests", 500);
  }
}

export const GET = withApiHandler(getRequests, { requireAuth: true, requiredPermissions: ["orders.view", "orders.process"], companyRecords: { productId: "product", requestId: "request", salesAgentId: "salesAgent" } });
