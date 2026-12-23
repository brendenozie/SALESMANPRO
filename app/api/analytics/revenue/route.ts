import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getAuthSession } from "@/lib/auth";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";

function getOrderRevenue(o: { totalFinalPrice?: number | null; totalPrice?: number | null }): number {
  if (typeof o.totalFinalPrice === "number" && o.totalFinalPrice > 0) {
    return o.totalFinalPrice;
  }
  if (typeof o.totalPrice === "number" && o.totalPrice > 0) {
    return o.totalPrice;
  }
  return 0;
}

// GET /api/analytics/revenue?companyId=&period=7|30|90|365
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const session = await getAuthSession();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const requestedCompanyId = req.nextUrl.searchParams.get("companyId");
  const period = parseInt(req.nextUrl.searchParams.get("period") ?? "30");
  if (!requestedCompanyId) return NextResponse.json({ error: "companyId required" }, { status: 400 });

  const scope = await resolveStaffCompany(session.user as any, requestedCompanyId, ["reports.sales", "reports.finance", "finance.view", "finance.reports"]);
  if (!scope.authorized || !scope.companyId) {
    return NextResponse.json({ success: false, error: scope.error || "Access denied for this company" }, { status: scope.status || 403 });
  }
  const companyId = scope.companyId;

  const now = new Date();
  // Anchor to end of today to avoid timezone cutoff for today's orders
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  // Start date covers exactly `period` calendar days
  const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (period - 1), 0, 0, 0, 0);

  try {
    // Parallel data fetch: orders in current period and previous period
    const [orders, prevOrdersList] = await Promise.all([
      // All qualifying orders in current period
      prisma.customerOrder.findMany({
        where: {
          AND: [
            {
              OR: [
                { companyId },
                { items: { some: { marketplaceListing: { companyId } } } },
              ],
            },
            { createdAt: { gte: startDate, lte: todayMidnight } },
            {
              OR: [
                { paymentStatus: "COMPLETED" },
                { status: { in: ["COMPLETED", "PAID"] } },
              ],
            },
          ],
        },
        select: {
          id: true,
          totalPrice: true,
          totalFinalPrice: true,
          totalDiscount: true,
          paymentMethod: true,
          paymentOption: true,
          paymentProvider: true,
          createdAt: true,
          channel: true,
          orderSource: true,
        },
        orderBy: { createdAt: "asc" },
        take: 5000,
      }),
      // Previous period for growth comparison
      prisma.customerOrder.findMany({
        where: {
          AND: [
            {
              OR: [
                { companyId },
                { items: { some: { marketplaceListing: { companyId } } } },
              ],
            },
            {
              createdAt: {
                gte: new Date(startDate.getTime() - period * 86_400_000),
                lt: startDate,
              },
            },
            {
              OR: [
                { paymentStatus: "COMPLETED" },
                { status: { in: ["COMPLETED", "PAID"] } },
              ],
            },
          ],
        },
        select: {
          totalPrice: true,
          totalFinalPrice: true,
        },
        take: 5000,
      }),
    ]);

    // Top SKUs by revenue — aggregate accurately across marketplace listings and products
    let topProducts: { productId: string | null; title: string; _sum: { quantity: number | null; price: number | null } }[] = [];
    const orderIds = orders.map((o) => o.id);
    if (orderIds.length > 0) {
      const orderItems = await prisma.orderItem.findMany({
        where: { orderId: { in: orderIds } },
        select: {
          id: true,
          productId: true,
          marketplaceListingId: true,
          quantity: true,
          price: true,
          totalPrice: true,
          serviceNotes: true,
          marketplaceListing: {
            select: { id: true, name: true },
          },
        },
        take: 10000,
      });

      const productAggMap = new Map<
        string,
        { productId: string; title: string; quantity: number; revenue: number }
      >();

      for (const it of orderItems) {
        const id = it.marketplaceListingId || it.productId || it.id;
        const title =
          it.marketplaceListing?.name ||
          it.serviceNotes ||
          "Product Item";
        const qty = Number(it.quantity || 1);
        const rev = Number(it.totalPrice != null ? it.totalPrice : qty * (it.price || 0));

        const existing = productAggMap.get(id);
        if (existing) {
          existing.quantity += qty;
          existing.revenue += rev;
        } else {
          productAggMap.set(id, {
            productId: id,
            title,
            quantity: qty,
            revenue: rev,
          });
        }
      }

      topProducts = Array.from(productAggMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10)
        .map((p) => ({
          productId: p.productId,
          title: p.title,
          _sum: {
            quantity: p.quantity,
            price: p.revenue,
          },
        }));
    }

    // Build daily revenue series
    const dailyMap: Record<string, { revenue: number; orders: number; discount: number }> = {};
    for (const o of orders) {
      if (!o.createdAt) continue;
      const day = o.createdAt.toISOString().slice(0, 10);
      const rev = getOrderRevenue(o);
      if (!dailyMap[day]) dailyMap[day] = { revenue: 0, orders: 0, discount: 0 };
      dailyMap[day].revenue += rev;
      dailyMap[day].orders += 1;
      dailyMap[day].discount += o.totalDiscount ?? 0;
    }

    // Fill all calendar days in the period
    const dailySeries: { date: string; revenue: number; orders: number; discount: number }[] = [];
    for (let i = 0; i < period; i++) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + i);
      const dayStr = cur.toISOString().slice(0, 10);
      dailySeries.push({
        date: dayStr,
        revenue: dailyMap[dayStr]?.revenue ?? 0,
        orders: dailyMap[dayStr]?.orders ?? 0,
        discount: dailyMap[dayStr]?.discount ?? 0,
      });
    }

    // Hourly traffic (0–23)
    const hourlyMap: Record<number, number> = {};
    for (const o of orders) {
      if (!o.createdAt) continue;
      const h = o.createdAt.getHours();
      hourlyMap[h] = (hourlyMap[h] ?? 0) + 1;
    }
    const hourlySeries = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: hourlyMap[h] ?? 0 }));

    // Payment method breakdown with clean channel normalization
    const paymentMap: Record<string, number> = {};
    for (const o of orders) {
      const rev = getOrderRevenue(o);
      const raw = (o.paymentMethod || o.paymentOption || o.paymentProvider || "UNKNOWN").toUpperCase();
      let pm = "UNKNOWN";
      if (raw.includes("MPESA") || raw.includes("TILL") || raw.includes("PAYBILL") || raw.includes("STK")) {
        pm = "MPESA";
      } else if (raw.includes("CASH") || raw.includes("COD")) {
        pm = "CASH";
      } else if (raw.includes("CARD") || raw.includes("PAYSTACK") || raw.includes("STRIPE") || raw.includes("PAYPAL")) {
        pm = "CARD";
      } else if (raw.includes("BANK") || raw.includes("EFT")) {
        pm = "BANK";
      } else if (raw.includes("LOYALTY")) {
        pm = "LOYALTY";
      } else if (raw.includes("CREDIT")) {
        pm = "CREDIT";
      }
      paymentMap[pm] = (paymentMap[pm] ?? 0) + rev;
    }

    // Totals
    const totalRevenue = orders.reduce((s, o) => s + getOrderRevenue(o), 0);
    const totalOrders = orders.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const totalDiscount = orders.reduce((s, o) => s + (o.totalDiscount ?? 0), 0);

    const prevRevenue = prevOrdersList.reduce((s, o) => s + getOrderRevenue(o), 0);
    const revenueGrowth = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : null;

    return NextResponse.json({
      summary: { totalRevenue, totalOrders, avgOrderValue, totalDiscount, revenueGrowth },
      dailySeries,
      hourlySeries,
      topProducts,
      paymentBreakdown: Object.entries(paymentMap).map(([method, revenue]) => ({ method, revenue })),
    });
  } catch (e: any) {
    console.error("[ANALYTICS_REVENUE_ERROR]", e);
    return NextResponse.json({ error: "Failed to generate revenue analytics" }, { status: 500 });
  }
}
