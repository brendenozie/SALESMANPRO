import prisma from "@/server/db/prismadb";

export type DashboardRange = "7d" | "30d" | "90d" | "all";

export interface EventDashboardActivity {
  id: string;
  type: "CREATE" | "SALE" | "REFUND" | "CANCEL" | "CHECKIN";
  description: string;
  timestamp: string;
  time: string;
  link?: string;
}

export interface EventDashboardAlert {
  id: string;
  severity: "warning" | "info" | "critical";
  title: string;
  description: string;
  actionLabel: string;
  actionPath: string;
}

export interface UpcomingEventSummary {
  id: string;
  name: string;
  imageUrl: string | null;
  startDateTime: string;
  endDateTime: string | null;
  date: string;
  location: string;
  status: string;
  isLive: boolean;
  ticketsSold: number;
  totalCapacity: number;
  availableCapacity: number;
  revenue: number;
  attendeesCount: number;
  checkedInCount: number;
}

export interface EventPerformanceItem {
  id: string;
  title: string;
  ticketsSold: number;
  totalCapacity: number;
  utilizationPct: number;
  revenue: number;
  checkedInCount: number;
  status: string;
  startDateTime: string;
}

export interface SalesTrendPoint {
  label: string;
  revenue: number;
  tickets: number;
}

export interface EventDashboardData {
  currency: string;
  range: DashboardRange;
  kpis: {
    totalEvents: number;
    publishedEvents: number;
    draftEvents: number;
    postponedEvents: number;
    upcomingEvents: number;
    liveEvents: number;
    completedEvents: number;
    cancelledEvents: number;
    totalCapacity: number;
    totalTicketsSold: number;
    availableInventory: number;
    totalAttendees: number;
    checkedInCount: number;
    pendingCheckIns: number;
    cancelledTicketsCount: number;
    grossTicketSales: number;
    refundedAmount: number;
    refundedOrdersCount: number;
    netTicketRevenue: number;
    pendingPaymentsAmount: number;
    pendingPaymentsCount: number;
    failedPaymentsCount: number;
    revenueChangePct: number | null;
  };
  // Backwards-compatible top-level aliases
  totalEvents: number;
  upcomingEvents: number;
  totalTicketsSold: number;
  totalRevenue: number;
  salesTrend: SalesTrendPoint[];
  eventPerformance: EventPerformanceItem[];
  upcomingEventsList: UpcomingEventSummary[];
  recentActivities: EventDashboardActivity[];
  alerts: EventDashboardAlert[];
}

