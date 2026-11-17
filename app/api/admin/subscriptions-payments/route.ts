import { NextResponse } from "next/server";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const role = (context.user?.role || "").toUpperCase();
      const { searchParams } = new URL(request.url);
      const status = searchParams.get("status");
      const requestedCompanyId = searchParams.get("companyId");

      const companyId =
        role === "SUPER_ADMIN"
          ? requestedCompanyId || undefined
          : context.companyId;

      if (role !== "SUPER_ADMIN" && !companyId) {
        return NextResponse.json({ success: false, error: "Company ID is required" }, { status: 400 });
      }

      const where: any = {};
      if (status) where.status = status;
      if (companyId) where.companyId = companyId;

      const cacheKey = buildTenantCacheKey(companyId || "all", "subscriptions-payments", { status });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return NextResponse.json({ success: true, data: cached, cached: true });
      } catch {}

      const subscriptions = await prisma.subscriptionCompany.findMany({
        where,
        include: {
          user: {
            select: { name: true, email: true },
          },
          company: {
            select: { id: true, name: true },
          },
          plan: {
            select: {
              name: true,
              company: {
                select: { name: true },
              },
            },
          },
          payments: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      try {
        await cacheSet(cacheKey, subscriptions, 60);
      } catch {}

      return NextResponse.json({ success: true, data: subscriptions, cached: false });
    } catch (error) {
      console.error("Prisma Fetch Error:", error);
      return NextResponse.json({ success: false, error: "Failed to fetch subscription payments" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
