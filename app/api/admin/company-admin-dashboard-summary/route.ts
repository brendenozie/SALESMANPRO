import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

type HandlerContext = {
  params: { adminSlug: string };
  user?: any;
};

const COMPLETED = "COMPLETED";
const UPCOMING_STATUSES = ["SCHEDULED", "POSTPONED"] as const;

async function handleGet(_req: Request, context: HandlerContext) {
  const { adminSlug } = context.params;

  const now = new Date();

  const companyFilter = {
    company: { slug: adminSlug },
  };

  const cacheKey = buildTenantCacheKey(adminSlug, "company-admin-dashboard-summary", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  
  const [
    totalEvents,
    upcomingEvents,
    ticketsSoldAgg,
    revenueAgg,
    recentOrders,
    upcomingEventsRaw,
  ] = await Promise.all([
    // 1. Total events
    prisma.event.count({
      where: companyFilter,
    }),

    // 2. Upcoming events
    prisma.event.count({
      where: {
        ...companyFilter,
        startDateTime: { gt: now },
        eventStatus:{
          in: [...UPCOMING_STATUSES],
        }
      },
    }),

    // 3. Tickets sold
    prisma.orderItem.aggregate({
      where: {
        order: {
          Company: { slug: adminSlug },
          status: COMPLETED,
        },
        marketplaceListing: {
          productCategory: { name: "Event Tickets" },
        },
      },
      _sum: { quantity: true },
    }),

    // 4. Revenue
    prisma.customerOrder.aggregate({
      where: {
        Company: { slug: adminSlug },
        status: COMPLETED,
      },
      _sum: { totalPrice: true },
    }),

    // 5. Recent activity
    prisma.customerOrder.findMany({
      where: { Company: { slug: adminSlug } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        totalPrice: true,
        status: true,
        createdAt: true,
      },
    }),

    // 6. Upcoming events list
    prisma.event.findMany({
      where: {
        ...companyFilter,
        startDateTime: { gt: now },
        eventStatus: { in: [...UPCOMING_STATUSES] },
      },
      orderBy: { startDateTime: "asc" },
      take: 3,
      select: {
        id: true,
        title: true,
        startDateTime: true,
      },
    }),
  ]);

  const totalTicketsSold = ticketsSoldAgg._sum.quantity ?? 0;
  const totalRevenue = revenueAgg._sum.totalPrice ?? 0;

  const recentActivities = recentOrders.map(order => ({
    id: order.id,
    type: "Order",
    description: `Order #${order.id} • ${order.status}`,
    amount: order.totalPrice ?? 0,
    time: order.createdAt?.toISOString(),
  }));

  const upcomingEventsList = upcomingEventsRaw.map(event => ({
    id: event.id,
    name: event.title,
    date: event.startDateTime.toISOString(),
    ticketsSold: null, // can be aggregated later per event
  }));

  try {
    if (totalEvents) {
      await cacheSet(cacheKey, {
        totalEvents,
        upcomingEvents,
        totalTicketsSold: ticketsSoldAgg._sum.quantity ?? 0,
        totalRevenue: revenueAgg._sum.totalPrice ?? 0,
        recentActivities,
        upcomingEventsList
      }, 60);
    }
  } catch (e) {}

  
  return NextResponse.json(
    {
      totalEvents,
      upcomingEvents,
      totalTicketsSold,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      recentActivities,
      upcomingEventsList,
    },
    { status: 200 }
  );
}


export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireRateLimit: true,
});