function formatRelativeTime(date: Date, now: Date): string {
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function getRangeBounds(range: DashboardRange, now: Date): { start: Date | null; prevStart: Date | null } {
  if (range === "all") return { start: null, prevStart: null };
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const start = new Date(now.getTime() - days * 86400000);
  const prevStart = new Date(start.getTime() - days * 86400000);
  return { start, prevStart };
}

export async function getEventDashboardData(
  companyId: string,
  range: DashboardRange = "30d",
): Promise<EventDashboardData> {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 86400000);
  const { start: rangeStart, prevStart } = getRangeBounds(range, now);

  const [company, events, purchases, attendees, openIssues] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true },
    }).catch(() => null),
    prisma.event.findMany({
      where: { companyId },
      include: {
        tickets: {
          select: {
            id: true,
            name: true,
            price: true,
            currency: true,
            quantityTotal: true,
            quantitySold: true,
            isActive: true,
          },
        },
      },
      orderBy: { startDateTime: "asc" },
    }),
    prisma.eventTicketPurchase.findMany({
      where: {
        OR: [{ companyId }, { event: { companyId } }],
      },
      include: {
        event: { select: { id: true, title: true } },
        ticket: { select: { name: true, currency: true } },
      },
      orderBy: { purchaseDate: "desc" },
    }),
    prisma.eventTicketAttendee.findMany({
      where: { event: { companyId } },
      include: {
        event: { select: { id: true, title: true } },
        purchase: { select: { paymentStatus: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.task.findMany({
      where: { companyId, kind: "ISSUE", status: { in: ["PENDING", "IN_PROGRESS"] } },
      select: { taskName: true, priority: true, event: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const firstTicketCurrency = events.flatMap((e) => e.tickets).find((t) => t.currency)?.currency;
  const currency = company?.currency || firstTicketCurrency || "KES";

  // 1. Event Lifecycle Counts
  let publishedEvents = 0;
  let draftEvents = 0;
  let postponedEvents = 0;
  let upcomingEvents = 0;
  let liveEvents = 0;
  let completedEvents = 0;
  let cancelledEvents = 0;
  let totalCapacity = 0;

  const isEventLive = (e: any) => {
    if (e.eventStatus !== "SCHEDULED") return false;
    const start = new Date(e.startDateTime);
    const end = e.endDateTime ? new Date(e.endDateTime) : null;
    if (end) return start <= now && end >= now;
    return start <= now && start >= todayStart;
  };

  for (const e of events) {
    const start = new Date(e.startDateTime);
    const end = e.endDateTime ? new Date(e.endDateTime) : null;
    const live = isEventLive(e);

    if (e.eventStatus === "DRAFT") draftEvents++;
    else if (e.eventStatus === "POSTPONED") postponedEvents++;
    else if (e.eventStatus === "CANCELLED") cancelledEvents++;
    else if (e.eventStatus === "COMPLETED" || (e.eventStatus === "SCHEDULED" && end && end < now) || (e.eventStatus === "SCHEDULED" && !end && start < todayStart)) {
      completedEvents++;
    } else if (e.eventStatus === "SCHEDULED") {
      publishedEvents++;
      if (live) liveEvents++;
      else if (start > now) upcomingEvents++;
    }

    if (e.eventStatus !== "CANCELLED") {
      const eventCap = e.tickets.length > 0
        ? e.tickets.reduce((sum, t) => sum + (t.quantityTotal || 0), 0)
        : (e.maxCapacity || 0);
      totalCapacity += eventCap;
    }
  }

  // 2. Purchase & Financial Calculations
  const paidPurchasesAll = purchases.filter((p) => p.paymentStatus === "PAID");
  const totalTicketsSold = paidPurchasesAll.reduce((sum, p) => sum + (p.quantity || 0), 0);
  const availableInventory = Math.max(0, totalCapacity - totalTicketsSold);

  const inRange = (d: Date) => (!rangeStart ? true : d >= rangeStart);
  const inPrevRange = (d: Date) => (rangeStart && prevStart ? d >= prevStart && d < rangeStart : false);

  const purchasesInRange = purchases.filter((p) => inRange(new Date(p.purchaseDate || p.createdAt)));
  const paidInRange = purchasesInRange.filter((p) => p.paymentStatus === "PAID");
  const refundedInRange = purchasesInRange.filter((p) => p.paymentStatus === "REFUNDED");
  const pendingPurchases = purchases.filter((p) => p.paymentStatus === "PENDING");
  const failedPurchases = purchases.filter((p) => p.paymentStatus === "FAILED");

  const netTicketRevenue = paidInRange.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
  const refundedAmount = refundedInRange.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
  const grossTicketSales = netTicketRevenue + refundedAmount;
  const pendingPaymentsAmount = pendingPurchases.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);

  let revenueChangePct: number | null = null;
  if (range !== "all") {
    const prevPaidRevenue = purchases
      .filter((p) => p.paymentStatus === "PAID" && inPrevRange(new Date(p.purchaseDate || p.createdAt)))
      .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
    if (prevPaidRevenue > 0) {
      revenueChangePct = Math.round(((netTicketRevenue - prevPaidRevenue) / prevPaidRevenue) * 100);
    }
  }

  // 3. Attendee & Check-in Counts (distinct from ticket purchases)
  const validAttendees = attendees.filter(
    (a) => a.checkInStatus !== "CANCELLED" && a.purchase?.paymentStatus !== "CANCELLED" && a.purchase?.paymentStatus !== "REFUNDED",
  );
  const paidAttendees = validAttendees.filter((a) => !a.purchase || a.purchase.paymentStatus === "PAID");
  const checkedInCount = paidAttendees.filter((a) => a.checkInStatus === "CHECKED_IN").length;
  const pendingCheckIns = paidAttendees.filter((a) => a.checkInStatus === "PENDING").length;
  const cancelledTicketsCount = attendees.filter(
    (a) => a.checkInStatus === "CANCELLED" || a.purchase?.paymentStatus === "CANCELLED" || a.purchase?.paymentStatus === "REFUNDED",
  ).length;

  // Per-event rollups
  const revenueByEvent = new Map<string, number>();
  const soldByEvent = new Map<string, number>();
  for (const p of paidPurchasesAll) {
    revenueByEvent.set(p.eventId, (revenueByEvent.get(p.eventId) || 0) + Number(p.totalAmount || 0));
    soldByEvent.set(p.eventId, (soldByEvent.get(p.eventId) || 0) + (p.quantity || 0));
  }

  const attendeesByEvent = new Map<string, { total: number; checkedIn: number }>();
  for (const a of paidAttendees) {
    const cur = attendeesByEvent.get(a.eventId) || { total: 0, checkedIn: 0 };
    cur.total++;
    if (a.checkInStatus === "CHECKED_IN") cur.checkedIn++;
    attendeesByEvent.set(a.eventId, cur);
  }

  // 4. Sales Trend Chart
  const trendMap = new Map<string, { revenue: number; tickets: number; sortKey: number }>();
  for (const p of paidInRange) {
    const d = new Date(p.purchaseDate || p.createdAt);
    const key = d.toISOString().slice(0, 10);
    const existing = trendMap.get(key) || { revenue: 0, tickets: 0, sortKey: d.getTime() };
    existing.revenue += Number(p.totalAmount || 0);
    existing.tickets += Number(p.quantity || 0);
    trendMap.set(key, existing);
  }
  const salesTrend: SalesTrendPoint[] = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-30)
    .map(([isoDate, v]) => ({
      label: new Date(isoDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      revenue: Math.round(v.revenue * 100) / 100,
      tickets: v.tickets,
    }));

  // 5. Event Performance Overview
  const eventPerformance: EventPerformanceItem[] = events
    .filter((e) => e.eventStatus !== "CANCELLED")
    .map((e) => {
      const cap = e.tickets.length > 0
        ? e.tickets.reduce((s, t) => s + (t.quantityTotal || 0), 0)
        : (e.maxCapacity || 0);
      const sold = soldByEvent.get(e.id) || e.tickets.reduce((s, t) => s + (t.quantitySold || 0), 0);
      const rev = revenueByEvent.get(e.id) || 0;
      const att = attendeesByEvent.get(e.id) || { total: 0, checkedIn: 0 };
      return {
        id: e.id,
        title: e.title,
        ticketsSold: sold,
        totalCapacity: cap,
        utilizationPct: cap > 0 ? Math.min(100, Math.round((sold / cap) * 100)) : 0,
        revenue: rev,
        checkedInCount: att.checkedIn,
        status: e.eventStatus,
        startDateTime: e.startDateTime.toISOString(),
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.ticketsSold - a.ticketsSold)
    .slice(0, 8);

  // 6. Upcoming & Live Events List
  const upcomingEventsList: UpcomingEventSummary[] = events
    .filter((e) => e.eventStatus !== "CANCELLED" && e.eventStatus !== "COMPLETED" && (isEventLive(e) || new Date(e.startDateTime) >= todayStart))
    .slice(0, 8)
    .map((e) => {
      const cap = e.tickets.length > 0
        ? e.tickets.reduce((s, t) => s + (t.quantityTotal || 0), 0)
        : (e.maxCapacity || 0);
      const sold = soldByEvent.get(e.id) || e.tickets.reduce((s, t) => s + (t.quantitySold || 0), 0);
      const att = attendeesByEvent.get(e.id) || { total: 0, checkedIn: 0 };
      return {
        id: e.id,
        name: e.title,
        imageUrl: e.imageUrl || null,
        startDateTime: e.startDateTime.toISOString(),
        endDateTime: e.endDateTime ? e.endDateTime.toISOString() : null,
        date: e.startDateTime.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        location: e.location || (e.onlineMeetingLink ? "Online Event" : "Location TBA"),
        status: e.eventStatus,
        isLive: isEventLive(e),
        ticketsSold: sold,
        totalCapacity: cap,
        availableCapacity: Math.max(0, cap - sold),
        revenue: revenueByEvent.get(e.id) || 0,
        attendeesCount: att.total,
        checkedInCount: att.checkedIn,
      };
    });

  // 7. Recent Activity Feed (from real recorded events)
  const activityItems: Array<EventDashboardActivity & { _ts: number }> = [];

  for (const p of purchases.slice(0, 6)) {
    const dt = new Date(p.purchaseDate || p.createdAt);
    const evTitle = p.event?.title || "Event";
    if (p.paymentStatus === "REFUNDED") {
      activityItems.push({
        id: `ref-${p.id}`,
        type: "REFUND",
        description: `Refunded ${p.quantity}x ${p.ticket?.name || "ticket"} for "${evTitle}" (${currency} ${Number(p.totalAmount || 0).toLocaleString()})`,
        timestamp: dt.toISOString(),
        time: formatRelativeTime(dt, now),
        _ts: dt.getTime(),
      });
    } else if (p.paymentStatus === "CANCELLED") {
      activityItems.push({
        id: `can-${p.id}`,
        type: "CANCEL",
        description: `Order cancelled for "${evTitle}" (${p.buyerName})`,
        timestamp: dt.toISOString(),
        time: formatRelativeTime(dt, now),
        _ts: dt.getTime(),
      });
    } else if (p.paymentStatus === "PAID") {
      activityItems.push({
        id: `sale-${p.id}`,
        type: "SALE",
        description: `${p.buyerName} purchased ${p.quantity}x ${p.ticket?.name || "ticket"} for "${evTitle}"`,
        timestamp: dt.toISOString(),
        time: formatRelativeTime(dt, now),
        _ts: dt.getTime(),
      });
    }
  }

  for (const a of attendees.filter((x) => x.checkInStatus === "CHECKED_IN" && x.checkedInAt).slice(0, 4)) {
    const dt = new Date(a.checkedInAt!);
    activityItems.push({
      id: `chk-${a.id}`,
      type: "CHECKIN",
      description: `${a.fullName} checked in to "${a.event?.title || "Event"}"`,
      timestamp: dt.toISOString(),
      time: formatRelativeTime(dt, now),
      _ts: dt.getTime(),
    });
  }

  for (const e of [...events].sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)).slice(0, 4)) {
    const dt = new Date(e.createdAt || e.startDateTime);
    activityItems.push({
      id: `evt-${e.id}`,
      type: "CREATE",
      description: `Event "${e.title}" (${e.eventStatus}) created`,
      timestamp: dt.toISOString(),
      time: formatRelativeTime(dt, now),
      _ts: dt.getTime(),
    });
  }

  const recentActivities = activityItems
    .sort((a, b) => b._ts - a._ts)
    .slice(0, 10)
    .map(({ _ts, ...rest }) => rest);

  // 8. Actionable Operational Alerts
  const alerts: EventDashboardAlert[] = [];

  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const flagged = purchases.filter((p) => p.needsAttention && p.paymentStatus !== "REFUNDED");
  if (flagged.length > 0) {
    alerts.push({
      id: "payments-need-decision",
      severity: "critical",
      title: `${count(flagged.length, "ticket payment")} need a decision`,
      description: `${flagged[0].buyerName}: ${flagged[0].needsAttention}`,
      actionLabel: "Review Orders",
      actionPath: "manage-event-orders",
    });
  }
  const refundRequests = purchases.filter((p) => p.refundRequestedAt && p.paymentStatus === "PAID");
  if (refundRequests.length > 0) {
    alerts.push({
      id: "refund-requests",
      severity: "warning",
      title: `${count(refundRequests.length, "refund request")} waiting`,
      description: `${refundRequests[0].buyerName} asked for a refund for "${refundRequests[0].event?.title || "an event"}".`,
      actionLabel: "Decide",
      actionPath: "manage-event-orders",
    });
  }
  const cancelledIds = new Set(events.filter((e) => e.eventStatus === "CANCELLED").map((e) => e.id));
  const unrefunded = purchases.filter((p) => cancelledIds.has(p.eventId) && p.paymentStatus === "PAID" && p.totalAmount > 0);
  if (unrefunded.length > 0) {
    alerts.push({
      id: "cancelled-event-refunds",
      severity: "critical",
      title: `${count(unrefunded.length, "paid order")} for cancelled events`,
      description: "These customers have paid for an event that will not happen.",
      actionLabel: "Refund Orders",
      actionPath: "manage-event-orders",
    });
  }
  if (openIssues.length > 0) {
    alerts.push({
      id: "event-issues",
      severity: openIssues.some((i) => i.priority === "HIGH") ? "critical" : "warning",
      title: `${count(openIssues.length, "problem")} reported by staff`,
      description: `${openIssues[0].taskName}${openIssues[0].event ? ` (${openIssues[0].event.title})` : ""}`,
      actionLabel: "Open Events",
      actionPath: "manage-events",
    });
  }

  if (draftEvents > 0) {
    alerts.push({
      id: "draft-events",
      severity: "info",
      title: `${draftEvents} draft event${draftEvents > 1 ? "s" : ""} awaiting publication`,
      description: "Publish draft events so customers can view them on your storefront and purchase tickets.",
      actionLabel: "Review Events",
      actionPath: "manage-events",
    });
  }

  const upcomingWithoutTickets = events.filter(
    (e) => e.eventStatus === "SCHEDULED" && new Date(e.startDateTime) >= now && e.tickets.length === 0,
  );
  if (upcomingWithoutTickets.length > 0) {
    alerts.push({
      id: "missing-tickets",
      severity: "warning",
      title: `${upcomingWithoutTickets.length} upcoming event${upcomingWithoutTickets.length > 1 ? "s have" : " has"} no ticket tiers`,
      description: `"${upcomingWithoutTickets[0].title}" has no ticket tiers configured yet.`,
      actionLabel: "Configure Tickets",
      actionPath: "manage-tickets",
    });
  }

  const nearCapacity = eventPerformance.filter((e) => e.totalCapacity > 0 && e.utilizationPct >= 85 && e.status === "SCHEDULED");
  if (nearCapacity.length > 0) {
    const top = nearCapacity[0];
    alerts.push({
      id: "near-capacity",
      severity: top.utilizationPct >= 100 ? "critical" : "warning",
      title: top.utilizationPct >= 100 ? `"${top.title}" is sold out` : `"${top.title}" is at ${top.utilizationPct}% capacity`,
      description: `${top.ticketsSold} of ${top.totalCapacity} tickets sold. Consider adding capacity or a new tier.`,
      actionLabel: "Manage Inventory",
      actionPath: "manage-tickets",
    });
  }

  const lowSalesSoon = events.filter((e) => {
    if (e.eventStatus !== "SCHEDULED") return false;
    const start = new Date(e.startDateTime);
    if (start < now || start > sevenDaysFromNow) return false;
    const cap = e.tickets.reduce((s, t) => s + (t.quantityTotal || 0), 0);
    const sold = soldByEvent.get(e.id) || 0;
    return cap > 0 && sold / cap < 0.2;
  });
  if (lowSalesSoon.length > 0) {
    alerts.push({
      id: "low-sales-soon",
      severity: "warning",
      title: `${lowSalesSoon.length} event${lowSalesSoon.length > 1 ? "s" : ""} starting within 7 days with low sales`,
      description: `"${lowSalesSoon[0].title}" has sold less than 20% of available tickets.`,
      actionLabel: "Inspect Event",
      actionPath: "manage-events",
    });
  }

  if (pendingPaymentsCount(pendingPurchases.length, failedPurchases.length)) {
    alerts.push({
      id: "pending-failed-payments",
      severity: failedPurchases.length > 0 ? "critical" : "warning",
      title: `${pendingPurchases.length} pending & ${failedPurchases.length} failed ticket payment${pendingPurchases.length + failedPurchases.length > 1 ? "s" : ""}`,
      description: "Reconcile pending orders or release unpaid ticket inventory.",
      actionLabel: "Review Orders",
      actionPath: "manage-event-orders",
    });
  }

  if (liveEvents > 0 && pendingCheckIns > 0) {
    alerts.push({
      id: "live-checkins",
      severity: "info",
      title: `${liveEvents} live event${liveEvents > 1 ? "s" : ""} with ${pendingCheckIns} pending check-ins`,
      description: "Open the gate scanner to verify attendee QR passes.",
      actionLabel: "Open Check-In",
      actionPath: "manage-check-in",
    });
  }

  return {
    currency,
    range,
    kpis: {
      totalEvents: events.length,
      publishedEvents,
      draftEvents,
      postponedEvents,
      upcomingEvents,
      liveEvents,
      completedEvents,
      cancelledEvents,
      totalCapacity,
      totalTicketsSold,
      availableInventory,
      totalAttendees: paidAttendees.length,
      checkedInCount,
      pendingCheckIns,
      cancelledTicketsCount,
      grossTicketSales,
      refundedAmount,
      refundedOrdersCount: refundedInRange.length,
      netTicketRevenue,
      pendingPaymentsAmount,
      pendingPaymentsCount: pendingPurchases.length,
      failedPaymentsCount: failedPurchases.length,
      revenueChangePct,
    },
    totalEvents: events.length,
    upcomingEvents,
    totalTicketsSold,
    totalRevenue: netTicketRevenue,
    salesTrend,
    eventPerformance,
    upcomingEventsList,
    recentActivities,
    alerts,
  };
}

function pendingPaymentsCount(pending: number, failed: number): boolean {
  return pending > 0 || failed > 0;
}
